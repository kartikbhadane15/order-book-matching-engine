#include "MatchingEngine.hpp"

#include <gtest/gtest.h>

namespace obme {
namespace {

TEST(MatchingEngineTest, HigherBidHasPriorityOverLowerBid) {
    MatchingEngine engine;
    auto lowBid = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    auto highBid = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 105, 10);

    ASSERT_EQ(engine.getBestBid(), 105);

    auto sell = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 10);
    ASSERT_EQ(sell.trades.size(), 1u);
    EXPECT_EQ(sell.trades[0].buyOrderId, highBid.order.id);
    EXPECT_EQ(sell.trades[0].price, 105);
    EXPECT_EQ(engine.getBestBid(), 100);
    EXPECT_TRUE(engine.getOrder(lowBid.order.id).has_value());
}

TEST(MatchingEngineTest, LowerAskHasPriorityOverHigherAsk) {
    MatchingEngine engine;
    auto highAsk = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 110, 10);
    auto lowAsk = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 105, 10);

    ASSERT_EQ(engine.getBestAsk(), 105);

    auto buy = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 110, 10);
    ASSERT_EQ(buy.trades.size(), 1u);
    EXPECT_EQ(buy.trades[0].sellOrderId, lowAsk.order.id);
    EXPECT_EQ(buy.trades[0].price, 105);
    EXPECT_EQ(engine.getBestAsk(), 110);
    EXPECT_TRUE(engine.getOrder(highAsk.order.id).has_value());
}

TEST(MatchingEngineTest, TimePriorityFifoAtSamePrice) {
    MatchingEngine engine;
    auto first = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 5);
    auto second = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 5);

    auto buy = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 5);
    ASSERT_EQ(buy.trades.size(), 1u);
    EXPECT_EQ(buy.trades[0].sellOrderId, first.order.id);
    EXPECT_FALSE(engine.getOrder(first.order.id).has_value());
    EXPECT_TRUE(engine.getOrder(second.order.id).has_value());
}

TEST(MatchingEngineTest, PartialFillAndMultipleExecutions) {
    MatchingEngine engine;
    auto s1 = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 5);
    auto s2 = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 101, 10);

    auto buy = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 101, 12);
    ASSERT_EQ(buy.trades.size(), 2u);

    EXPECT_EQ(buy.trades[0].sellOrderId, s1.order.id);
    EXPECT_EQ(buy.trades[0].price, 100);
    EXPECT_EQ(buy.trades[0].quantity, 5);

    EXPECT_EQ(buy.trades[1].sellOrderId, s2.order.id);
    EXPECT_EQ(buy.trades[1].price, 101);
    EXPECT_EQ(buy.trades[1].quantity, 7);

    EXPECT_EQ(buy.order.status, OrderStatus::Filled);
    EXPECT_EQ(buy.order.remainingQuantity, 0);

    auto restingS2 = engine.getOrder(s2.order.id);
    ASSERT_TRUE(restingS2.has_value());
    EXPECT_EQ(restingS2->remainingQuantity, 3);
    EXPECT_EQ(restingS2->status, OrderStatus::PartiallyFilled);
}

TEST(MatchingEngineTest, RestingRemainderWhenIncomingLimitExceedsLiquidity) {
    MatchingEngine engine;
    engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 4);

    auto buy = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    ASSERT_EQ(buy.trades.size(), 1u);
    EXPECT_EQ(buy.order.status, OrderStatus::PartiallyFilled);
    EXPECT_EQ(buy.order.remainingQuantity, 6);
    EXPECT_EQ(engine.getBestBid(), 100);
    EXPECT_FALSE(engine.getBestAsk().has_value());
}

