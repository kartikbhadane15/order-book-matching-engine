#include "OrderBook.hpp"

#include <algorithm>

namespace obme {

namespace {

bool priceCrosses(OrderSide incomingSide, OrderType incomingType, Price incomingPrice, Price restingPrice) {
    if (incomingType == OrderType::Market) {
        return true;
    }
    if (incomingSide == OrderSide::Buy) {
        return incomingPrice >= restingPrice;
    }
    return incomingPrice <= restingPrice;
}

template <typename BookMap>
std::vector<PriceLevelSummary> collectDepth(const BookMap& book, std::size_t levels) {
    std::vector<PriceLevelSummary> result;
    result.reserve(std::min(levels, book.size()));

    for (const auto& [price, queue] : book) {
        if (result.size() >= levels) {
            break;
        }
        Quantity totalQty = 0;
        for (const auto& order : queue) {
            totalQty += order.remainingQuantity;
        }
        result.push_back(PriceLevelSummary{price, totalQty, queue.size()});
    }
    return result;
}

}  // namespace

template <typename BookMap>
std::vector<Trade> OrderBook::matchAgainstBook(
    Order& incoming,
    BookMap& opposingBook,
    TradeId& nextTradeId,
    std::uint64_t sequence) {
    std::vector<Trade> trades;

    while (incoming.remainingQuantity > 0 && !opposingBook.empty()) {
        auto levelIt = opposingBook.begin();
        Price levelPrice = levelIt->first;

        if (!priceCrosses(incoming.side, incoming.type, incoming.price, levelPrice)) {
            break;
        }

        auto& queue = levelIt->second;
        while (incoming.remainingQuantity > 0 && !queue.empty()) {
            Order& resting = queue.front();
            Quantity fillQty = std::min(incoming.remainingQuantity, resting.remainingQuantity);

            incoming.remainingQuantity -= fillQty;
            resting.remainingQuantity -= fillQty;

            resting.status = resting.isFilled() ? OrderStatus::Filled : OrderStatus::PartiallyFilled;
            incoming.status = incoming.isFilled() ? OrderStatus::Filled : OrderStatus::PartiallyFilled;

            OrderId buyId = (incoming.side == OrderSide::Buy) ? incoming.id : resting.id;
            OrderId sellId = (incoming.side == OrderSide::Sell) ? incoming.id : resting.id;

            trades.push_back(Trade{
                nextTradeId++,
                buyId,
                sellId,
                levelPrice,
                fillQty,
                sequence,
            });

            if (resting.isFilled()) {
                orderIndex_.erase(resting.id);
                queue.pop_front();
            }
        }

        if (queue.empty()) {
            opposingBook.erase(levelIt);
        }
    }

    return trades;
}

std::vector<Trade> OrderBook::matchOrder(Order& incoming, TradeId& nextTradeId, std::uint64_t sequence) {
    if (incoming.side == OrderSide::Buy) {
        return matchAgainstBook(incoming, asks_, nextTradeId, sequence);
    }
    return matchAgainstBook(incoming, bids_, nextTradeId, sequence);
}

void OrderBook::addOrder(const Order& order) {
    if (order.remainingQuantity <= 0 || order.type != OrderType::Limit) {
        return;
    }

    if (order.side == OrderSide::Buy) {
        auto& queue = bids_[order.price];
        queue.push_back(order);
        auto it = std::prev(queue.end());
        orderIndex_[order.id] = OrderLocation{OrderSide::Buy, order.price, it};
    } else {
        auto& queue = asks_[order.price];
        queue.push_back(order);
        auto it = std::prev(queue.end());
        orderIndex_[order.id] = OrderLocation{OrderSide::Sell, order.price, it};
    }
}

bool OrderBook::cancelOrder(OrderId id) {
    auto indexIt = orderIndex_.find(id);
    if (indexIt == orderIndex_.end()) {
        return false;
    }

    const OrderLocation loc = indexIt->second;
    orderIndex_.erase(indexIt);

    if (loc.side == OrderSide::Buy) {
        auto levelIt = bids_.find(loc.price);
        if (levelIt != bids_.end()) {
            levelIt->second.erase(loc.it);
            if (levelIt->second.empty()) {
                bids_.erase(levelIt);
            }
        }
    } else {
        auto levelIt = asks_.find(loc.price);
        if (levelIt != asks_.end()) {
            levelIt->second.erase(loc.it);
            if (levelIt->second.empty()) {
                asks_.erase(levelIt);
            }
        }
    }
    return true;
}

bool OrderBook::reduceOrderQuantity(OrderId id, Quantity newRemainingQuantity) {
    if (newRemainingQuantity <= 0) {
        return false;
    }
    auto indexIt = orderIndex_.find(id);
    if (indexIt == orderIndex_.end()) {
        return false;
    }

    Order& resting = *(indexIt->second.it);
    if (newRemainingQuantity > resting.remainingQuantity) {
        return false;
    }

    Quantity filledSoFar = resting.originalQuantity - resting.remainingQuantity;
    resting.remainingQuantity = newRemainingQuantity;
    resting.originalQuantity = filledSoFar + newRemainingQuantity;
    return true;
}

std::optional<Order> OrderBook::getOrder(OrderId id) const {
    auto it = orderIndex_.find(id);
    if (it == orderIndex_.end()) {
        return std::nullopt;
    }
    return *(it->second.it);
}

std::optional<Price> OrderBook::getBestBid() const {
    if (bids_.empty()) {
        return std::nullopt;
    }
    return bids_.begin()->first;
}

std::optional<Price> OrderBook::getBestAsk() const {
    if (asks_.empty()) {
        return std::nullopt;
    }
    return asks_.begin()->first;
}

std::optional<Price> OrderBook::getSpread() const {
    if (bids_.empty() || asks_.empty()) {
        return std::nullopt;
    }
    return asks_.begin()->first - bids_.begin()->first;
}

std::optional<double> OrderBook::getMidPrice() const {
    if (bids_.empty() || asks_.empty()) {
        return std::nullopt;
    }
    return (static_cast<double>(bids_.begin()->first) + static_cast<double>(asks_.begin()->first)) / 2.0;
}

MarketDepth OrderBook::getMarketDepth(std::size_t levels) const {
    return MarketDepth{
        collectDepth(bids_, levels),
        collectDepth(asks_, levels),
    };
}

bool OrderBook::empty() const {
    return orderIndex_.empty();
}

std::size_t OrderBook::orderCount() const {
    return orderIndex_.size();
}

}  // namespace obme
