#pragma once

#include "Order.hpp"
#include "Trade.hpp"

#include <cstdint>
#include <optional>
#include <string>
#include <unordered_set>

namespace obme {

/**
 * @brief Configurable pre-trade risk limits.
 */
struct RiskConfig {
    Quantity maxOrderQuantity = 10'000;
    std::int64_t maxOrderNotional = 10'000'000;
    Quantity maxPosition = 50'000;
    Price defaultMarketOrderRefPrice = 10'000;
};

/**
 * @brief Simulated account state for pre-trade buying power and position checks.
 */
struct AccountState {
    std::int64_t cashBalance = 10'000'000;
    std::int64_t reservedBuyingPower = 0;
    Quantity position = 0;

    std::int64_t availableBuyingPower() const {
        return cashBalance - reservedBuyingPower;
    }
};

/**
 * @brief Outcome of a pre-trade risk validation check.
 */
struct RiskCheckResult {
    bool accepted = false;
    std::string reason;
};

/**
 * @brief Validates incoming orders against configurable risk rules and
 * maintains simulated account balances and positions.
 */
class RiskManager {
public:
    RiskManager() = default;
    RiskManager(RiskConfig config, AccountState initialAccount);

    /**
     * @brief Validates an order before it reaches the matching engine.
     *
     * @param order The incoming order to validate.
     * @param referencePrice Optional market reference price (e.g. best ask/bid)
     *        used for market-order notional and buying power checks.
     */
    RiskCheckResult validateOrder(
        const Order& order,
        std::optional<Price> referencePrice = std::nullopt,
        bool isModification = false) const;

    /**
     * @brief Records an accepted order ID and reserves buying power for BUY limit orders.
     */
    void onOrderAccepted(const Order& order);

    /**
     * @brief Updates simulated cash, reserved buying power, and position on a fill.
     */
    void onTrade(const Trade& trade, OrderSide activeSide, OrderType activeType);

    /**
     * @brief Releases any remaining reserved buying power when a resting order is cancelled.
     */
    void onOrderCancelled(const Order& order);

    const RiskConfig& getConfig() const { return config_; }
    const AccountState& getAccountState() const { return account_; }
    std::int64_t getAvailableBuyingPower() const { return account_.availableBuyingPower(); }

private:
    RiskConfig config_;
    AccountState account_;
    std::unordered_set<OrderId> seenOrderIds_;
};

}  // namespace obme