TEST(MatchingEngineTest, MarketOrderSweepsBookAndDoesNotRest) {
    MatchingEngine engine;
    engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 5);
    engine.submitOrder(OrderSide::Sell, OrderType::Limit, 105, 5);

    auto mkt = engine.submitOrder(OrderSide::Buy, OrderType::Market, 0, 15);
    ASSERT_EQ(mkt.trades.size(), 2u);
    EXPECT_EQ(mkt.trades[0].quantity, 5);
    EXPECT_EQ(mkt.trades[1].quantity, 5);
    EXPECT_EQ(mkt.order.remainingQuantity, 5);
    EXPECT_EQ(mkt.order.status, OrderStatus::PartiallyFilled);
    EXPECT_EQ(engine.activeOrderCount(), 0u);
}

TEST(MatchingEngineTest, CancelRemovesOrderAndEmptyPriceLevel) {
    MatchingEngine engine;
    auto b1 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    auto b2 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 95, 10);

    EXPECT_TRUE(engine.cancelOrder(b1.order.id));
    EXPECT_FALSE(engine.cancelOrder(b1.order.id));
    EXPECT_FALSE(engine.getOrder(b1.order.id).has_value());
    EXPECT_EQ(engine.getBestBid(), 95);
    EXPECT_EQ(engine.activeOrderCount(), 1u);
    EXPECT_TRUE(engine.getOrder(b2.order.id).has_value());
}

TEST(MatchingEngineTest, ModifyQuantityDownPreservesTimePriority) {
    MatchingEngine engine;
    auto b1 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    auto b2 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);

    auto mod = engine.modifyOrder(b1.order.id, 100, 6);
    ASSERT_TRUE(mod.accepted);
    EXPECT_EQ(mod.order.remainingQuantity, 6);

    auto sell = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 6);
    ASSERT_EQ(sell.trades.size(), 1u);
    EXPECT_EQ(sell.trades[0].buyOrderId, b1.order.id);
    EXPECT_TRUE(engine.getOrder(b2.order.id).has_value());
}

TEST(MatchingEngineTest, ModifyPriceOrQuantityUpLosesTimePriority) {
    MatchingEngine engine;
    auto b1 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    auto b2 = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);

    auto mod = engine.modifyOrder(b1.order.id, 100, 12);
    ASSERT_TRUE(mod.accepted);
    EXPECT_EQ(mod.order.remainingQuantity, 12);

    auto sell = engine.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 10);
    ASSERT_EQ(sell.trades.size(), 1u);
    EXPECT_EQ(sell.trades[0].buyOrderId, b2.order.id);
}

TEST(MatchingEngineTest, MarketDepthSpreadAndMidPrice) {
    MatchingEngine engine;
    engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 10);
    engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 5);
    engine.submitOrder(OrderSide::Buy, OrderType::Limit, 98, 20);
    engine.submitOrder(OrderSide::Sell, OrderType::Limit, 104, 15);
    engine.submitOrder(OrderSide::Sell, OrderType::Limit, 106, 8);

    EXPECT_EQ(engine.getBestBid(), 100);
    EXPECT_EQ(engine.getBestAsk(), 104);
    EXPECT_EQ(engine.getSpread(), 4);
    EXPECT_DOUBLE_EQ(engine.getMidPrice().value(), 102.0);

    auto depth = engine.getMarketDepth(2);
    ASSERT_EQ(depth.bids.size(), 2u);
    EXPECT_EQ(depth.bids[0].price, 100);
    EXPECT_EQ(depth.bids[0].totalQuantity, 15);
    EXPECT_EQ(depth.bids[0].orderCount, 2u);

    ASSERT_EQ(depth.asks.size(), 2u);
    EXPECT_EQ(depth.asks[0].price, 104);
    EXPECT_EQ(depth.asks[0].totalQuantity, 15);
}

TEST(MatchingEngineTest, RejectsInvalidOrders) {
    MatchingEngine engine;
    auto badQty = engine.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 0);
    EXPECT_FALSE(badQty.accepted);
    EXPECT_EQ(badQty.order.status, OrderStatus::Rejected);

    auto badPrice = engine.submitOrder(OrderSide::Sell, OrderType::Limit, -5, 10);
    EXPECT_FALSE(badPrice.accepted);
    EXPECT_EQ(badPrice.order.status, OrderStatus::Rejected);
}

}  // namespace
}  // namespace obme
