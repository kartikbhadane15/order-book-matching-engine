#include "MarketSimulator.hpp"

#include <algorithm>
#include <chrono>

namespace obme {

MarketSimulator::MarketSimulator(EnginePipeline& pipeline, SimulatorConfig config)
    : pipeline_(pipeline), config_(config), rng_(config.seed) {}

MarketSimulator::~MarketSimulator() {
    stop();
}

void MarketSimulator::start() {
    bool expected = false;
    if (!running_.compare_exchange_strong(expected, true)) {
        return;
    }
    paused_.store(false);
    workerThread_ = std::thread(&MarketSimulator::runLoop, this);
}

void MarketSimulator::pause() {
    paused_.store(true);
    stateCv_.notify_all();
}

void MarketSimulator::resume() {
    paused_.store(false);
    stateCv_.notify_all();
}

void MarketSimulator::stop() {
    bool expected = true;
    if (!running_.compare_exchange_strong(expected, false)) {
        return;
    }
    stateCv_.notify_all();
    if (workerThread_.joinable()) {
        workerThread_.join();
    }
}

void MarketSimulator::reset(std::optional<SimulatorConfig> newConfig) {
    stop();
    if (newConfig.has_value()) {
        config_ = *newConfig;
    }
    rng_.seed(config_.seed);
    openOrderIds_.clear();
    ordersSubmitted_.store(0);
    cancellationsSubmitted_.store(0);
    paused_.store(false);
}

void MarketSimulator::stepOnce() {
    std::uniform_real_distribution<double> unitDist(0.0, 1.0);
    std::uniform_int_distribution<int> sideDist(0, 1);

    // Periodically cancel a previously resting order.
    if (!openOrderIds_.empty() && unitDist(rng_) < config_.cancelProbability) {
        std::uniform_int_distribution<std::size_t> idxDist(0, openOrderIds_.size() - 1);
        std::size_t idx = idxDist(rng_);
        OrderId id = openOrderIds_[idx];
        openOrderIds_[idx] = openOrderIds_.back();
        openOrderIds_.pop_back();

        static_cast<void>(pipeline_.cancelOrder(id).get());
        cancellationsSubmitted_.fetch_add(1, std::memory_order_relaxed);
        return;
    }

    OrderSide side = (sideDist(rng_) == 0) ? OrderSide::Buy : OrderSide::Sell;
    OrderType type = (unitDist(rng_) < config_.marketOrderProbability)
        ? OrderType::Market
        : OrderType::Limit;

    Price tick = std::max<Price>(1, config_.tickSize);
    Price numTicks = std::max<Price>(0, (config_.maxPrice - config_.minPrice) / tick);
    std::uniform_int_distribution<Price> tickDist(0, numTicks);
    Price price = (type == OrderType::Limit) ? (config_.minPrice + tickDist(rng_) * tick) : 0;

    std::uniform_int_distribution<Quantity> qtyDist(
        std::max<Quantity>(1, config_.minQuantity),
        std::max<Quantity>(1, config_.maxQuantity));
    Quantity qty = qtyDist(rng_);

    OrderResult res = pipeline_.submitOrder(side, type, price, qty).get();
    ordersSubmitted_.fetch_add(1, std::memory_order_relaxed);

    if (res.accepted && type == OrderType::Limit && res.order.remainingQuantity > 0) {
        openOrderIds_.push_back(res.order.id);
    }
}

void MarketSimulator::runLoop() {
    while (running_.load()) {
        {
            std::unique_lock<std::mutex> lock(stateMutex_);
            stateCv_.wait(lock, [this] {
                return !running_.load() || !paused_.load();
            });
        }
        if (!running_.load()) {
            break;
        }

        stepOnce();

        std::uint32_t rate = std::max<std::uint32_t>(1, config_.ordersPerSecond);
        auto delay = std::chrono::microseconds(1'000'000 / rate);
        std::unique_lock<std::mutex> lock(stateMutex_);
        stateCv_.wait_for(lock, delay, [this] {
            return !running_.load() || paused_.load();
        });
    }
}

}  // namespace obme
