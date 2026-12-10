#include "MatchingEngine.hpp"

#include <algorithm>

namespace obme {

MatchingEngine::MatchingEngine(RiskManager riskManager)
    : riskManager_(std::move(riskManager)) {}

OrderResult MatchingEngine::submitOrder(OrderSide side, OrderType type, Price price, Quantity quantity) {
    Order order;
    order.id = nextOrderId_++;
    order.side = side;
    order.type = type;
    order.price = (type == OrderType::Market) ? 0 : price;
    order.originalQuantity = quantity;
    order.remainingQuantity = quantity;
    order.status = OrderStatus::New;

    return validateAndProcess(order);
}

OrderResult MatchingEngine::submitOrderWithId(
    OrderId id,
    OrderSide side,
    OrderType type,
    Price price,
    Quantity quantity) {
    if (id >= nextOrderId_) {
        nextOrderId_ = id + 1;
    }

    Order order;
    order.id = id;
    order.side = side;
    order.type = type;
    order.price = (type == OrderType::Market) ? 0 : price;
    order.originalQuantity = quantity;
    order.remainingQuantity = quantity;
    order.status = OrderStatus::New;

    return validateAndProcess(order);
}

OrderResult MatchingEngine::validateAndProcess(Order order) {
    std::optional<Price> refPrice = (order.side == OrderSide::Buy)
        ? book_.getBestAsk()
        : book_.getBestBid();

    RiskCheckResult risk = riskManager_.validateOrder(order, refPrice);
    if (!risk.accepted) {
        order.status = OrderStatus::Rejected;
        return OrderResult{false, risk.reason, order, {}};
    }

    order.sequence = ++sequence_;
    riskManager_.onOrderAccepted(order);
    return processOrder(order);
}

OrderResult MatchingEngine::processOrder(Order order) {
    std::vector<Trade> executed = book_.matchOrder(order, nextTradeId_, order.sequence);

    for (const auto& trade : executed) {
        trades_.push_back(trade);
        riskManager_.onTrade(trade, order.side, order.type);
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
    auto existing = book_.getOrder(id);
    if (!existing.has_value()) {
        return false;
    }
    if (book_.cancelOrder(id)) {
        riskManager_.onOrderCancelled(*existing);
        return true;
    }
    return false;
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
    riskManager_.onOrderCancelled(*existing);

    Order replacement;
    replacement.id = id;
    replacement.side = existing->side;
    replacement.type = OrderType::Limit;
    replacement.price = newPrice;
    replacement.originalQuantity = newQuantity;
    replacement.remainingQuantity = newQuantity;
    replacement.status = OrderStatus::New;

    std::optional<Price> refPrice = (replacement.side == OrderSide::Buy)
        ? book_.getBestAsk()
        : book_.getBestBid();
    RiskCheckResult risk = riskManager_.validateOrder(replacement, refPrice, /*isModification=*/true);
    if (!risk.accepted) {
        // Restore original order if modification fails risk check.
        book_.addOrder(*existing);
        riskManager_.onOrderAccepted(*existing);
        replacement.status = OrderStatus::Rejected;
        return OrderResult{false, risk.reason, replacement, {}};
    }

    replacement.sequence = ++sequence_;
    riskManager_.onOrderAccepted(replacement);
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

const RiskManager& MatchingEngine::getRiskManager() const {
    return riskManager_;
}

}  // namespace obme
