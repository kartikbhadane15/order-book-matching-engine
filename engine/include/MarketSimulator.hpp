#pragma once

#include "EnginePipeline.hpp"

#include <atomic>
#include <condition_variable>
#include <cstdint>
#include <mutex>
#include <optional>
#include <random>
#include <thread>
#include <vector>

namespace obme {

/**
 * @brief Configuration for the synthetic market simulator.
 */
struct SimulatorConfig {
    Price minPrice = 9900;
    Price maxPrice = 10100;
    Price tickSize = 1;
    Quantity minQuantity = 1;
    Quantity maxQuantity = 25;
    double marketOrderProbability = 0.15;
    double cancelProbability = 0.20;
    std::uint32_t ordersPerSecond = 20;
    std::uint64_t seed = 42;
};

/**
 * @brief Generates synthetic BUY/SELL limit orders, market orders, and
 * cancellations and submits them through the real EnginePipeline.
 *
 * Supports start, pause, resume, reset, configurable speed, and deterministic
 * seeded runs.
 */
class MarketSimulator {
public:
    explicit MarketSimulator(EnginePipeline& pipeline, SimulatorConfig config = SimulatorConfig{});
    ~MarketSimulator();

    MarketSimulator(const MarketSimulator&) = delete;
    MarketSimulator& operator=(const MarketSimulator&) = delete;

    void start();
    void pause();
    void resume();
    void stop();
    void reset(std::optional<SimulatorConfig> newConfig = std::nullopt);

    /**
     * @brief Executes a single deterministic simulation step synchronously.
     * Useful for reproducible unit tests.
     */
    void stepOnce();

    bool isRunning() const { return running_.load(); }
    bool isPaused() const { return paused_.load(); }
    std::uint64_t getOrdersSubmitted() const { return ordersSubmitted_.load(); }
    std::uint64_t getCancellationsSubmitted() const { return cancellationsSubmitted_.load(); }
    const SimulatorConfig& getConfig() const { return config_; }

private:
    EnginePipeline& pipeline_;
    SimulatorConfig config_;
    std::mt19937_64 rng_;
    std::vector<OrderId> openOrderIds_;

    std::atomic<bool> running_{false};
    std::atomic<bool> paused_{false};
    std::atomic<std::uint64_t> ordersSubmitted_{0};
    std::atomic<std::uint64_t> cancellationsSubmitted_{0};

    std::mutex stateMutex_;
    std::condition_variable stateCv_;
    std::thread workerThread_;

    void runLoop();
};

}  // namespace obme
