#include "EnginePipeline.hpp"
#include "MarketSimulator.hpp"

#include <chrono>
#include <gtest/gtest.h>
#include <mutex>
#include <thread>
#include <vector>

namespace obme {
namespace {

TEST(MarketSimulatorTest, DeterministicSeededRunsProduceIdenticalTrades) {
    auto runSeeded = [](std::uint64_t seed) {
        RiskConfig riskCfg;
        riskCfg.maxOrderNotional = 100'000'000;
        riskCfg.maxPosition = 1'000'000;
        AccountState acc;
        acc.cashBalance = 100'000'000;

        EnginePipeline pipeline(256, 1024, RiskManager(riskCfg, acc));
        std::mutex m;
        std::vector<Trade> trades;
        pipeline.setMarketDataCallback([&](const MarketDataEvent& ev) {
            if (ev.type == MarketDataEventType::TradeExecuted && ev.trade) {
                std::lock_guard<std::mutex> lock(m);
                trades.push_back(*ev.trade);
            }
        });
        pipeline.start();

        SimulatorConfig simCfg;
        simCfg.minPrice = 100;
        simCfg.maxPrice = 104;
        simCfg.minQuantity = 1;
        simCfg.maxQuantity = 10;
        simCfg.seed = seed;

        MarketSimulator sim(pipeline, simCfg);
        for (int i = 0; i < 60; ++i) {
            sim.stepOnce();
        }
        pipeline.stop();
        return trades;
    };

    auto run1 = runSeeded(12345);
    auto run2 = runSeeded(12345);

    ASSERT_FALSE(run1.empty());
    ASSERT_EQ(run1.size(), run2.size());
    for (std::size_t i = 0; i < run1.size(); ++i) {
        EXPECT_EQ(run1[i].price, run2[i].price);
        EXPECT_EQ(run1[i].quantity, run2[i].quantity);
        EXPECT_EQ(run1[i].buyOrderId, run2[i].buyOrderId);
        EXPECT_EQ(run1[i].sellOrderId, run2[i].sellOrderId);
    }
}

TEST(MarketSimulatorTest, StartPauseResumeAndReset) {
    EnginePipeline pipeline;
    pipeline.start();

    SimulatorConfig cfg;
    cfg.ordersPerSecond = 100;
    cfg.seed = 99;
    MarketSimulator sim(pipeline, cfg);

    sim.start();
    std::this_thread::sleep_for(std::chrono::milliseconds(80));
    EXPECT_TRUE(sim.isRunning());
    EXPECT_GT(sim.getOrdersSubmitted(), 0u);

    sim.pause();
    EXPECT_TRUE(sim.isPaused());
    std::this_thread::sleep_for(std::chrono::milliseconds(30));
    std::uint64_t countWhenPaused = sim.getOrdersSubmitted();
    std::this_thread::sleep_for(std::chrono::milliseconds(60));
    EXPECT_EQ(sim.getOrdersSubmitted(), countWhenPaused);

    sim.resume();
    EXPECT_FALSE(sim.isPaused());
    std::this_thread::sleep_for(std::chrono::milliseconds(80));
    EXPECT_GT(sim.getOrdersSubmitted(), countWhenPaused);

    sim.reset();
    EXPECT_FALSE(sim.isRunning());
    EXPECT_EQ(sim.getOrdersSubmitted(), 0u);
    EXPECT_EQ(sim.getCancellationsSubmitted(), 0u);

    pipeline.stop();
}

}  // namespace
}  // namespace obme
