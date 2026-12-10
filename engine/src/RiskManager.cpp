#include "RiskManager.hpp"

#include <limits>

namespace obme {

RiskManager::RiskManager(RiskConfig config, AccountState initialAccount)
    : config_(config), account_(initialAccount) {}

RiskCheckResult RiskManager::validateOrder(
    const Order& order,
    std::optional<Price> referencePrice,
    bool isModification) const {
    if (!isModification && order.id != 0 && seenOrderIds_.contains(order.id)) {
        return {false, "Duplicate order ID"};
    }

    if (order.originalQuantity <= 0) {
        return {false, "Order quantity must be positive"};
    }

    if (order.originalQuantity > config_.maxOrderQuantity) {
        return {false, "Order quantity exceeds maximum allowed"};
    }

    Price effectivePrice = order.price;
    if (order.type == OrderType::Limit) {
        if (order.price <= 0) {
            return {false, "Limit order price must be positive"};
        }
    } else {
        effectivePrice = referencePrice.value_or(config_.defaultMarketOrderRefPrice);
        if (effectivePrice <= 0) {
            return {false, "No valid reference price for market order"};
        }
    }

    // Check for multiplication overflow before computing notional.
    if (effectivePrice > std::numeric_limits<std::int64_t>::max() / order.originalQuantity) {
        return {false, "Order notional overflows maximum range"};
    }

    const std::int64_t notional = effectivePrice * order.originalQuantity;
    if (notional > config_.maxOrderNotional) {
        return {false, "Order notional exceeds maximum allowed"};
    }

    if (order.side == OrderSide::Buy) {
        if (account_.position + order.originalQuantity > config_.maxPosition) {
            return {false, "Order exceeds maximum long position limit"};
        }
        if (notional > account_.availableBuyingPower()) {
            return {false, "Insufficient simulated buying power"};
        }
    } else {
        if (account_.position - order.originalQuantity < -config_.maxPosition) {
            return {false, "Order exceeds maximum short position limit"};
        }
    }

    return {true, ""};
}

void RiskManager::onOrderAccepted(const Order& order) {
    if (order.id != 0) {
        seenOrderIds_.insert(order.id);
    }
    if (order.side == OrderSide::Buy && order.type == OrderType::Limit) {
        account_.reservedBuyingPower += order.price * order.remainingQuantity;
    }
}

void RiskManager::onTrade(const Trade& trade, OrderSide activeSide, OrderType activeType) {
    const std::int64_t tradeNotional = trade.price * trade.quantity;
    if (activeSide == OrderSide::Buy) {
        account_.position += trade.quantity;
        account_.cashBalance -= tradeNotional;
        if (activeType == OrderType::Limit) {
            account_.reservedBuyingPower -= tradeNotional;
            if (account_.reservedBuyingPower < 0) {
                account_.reservedBuyingPower = 0;
            }
        }
    } else {
        account_.position -= trade.quantity;
        account_.cashBalance += tradeNotional;
    }
}

void RiskManager::onOrderCancelled(const Order& order) {
    if (order.side == OrderSide::Buy && order.type == OrderType::Limit) {
        const std::int64_t release = order.price * order.remainingQuantity;
        account_.reservedBuyingPower -= release;
        if (account_.reservedBuyingPower < 0) {
            account_.reservedBuyingPower = 0;
        }
    }
}

}  // namespace obme
