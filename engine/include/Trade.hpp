#pragma once

#include "Order.hpp"

#include <cstdint>

namespace obme {

using TradeId = std::uint64_t;

/**
 * @brief Represents an executed trade between a resting order and an incoming order.
 */
struct Trade {
    TradeId id = 0;
    OrderId buyOrderId = 0;
    OrderId sellOrderId = 0;
    Price price = 0;
    Quantity quantity = 0;
    std::uint64_t sequence = 0;
};

}  // namespace obme
