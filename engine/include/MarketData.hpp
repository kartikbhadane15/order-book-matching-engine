#pragma once

#include "Order.hpp"
#include "OrderBook.hpp"
#include "Trade.hpp"

#include <cstdint>
#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace obme {

enum class MarketDataEventType {
    OrderAccepted,
    OrderRejected,
    OrderCancelled,
    TradeExecuted,
    DepthSnapshot
};

/**
 * @brief Market-data event emitted by the matching thread and broadcast
 * by the market-data publisher thread.
 */
struct MarketDataEvent {
    MarketDataEventType type = MarketDataEventType::DepthSnapshot;
    std::uint64_t sequence = 0;
    std::optional<Order> order;
    std::optional<Trade> trade;
    std::optional<OrderId> cancelledOrderId;
    std::string reason;
    MarketDepth depth;
};

using MarketDataCallback = std::function<void(const MarketDataEvent&)>;

}  // namespace obme
