#include "EnginePipeline.hpp"
#include "JsonCodec.hpp"
#include "MarketSimulator.hpp"
#include "MatchingEngine.hpp"
#include "TcpServer.hpp"
#include "WebSocketServer.hpp"

#include <atomic>
#include <csignal>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <string>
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

int runServerMode(std::uint16_t tcpPort, std::uint16_t wsPort, bool enableSim) {
    static std::atomic<bool> keepRunning{true};
    std::signal(SIGINT, [](int) { keepRunning.store(false); });
    std::signal(SIGTERM, [](int) { keepRunning.store(false); });

    obme::EnginePipeline pipeline;
    obme::TcpServer tcp(pipeline, tcpPort);
    obme::WebSocketServer ws(pipeline, wsPort);
    obme::SimulatorConfig simCfg;
    simCfg.ordersPerSecond = 2;
    obme::MarketSimulator simulator(pipeline, simCfg);

    std::atomic<std::uint64_t> tradesExecuted{0};
    pipeline.setMarketDataCallback([&](const obme::MarketDataEvent& ev) {
        if (ev.type == obme::MarketDataEventType::TradeExecuted) {
            tradesExecuted.fetch_add(1, std::memory_order_relaxed);
        }
        ws.broadcast(obme::JsonCodec::serializeMarketDataEvent(ev));
        obme::EngineStats stats{
            pipeline.getCommandsProcessed(),
            tradesExecuted.load(std::memory_order_relaxed),
            0,
            pipeline.getCommandQueueSize(),
            ws.connectedClientCount(),
        };
        ws.broadcast(obme::JsonCodec::serializeStats(stats));
    });

    pipeline.start();
    if (!tcp.start()) {
        std::cerr << "Failed to start TCP server on port " << tcpPort << "\n";
        pipeline.stop();
        return 1;
    }
    if (!ws.start()) {
        std::cerr << "Failed to start WebSocket server on port " << wsPort << "\n";
        tcp.stop();
        pipeline.stop();
        return 1;
    }

    if (enableSim) {
        simulator.start();
    }

    std::cout << "Order Book Matching Engine Server running:\n"
              << "  TCP Order Entry : 127.0.0.1:" << tcp.getPort() << "\n"
              << "  WebSocket Feed  : ws://127.0.0.1:" << ws.getPort() << "\n"
              << "  Simulator       : " << (enableSim ? "RUNNING" : "OFF") << "\n"
              << "Press Ctrl+C to stop.\n";

    while (keepRunning.load()) {
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
    }

    std::cout << "\nShutting down servers...\n";
    simulator.stop();
    ws.stop();
    tcp.stop();
    pipeline.stop();
    return 0;
}

int main(int argc, char* argv[]) {
    bool serve = false;
    bool sim = false;
    for (int i = 1; i < argc; ++i) {
        std::string arg(argv[i]);
        if (arg == "--serve") serve = true;
        if (arg == "--sim") sim = true;
    }
    if (serve) {
        std::uint16_t wsPort = 9002;
        if (const char* envPort = std::getenv("PORT")) {
            int parsed = std::atoi(envPort);
            if (parsed > 0 && parsed <= 65535) {
                wsPort = static_cast<std::uint16_t>(parsed);
            }
        }
        return runServerMode(9001, wsPort, sim);
    }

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
