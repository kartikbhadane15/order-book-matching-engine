#pragma once

#include "Order.hpp"
#include "Trade.hpp"

#include <cstddef>
#include <functional>
#include <list>
#include <map>
#include <optional>
#include <unordered_map>
#include <vector>

namespace obme {

/**
 * @brief Aggregated view of a single price level in the order book.
 */
struct PriceLevelSummary {
    Price price = 0;
    Quantity totalQuantity = 0;
    std::size_t orderCount = 0;
};

/**
 * @brief Snapshot of top bid and ask price levels.
 */
struct MarketDepth {
    std::vector<PriceLevelSummary> bids;
    std::vector<PriceLevelSummary> asks;
};

/**
 * @brief Price-time priority limit order book for a single instrument.
 *
 * Bids are ordered highest-price-first; asks are ordered lowest-price-first.
 * Orders at the same price level are stored in FIFO order.
 */
class OrderBook {
public:
    /**
     * @brief Matches an incoming order against the opposite side of the book.
     *
     * Updates remaining quantities and statuses on both the incoming order and
     * matched resting orders, and removes fully filled resting orders and empty
     * price levels.
     */
    std::vector<Trade> matchOrder(Order& incoming, TradeId& nextTradeId, std::uint64_t sequence);

    /**
     * @brief Adds a resting limit order (with remainingQuantity > 0) to the book.
     */
    void addOrder(const Order& order);

    /**
     * @brief Cancels and removes a resting order by ID.
     * @return true if the order was found and removed.
     */
    bool cancelOrder(OrderId id);

    /**
     * @brief Reduces the remaining quantity of a resting order in place,
     * preserving its FIFO time priority.
     */
    bool reduceOrderQuantity(OrderId id, Quantity newRemainingQuantity);

    std::optional<Order> getOrder(OrderId id) const;
    std::optional<Price> getBestBid() const;
    std::optional<Price> getBestAsk() const;
    std::optional<Price> getSpread() const;
    std::optional<double> getMidPrice() const;
    MarketDepth getMarketDepth(std::size_t levels = 10) const;

    bool empty() const;
    std::size_t orderCount() const;

private:
    using OrderQueue = std::list<Order>;
    using BidBook = std::map<Price, OrderQueue, std::greater<Price>>;
    using AskBook = std::map<Price, OrderQueue, std::less<Price>>;

    struct OrderLocation {
        OrderSide side;
        Price price;
        OrderQueue::iterator it;
    };

    BidBook bids_;
    AskBook asks_;
    std::unordered_map<OrderId, OrderLocation> orderIndex_;

    template <typename BookMap>
    std::vector<Trade> matchAgainstBook(
        Order& incoming,
        BookMap& opposingBook,
        TradeId& nextTradeId,
        std::uint64_t sequence);
};

}  // namespace obme
