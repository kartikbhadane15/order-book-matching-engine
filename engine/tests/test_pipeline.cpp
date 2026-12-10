#include "BoundedQueue.hpp"
#include "EnginePipeline.hpp"

#include <atomic>
#include <gtest/gtest.h>
#include <mutex>
#include <set>
#include <thread>
#include <vector>

namespace obme {
namespace {

TEST(BoundedQueueTest, EnforcesCapacityAndDrainsOnClose) {
    BoundedQueue<int> queue(2);
    EXPECT_TRUE(queue.tryPush(1));
    EXPECT_TRUE(queue.tryPush(2));
    EXPECT_FALSE(queue.tryPush(3));  // Full -> backpressure

    queue.close();
    EXPECT_FALSE(queue.push(4));     // Closed -> rejected

    EXPECT_EQ(queue.pop(), 1);
    EXPECT_EQ(queue.pop(), 2);
    EXPECT_EQ(queue.pop(), std::nullopt);
}

TEST(EnginePipelineTest, ConcurrentProducersNoLostOrDuplicatedOrders) {
    RiskConfig cfg;
    cfg.maxOrderQuantity = 1000;
    cfg.maxOrderNotional = 100'000'000;
    cfg.maxPosition = 1'000'000;
    AccountState acc;
    acc.cashBalance = 100'000'000;

    EnginePipeline pipeline(64, 4096, RiskManager(cfg, acc));

    std::mutex eventsMutex;
    std::vector<MarketDataEvent> events;
    pipeline.setMarketDataCallback([&](const MarketDataEvent& ev) {
        std::lock_guard<std::mutex> lock(eventsMutex);
        events.push_back(ev);
    });

    pipeline.start();

    constexpr int kNumProducers = 4;
    constexpr int kOrdersPerProducer = 50;
    std::vector<std::thread> producers;
    std::mutex idsMutex;
    std::set<OrderId> seenIds;

    for (int p = 0; p < kNumProducers; ++p) {
        producers.emplace_back([&, p]() {
            for (int i = 0; i < kOrdersPerProducer; ++i) {
                OrderSide side = ((p + i) % 2 == 0) ? OrderSide::Buy : OrderSide::Sell;
                Price price = 100 + (i % 5);
                auto fut = pipeline.submitOrder(side, OrderType::Limit, price, 1);
                OrderResult res = fut.get();
                EXPECT_TRUE(res.accepted);
                std::lock_guard<std::mutex> lock(idsMutex);
                seenIds.insert(res.order.id);
            }
        });
    }

    for (auto& t : producers) {
        t.join();
    }

    pipeline.stop();

    constexpr std::size_t kTotalOrders = kNumProducers * kOrdersPerProducer;
    EXPECT_EQ(pipeline.getCommandsProcessed(), kTotalOrders);
    EXPECT_EQ(seenIds.size(), kTotalOrders);

    // Verify monotonic event sequence numbers from publisher thread.
    std::lock_guard<std::mutex> lock(eventsMutex);
    EXPECT_GE(events.size(), kTotalOrders);
    std::uint64_t prevSeq = 0;
    for (const auto& ev : events) {
        EXPECT_GT(ev.sequence, prevSeq);
        prevSeq = ev.sequence;
    }
}

TEST(EnginePipelineTest, AsyncBackpressureAndCleanShutdown) {
    EnginePipeline pipeline(16, 128);
    std::atomic<int> acceptedEvents{0};
    pipeline.setMarketDataCallback([&](const MarketDataEvent& ev) {
        if (ev.type == MarketDataEventType::OrderAccepted) {
            acceptedEvents.fetch_add(1);
        }
    });

    pipeline.start();
    for (int i = 0; i < 20; ++i) {
        while (!pipeline.trySubmitOrderAsync(OrderSide::Buy, OrderType::Limit, 100 + i, 1)) {
            std::this_thread::yield();
        }
    }
    pipeline.stop();

    EXPECT_EQ(pipeline.getCommandsProcessed(), 20u);
    EXPECT_EQ(acceptedEvents.load(), 20);
}

}  // namespace
}  // namespace obme
