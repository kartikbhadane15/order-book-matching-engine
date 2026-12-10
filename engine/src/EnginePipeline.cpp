#include "EnginePipeline.hpp"

#include <stdexcept>

namespace obme {

EnginePipeline::EnginePipeline(
    std::size_t commandQueueCapacity,
    std::size_t marketDataQueueCapacity,
    RiskManager riskManager)
    : engine_(std::move(riskManager)),
      commandQueue_(commandQueueCapacity),
      marketDataQueue_(marketDataQueueCapacity) {}

EnginePipeline::~EnginePipeline() {
    stop();
}

void EnginePipeline::setMarketDataCallback(MarketDataCallback callback) {
    std::lock_guard<std::mutex> lock(callbackMutex_);
    marketDataCallback_ = std::move(callback);
}

void EnginePipeline::start() {
    bool expected = false;
    if (!running_.compare_exchange_strong(expected, true)) {
        return;
    }

    publisherThread_ = std::thread(&EnginePipeline::runPublisherLoop, this);
    matchingThread_ = std::thread(&EnginePipeline::runMatchingLoop, this);
}

void EnginePipeline::stop() {
    bool expected = true;
    if (!running_.compare_exchange_strong(expected, false)) {
        return;
    }

    // Close command queue so matching thread drains remaining commands and exits.
    commandQueue_.close();
    if (matchingThread_.joinable()) {
        matchingThread_.join();
    }

    // Close market-data queue so publisher thread drains remaining events and exits.
    marketDataQueue_.close();
    if (publisherThread_.joinable()) {
        publisherThread_.join();
    }
}

std::future<OrderResult> EnginePipeline::submitOrder(
    OrderSide side,
    OrderType type,
    Price price,
    Quantity quantity) {
    auto promise = std::make_shared<std::promise<OrderResult>>();
    auto future = promise->get_future();

    SubmitCmd cmd{side, type, price, quantity, promise};
    if (!commandQueue_.push(std::move(cmd))) {
        Order rejected;
        rejected.side = side;
        rejected.type = type;
        rejected.price = price;
        rejected.originalQuantity = quantity;
        rejected.remainingQuantity = quantity;
        rejected.status = OrderStatus::Rejected;
        promise->set_value(OrderResult{false, "Engine pipeline is stopped", rejected, {}});
    }

    return future;
}

bool EnginePipeline::trySubmitOrderAsync(
    OrderSide side,
    OrderType type,
    Price price,
    Quantity quantity) {
    SubmitCmd cmd{side, type, price, quantity, nullptr};
    return commandQueue_.tryPush(std::move(cmd));
}

std::future<bool> EnginePipeline::cancelOrder(OrderId id) {
    auto promise = std::make_shared<std::promise<bool>>();
    auto future = promise->get_future();

    CancelCmd cmd{id, promise};
    if (!commandQueue_.push(std::move(cmd))) {
        promise->set_value(false);
    }

    return future;
}

std::future<OrderResult> EnginePipeline::modifyOrder(OrderId id, Price newPrice, Quantity newQuantity) {
    auto promise = std::make_shared<std::promise<OrderResult>>();
    auto future = promise->get_future();

    ModifyCmd cmd{id, newPrice, newQuantity, promise};
    if (!commandQueue_.push(std::move(cmd))) {
        promise->set_value(OrderResult{false, "Engine pipeline is stopped", Order{}, {}});
    }

    return future;
}

std::future<MarketDepth> EnginePipeline::getMarketDepth(std::size_t levels) {
    auto promise = std::make_shared<std::promise<MarketDepth>>();
    auto future = promise->get_future();

    DepthCmd cmd{levels, promise};
    if (!commandQueue_.push(std::move(cmd))) {
        promise->set_value(MarketDepth{});
    }

    return future;
}

void EnginePipeline::runMatchingLoop() {
    while (auto cmdOpt = commandQueue_.pop()) {
        std::visit([this](auto& cmd) {
            using T = std::decay_t<decltype(cmd)>;
            if constexpr (std::is_same_v<T, SubmitCmd>) {
                OrderResult res = engine_.submitOrder(cmd.side, cmd.type, cmd.price, cmd.quantity);
                publishOrderEvents(res);
                if (cmd.promise) {
                    cmd.promise->set_value(res);
                }
                commandsProcessed_.fetch_add(1, std::memory_order_relaxed);
            } else if constexpr (std::is_same_v<T, CancelCmd>) {
                bool ok = engine_.cancelOrder(cmd.id);
                if (ok) {
                    MarketDataEvent ev;
                    ev.type = MarketDataEventType::OrderCancelled;
                    ev.sequence = ++eventSequence_;
                    ev.cancelledOrderId = cmd.id;
                    ev.depth = engine_.getMarketDepth(10);
                    marketDataQueue_.push(std::move(ev));
                }
                if (cmd.promise) {
                    cmd.promise->set_value(ok);
                }
                commandsProcessed_.fetch_add(1, std::memory_order_relaxed);
            } else if constexpr (std::is_same_v<T, ModifyCmd>) {
                OrderResult res = engine_.modifyOrder(cmd.id, cmd.newPrice, cmd.newQuantity);
                publishOrderEvents(res);
                if (cmd.promise) {
                    cmd.promise->set_value(res);
                }
                commandsProcessed_.fetch_add(1, std::memory_order_relaxed);
            } else if constexpr (std::is_same_v<T, DepthCmd>) {
                if (cmd.promise) {
                    cmd.promise->set_value(engine_.getMarketDepth(cmd.levels));
                }
            }
        }, *cmdOpt);
    }
}

void EnginePipeline::publishOrderEvents(const OrderResult& result) {
    if (!result.accepted) {
        MarketDataEvent ev;
        ev.type = MarketDataEventType::OrderRejected;
        ev.sequence = ++eventSequence_;
        ev.order = result.order;
        ev.reason = result.rejectReason;
        marketDataQueue_.push(std::move(ev));
        return;
    }

    MarketDataEvent orderEv;
    orderEv.type = MarketDataEventType::OrderAccepted;
    orderEv.sequence = ++eventSequence_;
    orderEv.order = result.order;
    orderEv.depth = engine_.getMarketDepth(10);
    marketDataQueue_.push(std::move(orderEv));

    for (const auto& trade : result.trades) {
        MarketDataEvent tradeEv;
        tradeEv.type = MarketDataEventType::TradeExecuted;
        tradeEv.sequence = ++eventSequence_;
        tradeEv.trade = trade;
        tradeEv.depth = engine_.getMarketDepth(10);
        marketDataQueue_.push(std::move(tradeEv));
    }
}

void EnginePipeline::runPublisherLoop() {
    while (auto evOpt = marketDataQueue_.pop()) {
        MarketDataCallback cb;
        {
            std::lock_guard<std::mutex> lock(callbackMutex_);
            cb = marketDataCallback_;
        }
        if (cb) {
            cb(*evOpt);
        }
    }
}

}  // namespace obme
