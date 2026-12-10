#include "EnginePipeline.hpp"
#include "MatchingEngine.hpp"

#include <atomic>
#include <iomanip>
#include <iostream>
#include <thread>
#include <vector>

namespace {

void printDepth(const obme::MatchingEngine& engine) {
    auto depth = engine.getMarketDepth(5);
    std::cout << "\n--- Order Book Depth ---\n";
    std::cout << "ASKS:\n";
    for (auto it = depth.asks.rbegin(); it != depth.asks.rend(); ++it) {
        std::cout << "  Price: " << std::setw(6) << it->price
                  << " | Qty: " << std::setw(5) << it->totalQuantity
                  << " | Orders: " << it->orderCount << "\n";
    }
    std::cout << "BIDS:\n";
    for (const auto& level : depth.bids) {
        std::cout << "  Price: " << std::setw(6) << level.price
                  << " | Qty: " << std::setw(5) << level.totalQuantity
                  << " | Orders: " << level.orderCount << "\n";
    }

    auto bid = engine.getBestBid();
    auto ask = engine.getBestAsk();
    auto spread = engine.getSpread();
    auto mid = engine.getMidPrice();

    std::cout << "Best Bid: " << (bid ? std::to_string(*bid) : "N/A")
              << " | Best Ask: " << (ask ? std::to_string(*ask) : "N/A")
              << " | Spread: " << (spread ? std::to_string(*spread) : "N/A")
              << " | Mid: " << (mid ? std::to_string(*mid) : "N/A") << "\n";
}

void printResult(const obme::OrderResult& res) {
    if (!res.accepted) {
        std::cout << "[REJECTED] " << res.rejectReason << "\n";
        return;
    }
    std::cout << "[ORDER #" << res.order.id << "] "
              << obme::toString(res.order.side) << " "
              << obme::toString(res.order.type)
              << " price=" << res.order.price
              << " orig=" << res.order.originalQuantity
              << " rem=" << res.order.remainingQuantity
              << " status=" << obme::toString(res.order.status) << "\n";
    for (const auto& t : res.trades) {
        std::cout << "  -> TRADE #" << t.id
                  << " buy=" << t.buyOrderId
                  << " sell=" << t.sellOrderId
                  << " price=" << t.price
                  << " qty=" << t.quantity << "\n";
    }
}

}  // namespace

int main() {
    obme::MatchingEngine engine;

    std::cout << "Order Book Matching Engine — Phase 1 CLI Demo\n";

    printResult(engine.submitOrder(obme::OrderSide::Buy, obme::OrderType::Limit, 10000, 10));
    printResult(engine.submitOrder(obme::OrderSide::Buy, obme::OrderType::Limit, 9950, 20));
    printResult(engine.submitOrder(obme::OrderSide::Sell, obme::OrderType::Limit, 10100, 15));
    printResult(engine.submitOrder(obme::OrderSide::Sell, obme::OrderType::Limit, 10200, 25));
    printDepth(engine);

    std::cout << "\nSubmitting crossing BUY limit order (price=10150, qty=20)...\n";
    printResult(engine.submitOrder(obme::OrderSide::Buy, obme::OrderType::Limit, 10150, 20));
    printDepth(engine);

    std::cout << "\nSubmitting MARKET SELL order (qty=12)...\n";
    printResult(engine.submitOrder(obme::OrderSide::Sell, obme::OrderType::Market, 0, 12));
    printDepth(engine);

    std::cout << "\nCancelling order #2...\n";
    bool cancelled = engine.cancelOrder(2);
    std::cout << "Cancel order #2: " << (cancelled ? "SUCCESS" : "NOT FOUND") << "\n";
    printDepth(engine);

    std::cout << "\nSubmitting oversized order (qty=999999) to test pre-trade risk...\n";
    printResult(engine.submitOrder(obme::OrderSide::Buy, obme::OrderType::Limit, 10000, 999999));

    std::cout << "\n--- Phase 3: Multithreaded Pipeline Demo ---\n";
    obme::EnginePipeline pipeline;
    std::atomic<int> tradeCount{0};
    pipeline.setMarketDataCallback([&tradeCount](const obme::MarketDataEvent& ev) {
        if (ev.type == obme::MarketDataEventType::TradeExecuted) {
            tradeCount.fetch_add(1);
        }
    });
    pipeline.start();

    std::vector<std::thread> producers;
    for (int p = 0; p < 2; ++p) {
        producers.emplace_back([&pipeline, p]() {
            for (int i = 0; i < 5; ++i) {
                auto side = (p == 0) ? obme::OrderSide::Buy : obme::OrderSide::Sell;
                static_cast<void>(pipeline.submitOrder(side, obme::OrderType::Limit, 10000, 10).get());
            }
        });
    }
    for (auto& t : producers) {
        t.join();
    }
    pipeline.stop();

    std::cout << "Pipeline processed " << pipeline.getCommandsProcessed()
              << " commands, executed " << tradeCount.load() << " trades.\n";

    return 0;
}
