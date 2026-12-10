#include "MatchingEngine.hpp"

#include <algorithm>
#include <chrono>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <numeric>
#include <random>
#include <vector>

namespace {

struct BenchResult {
    std::size_t orderCount = 0;
    double elapsedSeconds = 0.0;
    double ordersPerSec = 0.0;
    double avgLatencyNs = 0.0;
    double p50LatencyNs = 0.0;
    double p95LatencyNs = 0.0;
    double p99LatencyNs = 0.0;
    std::size_t totalTrades = 0;
};

BenchResult runBenchmark(std::size_t numOrders) {
    obme::RiskConfig riskCfg;
    riskCfg.maxOrderQuantity = 100'000;
    riskCfg.maxOrderNotional = 1'000'000'000;
    riskCfg.maxPosition = 100'000'000;
    obme::AccountState acc;
    acc.cashBalance = 1'000'000'000'000;

    obme::MatchingEngine engine(obme::RiskManager(riskCfg, acc));

    std::mt19937_64 rng(42);
    std::uniform_int_distribution<int> sideDist(0, 1);
    std::uniform_int_distribution<obme::Price> priceDist(9950, 10050);
    std::uniform_int_distribution<obme::Quantity> qtyDist(1, 20);

    std::vector<double> latenciesNs;
    latenciesNs.reserve(numOrders);

    auto totalStart = std::chrono::steady_clock::now();
    for (std::size_t i = 0; i < numOrders; ++i) {
        obme::OrderSide side = (sideDist(rng) == 0) ? obme::OrderSide::Buy : obme::OrderSide::Sell;
        obme::Price price = priceDist(rng);
        obme::Quantity qty = qtyDist(rng);

        auto t0 = std::chrono::steady_clock::now();
        static_cast<void>(engine.submitOrder(side, obme::OrderType::Limit, price, qty));
        auto t1 = std::chrono::steady_clock::now();

        double ns = static_cast<double>(
            std::chrono::duration_cast<std::chrono::nanoseconds>(t1 - t0).count());
        latenciesNs.push_back(ns);
    }
    auto totalEnd = std::chrono::steady_clock::now();

    double elapsedSec =
        std::chrono::duration<double>(totalEnd - totalStart).count();

    std::sort(latenciesNs.begin(), latenciesNs.end());
    double sumNs = std::accumulate(latenciesNs.begin(), latenciesNs.end(), 0.0);

    auto percentile = [&](double p) -> double {
        if (latenciesNs.empty()) return 0.0;
        std::size_t idx = static_cast<std::size_t>(p * static_cast<double>(latenciesNs.size() - 1));
        return latenciesNs[idx];
    };

    BenchResult res;
    res.orderCount = numOrders;
    res.elapsedSeconds = elapsedSec;
    res.ordersPerSec = static_cast<double>(numOrders) / elapsedSec;
    res.avgLatencyNs = sumNs / static_cast<double>(numOrders);
    res.p50LatencyNs = percentile(0.50);
    res.p95LatencyNs = percentile(0.95);
    res.p99LatencyNs = percentile(0.99);
    res.totalTrades = engine.getTrades().size();
    return res;
}

}  // namespace

int main() {
    std::cout << "Order Book Matching Engine — Benchmark\n";
    std::cout << std::left
              << std::setw(12) << "Orders"
              << std::setw(14) << "Orders/sec"
              << std::setw(12) << "Avg (ns)"
              << std::setw(12) << "P50 (ns)"
              << std::setw(12) << "P95 (ns)"
              << std::setw(12) << "P99 (ns)"
              << std::setw(12) << "Trades" << "\n";
    std::cout << std::string(84, '-') << "\n";

    for (std::size_t n : {std::size_t{10'000}, std::size_t{100'000}, std::size_t{1'000'000}}) {
        BenchResult r = runBenchmark(n);
        std::cout << std::left << std::fixed << std::setprecision(1)
                  << std::setw(12) << r.orderCount
                  << std::setw(14) << r.ordersPerSec
                  << std::setw(12) << r.avgLatencyNs
                  << std::setw(12) << r.p50LatencyNs
                  << std::setw(12) << r.p95LatencyNs
                  << std::setw(12) << r.p99LatencyNs
                  << std::setw(12) << r.totalTrades << "\n";
    }

    return 0;
}
