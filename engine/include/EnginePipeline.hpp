#pragma once

#include "BoundedQueue.hpp"
#include "MarketData.hpp"
#include "MatchingEngine.hpp"

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <future>
#include <memory>
#include <mutex>
#include <thread>
#include <variant>

namespace obme {

/**
 * @brief Multithreaded order-processing pipeline.
 *
 * Multiple producer threads submit commands into a bounded thread-safe queue.
 * A single dedicated matching thread owns and mutates the MatchingEngine
 * (single-writer model), and emits events to a separate market-data
 * publishing thread.
 */
class EnginePipeline {
public:
    explicit EnginePipeline(
        std::size_t commandQueueCapacity = 1024,
        std::size_t marketDataQueueCapacity = 4096,
        RiskManager riskManager = RiskManager());

    ~EnginePipeline();

    EnginePipeline(const EnginePipeline&) = delete;
    EnginePipeline& operator=(const EnginePipeline&) = delete;

    void setMarketDataCallback(MarketDataCallback callback);

    void start();
    void stop();
    bool isRunning() const { return running_.load(); }

    std::future<OrderResult> submitOrder(OrderSide side, OrderType type, Price price, Quantity quantity);
    bool trySubmitOrderAsync(OrderSide side, OrderType type, Price price, Quantity quantity);
    std::future<bool> cancelOrder(OrderId id);
    std::future<OrderResult> modifyOrder(OrderId id, Price newPrice, Quantity newQuantity);
    std::future<MarketDepth> getMarketDepth(std::size_t levels = 10);

    std::uint64_t getCommandsProcessed() const { return commandsProcessed_.load(); }
    std::size_t getCommandQueueSize() const { return commandQueue_.size(); }
    std::size_t getMarketDataQueueSize() const { return marketDataQueue_.size(); }

private:
    struct SubmitCmd {
        OrderSide side;
        OrderType type;
        Price price;
        Quantity quantity;
        std::shared_ptr<std::promise<OrderResult>> promise;
    };

    struct CancelCmd {
        OrderId id;
        std::shared_ptr<std::promise<bool>> promise;
    };

    struct ModifyCmd {
        OrderId id;
        Price newPrice;
        Quantity newQuantity;
        std::shared_ptr<std::promise<OrderResult>> promise;
    };

    struct DepthCmd {
        std::size_t levels;
        std::shared_ptr<std::promise<MarketDepth>> promise;
    };

    using EngineCommand = std::variant<SubmitCmd, CancelCmd, ModifyCmd, DepthCmd>;

    MatchingEngine engine_;
    BoundedQueue<EngineCommand> commandQueue_;
    BoundedQueue<MarketDataEvent> marketDataQueue_;

    std::mutex callbackMutex_;
    MarketDataCallback marketDataCallback_;

    std::thread matchingThread_;
    std::thread publisherThread_;
    std::atomic<bool> running_{false};
    std::atomic<std::uint64_t> commandsProcessed_{0};
    std::uint64_t eventSequence_{0};

    void runMatchingLoop();
    void runPublisherLoop();
    void publishOrderEvents(const OrderResult& result);
};

}  // namespace obme
