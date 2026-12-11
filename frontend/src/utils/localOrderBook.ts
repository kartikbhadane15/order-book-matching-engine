import type { Order, OrderSide, OrderType, PriceLevel, Trade } from '../types/engine';

export interface SimulationSnapshot {
  bids: PriceLevel[];
  asks: PriceLevel[];
  orders: Order[];
  trades: Trade[];
  lastSummary: string;
}

interface RestingOrder {
  id: number;
  side: OrderSide;
  price: number;
  originalQuantity: number;
  remainingQuantity: number;
  sequence: number;
  label?: string;
}

/**
 * Deterministic in-browser Price-Time Priority (FIFO) Order Book simulator.
 * Mirrors the C++20 MatchingEngine behavior for interactive tutorials and
 * distraction-free manual simulation.
 */
export class LocalOrderBook {
  private nextOrderId = 1;
  private nextTradeId = 1;
  private sequence = 1;
  private bids: RestingOrder[] = [];
  private asks: RestingOrder[] = [];
  private orderHistory: Order[] = [];
  private trades: Trade[] = [];
  private lastSummary = 'Book is empty. Add bids or asks to begin.';

  reset(seedBalanced = false): SimulationSnapshot {
    this.nextOrderId = 1;
    this.nextTradeId = 1;
    this.sequence = 1;
    this.bids = [];
    this.asks = [];
    this.orderHistory = [];
    this.trades = [];
    this.lastSummary = 'Book reset.';

    if (seedBalanced) {
      this.submitOrder('BUY', 'LIMIT', 9900, 15, 'Seed Bid 1');
      this.submitOrder('BUY', 'LIMIT', 10000, 10, 'Seed Bid 2');
      this.submitOrder('SELL', 'LIMIT', 10100, 10, 'Seed Ask 1');
      this.submitOrder('SELL', 'LIMIT', 10200, 20, 'Seed Ask 2');
      this.lastSummary =
        'Seeded balanced book: Best Bid 10,000 (qty 10) vs Best Ask 10,100 (qty 10). Spread = 100.';
    }

    return this.getSnapshot();
  }

  submitOrder(
    side: OrderSide,
    orderType: OrderType,
    price: number,
    quantity: number,
    label?: string
  ): SimulationSnapshot {
    const id = this.nextOrderId++;
    const seq = this.sequence++;
    let remaining = quantity;
    const executedTrades: Trade[] = [];

    if (side === 'BUY') {
      // Sort asks: lowest price first, then earliest sequence (FIFO)
      this.asks.sort((a, b) => (a.price !== b.price ? a.price - b.price : a.sequence - b.sequence));

      while (remaining > 0 && this.asks.length > 0) {
        const bestAsk = this.asks[0];
        const crosses = orderType === 'MARKET' || price >= bestAsk.price;
        if (!crosses) break;

        const fillQty = Math.min(remaining, bestAsk.remainingQuantity);
        remaining -= fillQty;
        bestAsk.remainingQuantity -= fillQty;

        const trade: Trade = {
          id: this.nextTradeId++,
          buyOrderId: id,
          sellOrderId: bestAsk.id,
          price: bestAsk.price,
          quantity: fillQty,
          sequence: this.sequence++,
          timestamp: Date.now(),
        };
        executedTrades.push(trade);
        this.trades.unshift(trade);
        this.updateOrderHistory(bestAsk.id, bestAsk.remainingQuantity);

        if (bestAsk.remainingQuantity === 0) {
          this.asks.shift();
        }
      }

      if (remaining > 0 && orderType === 'LIMIT') {
        this.bids.push({
          id,
          side,
          price,
          originalQuantity: quantity,
          remainingQuantity: remaining,
          sequence: seq,
          label,
        });
      }
    } else {
      // Sort bids: highest price first, then earliest sequence (FIFO)
      this.bids.sort((a, b) => (a.price !== b.price ? b.price - a.price : a.sequence - b.sequence));

      while (remaining > 0 && this.bids.length > 0) {
        const bestBid = this.bids[0];
        const crosses = orderType === 'MARKET' || price <= bestBid.price;
        if (!crosses) break;

        const fillQty = Math.min(remaining, bestBid.remainingQuantity);
        remaining -= fillQty;
        bestBid.remainingQuantity -= fillQty;

        const trade: Trade = {
          id: this.nextTradeId++,
          buyOrderId: bestBid.id,
          sellOrderId: id,
          price: bestBid.price,
          quantity: fillQty,
          sequence: this.sequence++,
          timestamp: Date.now(),
        };
        executedTrades.push(trade);
        this.trades.unshift(trade);
        this.updateOrderHistory(bestBid.id, bestBid.remainingQuantity);

        if (bestBid.remainingQuantity === 0) {
          this.bids.shift();
        }
      }

      if (remaining > 0 && orderType === 'LIMIT') {
        this.asks.push({
          id,
          side,
          price,
          originalQuantity: quantity,
          remainingQuantity: remaining,
          sequence: seq,
          label,
        });
      }
    }

    const filled = quantity - remaining;
    const status: Order['status'] =
      remaining === 0
        ? 'FILLED'
        : filled > 0
        ? orderType === 'MARKET'
          ? 'CANCELLED'
          : 'PARTIALLY_FILLED'
        : orderType === 'MARKET'
        ? 'CANCELLED'
        : 'NEW';

    const orderRecord: Order = {
      id,
      side,
      orderType,
      price: orderType === 'MARKET' ? 0 : price,
      originalQuantity: quantity,
      remainingQuantity: orderType === 'MARKET' ? 0 : remaining,
      status,
      sequence: seq,
    };

    this.orderHistory.unshift(orderRecord);
    this.orderHistory = this.orderHistory.slice(0, 50);
    this.trades = this.trades.slice(0, 50);

    if (executedTrades.length > 0) {
      const fillText = executedTrades
        .map((t) => `${t.quantity} @ ${t.price.toLocaleString()}`)
        .join(', ');
      if (remaining > 0 && orderType === 'LIMIT') {
        this.lastSummary = `Order #${id} (${side} ${quantity} @ ${price.toLocaleString()}) matched ${fillText}, and ${remaining} rested on the ${side === 'BUY' ? 'Bid' : 'Ask'} book.`;
      } else if (remaining > 0 && orderType === 'MARKET') {
        this.lastSummary = `Market Order #${id} (${side} ${quantity}) matched ${fillText}; ${remaining} could not fill (no more liquidity).`;
      } else {
        this.lastSummary = `Order #${id} (${side} ${orderType} ${quantity}${orderType === 'LIMIT' ? ` @ ${price.toLocaleString()}` : ''}) fully filled: ${fillText}.`;
      }
    } else if (orderType === 'MARKET') {
      this.lastSummary = `Market Order #${id} (${side} ${quantity}) had no opposite orders to match against.`;
    } else {
      this.lastSummary = `Order #${id} (${side} ${quantity} @ ${price.toLocaleString()}) did not cross the spread, so it rested on the ${side === 'BUY' ? 'Bid' : 'Ask'} book.`;
    }

    return this.getSnapshot();
  }

