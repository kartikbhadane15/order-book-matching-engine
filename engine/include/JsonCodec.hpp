#pragma once

#include "MarketData.hpp"
#include "MatchingEngine.hpp"
#include "Order.hpp"

#include <cstdint>
#include <optional>
#include <string>
#include <unordered_map>

namespace obme {

/**
 * @brief Parsed client request from TCP or WebSocket JSON message.
 */
struct ClientRequest {
    std::string type;  // NEW_ORDER, CANCEL_ORDER, MODIFY_ORDER, SNAPSHOT
    OrderId orderId = 0;
    OrderSide side = OrderSide::Buy;
    OrderType orderType = OrderType::Limit;
    Price price = 0;
    Quantity quantity = 0;
};

struct ParseResult {
    bool ok = false;
    std::string error;
    ClientRequest request;
};

struct EngineStats {
    std::uint64_t ordersProcessed = 0;
    std::uint64_t tradesExecuted = 0;
    std::size_t activeOrders = 0;
    std::size_t queueSize = 0;
    std::size_t connectedClients = 0;
};

/**
 * @brief Lightweight, safe JSON parser and serializer for the engine's
 * newline-delimited TCP and WebSocket message protocol.
 */
class JsonCodec {
public:
    static ParseResult parseClientRequest(const std::string& jsonLine);

    static std::string serializeOrderAck(const OrderResult& result);
    static std::string serializeCancelAck(OrderId id, bool cancelled);
    static std::string serializeError(const std::string& message);
    static std::string serializeMarketDataEvent(const MarketDataEvent& event);
    static std::string serializeDepthSnapshot(const MarketDepth& depth, std::uint64_t sequence);
    static std::string serializeStats(const EngineStats& stats);

    static std::string escapeString(const std::string& input);
};

}  // namespace obme
