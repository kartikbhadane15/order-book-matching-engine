#include "MatchingEngine.hpp"

namespace obme {

OrderResult MatchingEngine::submitOrder(OrderSide side, OrderType type, Price price, Quantity quantity) {
    if (quantity <= 0) {
        Order rejected;
        rejected.side = side;
        rejected.type = type;
        rejected.price = price;
        rejected.originalQuantity = quantity;
        rejected.remainingQuantity = quantity;
        rejected.status = OrderStatus::Rejected;
        return OrderResult{false, "Quantity must be positive", rejected, {}};
    }

    if (type == OrderType::Limit && price <= 0) {
        Order rejected;
        rejected.side = side;
        rejected.type = type;
        rejected.price = price;
        rejected.originalQuantity = quantity;
        rejected.remainingQuantity = quantity;
        rejected.status = OrderStatus::Rejected;
        return OrderResult{false, "Limit order price must be positive", rejected, {}};
    }

    Order order;
    order.id = nextOrderId_++;
    order.side = side;
    order.type = type;
    order.price = (type == OrderType::Market) ? 0 : price;
    order.originalQuantity = quantity;
    order.remainingQuantity = quantity;
    order.status = OrderStatus::New;
    order.sequence = ++sequence_;

    return processOrder(order);
}

OrderResult MatchingEngine::processOrder(Order order) {
    std::vector<Trade> executed = book_.matchOrder(order, nextTradeId_, order.sequence);

    for (const auto& trade : executed) {
        trades_.push_back(trade);
    }

    if (!order.isFilled()) {
        if (order.type == OrderType::Limit) {
            book_.addOrder(order);
        } else {
            // Unfilled remainder of a market order cannot rest on the book.
            order.status = executed.empty() ? OrderStatus::Cancelled : OrderStatus::PartiallyFilled;
        }
    }

    return OrderResult{true, "", order, std::move(executed)};
}

bool MatchingEngine::cancelOrder(OrderId id) {
    return book_.cancelOrder(id);
}

OrderResult MatchingEngine::modifyOrder(OrderId id, Price newPrice, Quantity newQuantity) {
    if (newPrice <= 0 || newQuantity <= 0) {
        return OrderResult{false, "Modified price and quantity must be positive", Order{}, {}};
    }

    auto existing = book_.getOrder(id);
    if (!existing.has_value()) {
        return OrderResult{false, "Order not found in book", Order{}, {}};
    }

    // Same price and smaller/equal remaining quantity: preserve time priority.
    if (newPrice == existing->price && newQuantity <= existing->remainingQuantity) {
        book_.reduceOrderQuantity(id, newQuantity);
        auto updated = book_.getOrder(id);
        return OrderResult{true, "", *updated, {}};
    }

    // Price changed or quantity increased: lose time priority and re-submit.
    book_.cancelOrder(id);

    Order replacement;
    replacement.id = id;
    replacement.side = existing->side;
    replacement.type = OrderType::Limit;
    replacement.price = newPrice;
    replacement.originalQuantity = newQuantity;
    replacement.remainingQuantity = newQuantity;
    replacement.status = OrderStatus::New;
    replacement.sequence = ++sequence_;

    return processOrder(replacement);
}

std::optional<Order> MatchingEngine::getOrder(OrderId id) const {
    return book_.getOrder(id);
}

std::optional<Price> MatchingEngine::getBestBid() const {
    return book_.getBestBid();
}

std::optional<Price> MatchingEngine::getBestAsk() const {
    return book_.getBestAsk();
}

std::optional<Price> MatchingEngine::getSpread() const {
    return book_.getSpread();
}

std::optional<double> MatchingEngine::getMidPrice() const {
    return book_.getMidPrice();
}

MarketDepth MatchingEngine::getMarketDepth(std::size_t levels) const {
    return book_.getMarketDepth(levels);
}

const std::vector<Trade>& MatchingEngine::getTrades() const {
    return trades_;
}

std::size_t MatchingEngine::activeOrderCount() const {
    return book_.orderCount();
}

}  // namespace obme