  cancelOrder(orderId: number): SimulationSnapshot {
    const bidIdx = this.bids.findIndex((o) => o.id === orderId);
    const askIdx = this.asks.findIndex((o) => o.id === orderId);

    if (bidIdx >= 0) {
      this.bids.splice(bidIdx, 1);
      this.markCancelled(orderId);
      this.lastSummary = `Cancelled resting Buy Order #${orderId} and removed it from the Bid book.`;
    } else if (askIdx >= 0) {
      this.asks.splice(askIdx, 1);
      this.markCancelled(orderId);
      this.lastSummary = `Cancelled resting Sell Order #${orderId} and removed it from the Ask book.`;
    } else {
      this.lastSummary = `Order #${orderId} is no longer active on the book.`;
    }

    return this.getSnapshot();
  }

  private updateOrderHistory(orderId: number, remainingQuantity: number) {
    const idx = this.orderHistory.findIndex((o) => o.id === orderId);
    if (idx >= 0) {
      this.orderHistory[idx] = {
        ...this.orderHistory[idx],
        remainingQuantity,
        status: remainingQuantity === 0 ? 'FILLED' : 'PARTIALLY_FILLED',
      };
    }
  }

  private markCancelled(orderId: number) {
    const idx = this.orderHistory.findIndex((o) => o.id === orderId);
    if (idx >= 0) {
      this.orderHistory[idx] = {
        ...this.orderHistory[idx],
        remainingQuantity: 0,
        status: 'CANCELLED',
      };
    }
  }

  getSnapshot(): SimulationSnapshot {
    const bidMap = new Map<number, { quantity: number; orderCount: number }>();
    for (const o of this.bids) {
      const cur = bidMap.get(o.price) ?? { quantity: 0, orderCount: 0 };
      bidMap.set(o.price, {
        quantity: cur.quantity + o.remainingQuantity,
        orderCount: cur.orderCount + 1,
      });
    }

    const askMap = new Map<number, { quantity: number; orderCount: number }>();
    for (const o of this.asks) {
      const cur = askMap.get(o.price) ?? { quantity: 0, orderCount: 0 };
      askMap.set(o.price, {
        quantity: cur.quantity + o.remainingQuantity,
        orderCount: cur.orderCount + 1,
      });
    }

    const bids: PriceLevel[] = [...bidMap.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([price, v]) => ({ price, quantity: v.quantity, orderCount: v.orderCount }));

    const asks: PriceLevel[] = [...askMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([price, v]) => ({ price, quantity: v.quantity, orderCount: v.orderCount }));

    return {
      bids,
      asks,
      orders: [...this.orderHistory],
      trades: [...this.trades],
      lastSummary: this.lastSummary,
    };
  }
}
