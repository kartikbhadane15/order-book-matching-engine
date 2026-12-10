#pragma once

#include "Order.hpp"
#include "OrderBook.hpp"
#include "Trade.hpp"

#include <cstddef>
#include <optional>
#include <string>
#include <vector>

namespace obme {

/**
 * @brief Result returned when submitting or modifying an order.
 */
struct OrderResult {
    bool accepted = false;
    std::string rejectReason;
    Order order;
    std::vector<Trade> trades;
};

/**
 * @brief Single-threaded core matching engine managing order IDs,
 * sequence numbers, matching, cancellation, and modification.
 */
class MatchingEngine {
public:
    OrderResult submitOrder(OrderSide side, OrderType type, Price price, Quantity quantity);
    bool cancelOrder(OrderId id);

    /**
     * @brief Modifies a resting limit order.
     *
     * Priority rules:
     * - Reducing quantity at the same price preserves FIFO time priority.
     * - Changing price or increasing quantity loses time priority: the order
     *   is removed from its current level and re-matched/re-inserted at the
     *   back of the new price level (preserving its OrderId).
     */
    OrderResult modifyOrder(OrderId id, Price newPrice, Quantity newQuantity);

    std::optional<Order> getOrder(OrderId id) const;
    std::optional<Price> getBestBid() const;
    std::optional<Price> getBestAsk() const;
    std::optional<Price> getSpread() const;
    std::optional<double> getMidPrice() const;
    MarketDepth getMarketDepth(std::size_t levels = 10) const;

    const std::vector<Trade>& getTrades() const;
    std::size_t activeOrderCount() const;

private:
    OrderBook book_;
    OrderId nextOrderId_ = 1;
    TradeId nextTradeId_ = 1;
    std::uint64_t sequence_ = 0;
    std::vector<Trade> trades_;

    OrderResult processOrder(Order order);
};

}  // namespace obme
