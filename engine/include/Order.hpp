#pragma once

#include <cstdint>
#include <string>

namespace obme {

using OrderId = std::uint64_t;
using Price = std::int64_t;
using Quantity = std::int64_t;

enum class OrderSide {
    Buy,
    Sell
};

enum class OrderType {
    Limit,
    Market
};

enum class OrderStatus {
    New,
    PartiallyFilled,
    Filled,
    Cancelled,
    Rejected
};

/**
 * @brief Represents a single order in the matching engine.
 *
 * Prices are stored as integer ticks (e.g., cents) to avoid floating-point
 * precision issues.
 */
struct Order {
    OrderId id = 0;
    OrderSide side = OrderSide::Buy;
    OrderType type = OrderType::Limit;
    Price price = 0;
    Quantity originalQuantity = 0;
    Quantity remainingQuantity = 0;
    OrderStatus status = OrderStatus::New;
    std::uint64_t sequence = 0;

    bool isFilled() const { return remainingQuantity == 0; }
};

inline std::string toString(OrderSide side) {
    return side == OrderSide::Buy ? "BUY" : "SELL";
}

inline std::string toString(OrderType type) {
    return type == OrderType::Limit ? "LIMIT" : "MARKET";
}

inline std::string toString(OrderStatus status) {
    switch (status) {
        case OrderStatus::New: return "NEW";
        case OrderStatus::PartiallyFilled: return "PARTIALLY_FILLED";
        case OrderStatus::Filled: return "FILLED";
        case OrderStatus::Cancelled: return "CANCELLED";
        case OrderStatus::Rejected: return "REJECTED";
    }
    return "UNKNOWN";
}

}  // namespace obme
