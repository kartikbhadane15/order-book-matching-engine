#include "MatchingEngine.hpp"
#include "RiskManager.hpp"

#include <gtest/gtest.h>

namespace obme {
namespace {

TEST(RiskManagerTest, RejectsOrderExceedingMaxQuantity) {
    RiskConfig cfg;
    cfg.maxOrderQuantity = 100;
    RiskManager risk(cfg, AccountState{});

    Order order{1, OrderSide::Buy, OrderType::Limit, 50, 101, 101, OrderStatus::New, 0};
    auto res = risk.validateOrder(order);
    EXPECT_FALSE(res.accepted);
    EXPECT_EQ(res.reason, "Order quantity exceeds maximum allowed");
}

TEST(RiskManagerTest, RejectsOrderExceedingMaxNotional) {
    RiskConfig cfg;
    cfg.maxOrderQuantity = 1000;
    cfg.maxOrderNotional = 5000;
    RiskManager risk(cfg, AccountState{});

    Order order{1, OrderSide::Buy, OrderType::Limit, 100, 60, 60, OrderStatus::New, 0};
    auto res = risk.validateOrder(order);
    EXPECT_FALSE(res.accepted);
    EXPECT_EQ(res.reason, "Order notional exceeds maximum allowed");
}

TEST(RiskManagerTest, RejectsBuyWhenBuyingPowerInsufficient) {
    RiskConfig cfg;
    cfg.maxOrderNotional = 100'000;
    AccountState acc;
    acc.cashBalance = 1000;
    RiskManager risk(cfg, acc);

    Order first{1, OrderSide::Buy, OrderType::Limit, 100, 6, 6, OrderStatus::New, 0};
    ASSERT_TRUE(risk.validateOrder(first).accepted);
    risk.onOrderAccepted(first);
    EXPECT_EQ(risk.getAvailableBuyingPower(), 400);

    Order second{2, OrderSide::Buy, OrderType::Limit, 100, 5, 5, OrderStatus::New, 0};
    auto res = risk.validateOrder(second);
    EXPECT_FALSE(res.accepted);
    EXPECT_EQ(res.reason, "Insufficient simulated buying power");

    // Cancelling the first order releases its reserved buying power.
    risk.onOrderCancelled(first);
    EXPECT_EQ(risk.getAvailableBuyingPower(), 1000);
    EXPECT_TRUE(risk.validateOrder(second).accepted);
}

TEST(RiskManagerTest, RejectsOrdersExceedingPositionLimits) {
    RiskConfig cfg;
    cfg.maxPosition = 20;
    RiskManager risk(cfg, AccountState{});

    Order tooLong{1, OrderSide::Buy, OrderType::Limit, 10, 21, 21, OrderStatus::New, 0};
    auto buyRes = risk.validateOrder(tooLong);
    EXPECT_FALSE(buyRes.accepted);
    EXPECT_EQ(buyRes.reason, "Order exceeds maximum long position limit");

    Order tooShort{2, OrderSide::Sell, OrderType::Limit, 10, 21, 21, OrderStatus::New, 0};
    auto sellRes = risk.validateOrder(tooShort);
    EXPECT_FALSE(sellRes.accepted);
    EXPECT_EQ(sellRes.reason, "Order exceeds maximum short position limit");
}

TEST(RiskManagerTest, RejectsDuplicateOrderIdInEngine) {
    MatchingEngine engine;
    auto first = engine.submitOrderWithId(42, OrderSide::Buy, OrderType::Limit, 100, 5);
    ASSERT_TRUE(first.accepted);

    auto dup = engine.submitOrderWithId(42, OrderSide::Buy, OrderType::Limit, 100, 5);
    EXPECT_FALSE(dup.accepted);
    EXPECT_EQ(dup.order.status, OrderStatus::Rejected);
    EXPECT_EQ(dup.rejectReason, "Duplicate order ID");
}

TEST(RiskManagerTest, RejectsMarketOrderUsingReferencePriceBuyingPower) {
    RiskConfig cfg;
    cfg.maxOrderNotional = 100'000;
    AccountState acc;
    acc.cashBalance = 500;
    MatchingEngine engine(RiskManager(cfg, acc));

    // Resting ask at 100 for 10 units
    auto ask = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 10);
    ASSERT_TRUE(ask.accepted);

    // Market buy for 6 units -> 6 * 100 = 600 > 500 cashBalance
    auto mkt = engine.submitOrder(OrderSide::Buy, OrderType::Market, 0, 6);
    EXPECT_FALSE(mkt.accepted);
    EXPECT_EQ(mkt.order.status, OrderStatus::Rejected);
    EXPECT_EQ(mkt.rejectReason, "Insufficient simulated buying power");
}

}  // namespace
}  // namespace obme
