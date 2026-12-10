import { useState } from 'react';
import type { EngineState } from '../hooks/useEngineSocket';
import type { OrderSide, OrderType } from '../types/engine';

interface Props {
  state: EngineState;
  onSubmitOrder: (side: OrderSide, orderType: OrderType, price: number, quantity: number) => boolean;
  onCancelOrder: (orderId: number) => boolean;
}

export function TradingTerminal({ state, onSubmitOrder, onCancelOrder }: Props) {
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('LIMIT');
  const [price, setPrice] = useState('10000');
  const [quantity, setQuantity] = useState('10');

  const bestBid = state.bids.length > 0 ? state.bids[0].price : null;
  const bestAsk = state.asks.length > 0 ? state.asks[0].price : null;
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const midPrice = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;

  const maxLevelQty = Math.max(
    1,
    ...state.bids.map((b) => b.quantity),
    ...state.asks.map((a) => a.quantity)
  );

  const activeOrders = state.orders.filter(
    (o) => o.status === 'NEW' || o.status === 'PARTIALLY_FILLED'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = parseInt(quantity, 10);
    const priceNum = orderType === 'MARKET' ? 0 : parseInt(price, 10);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return;
    if (orderType === 'LIMIT' && (!Number.isFinite(priceNum) || priceNum <= 0)) return;
    onSubmitOrder(side, orderType, priceNum, qtyNum);
  };

  return (
    <div className="space-y-4">
      {/* Top Quote Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Best Bid</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400">
            {bestBid !== null ? bestBid : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Best Ask</div>
          <div className="mt-1 font-mono text-lg font-semibold text-rose-400">
            {bestAsk !== null ? bestAsk : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Spread</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-100">
            {spread !== null ? spread : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Mid-Price</div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-400">
            {midPrice !== null ? midPrice.toFixed(1) : 'N/A'}
          </div>
        </div>
      </div>

      {state.lastError && (
        <div className="rounded-lg border border-rose-800 bg-rose-950/60 px-4 py-2 text-sm text-rose-300">
          Engine Notice: {state.lastError}
        </div>
      )}

      {/* Main 3-Column Terminal Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Order Book */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Order Book
          </h2>
          <div className="grid grid-cols-3 border-b border-slate-800 pb-1 text-xs text-slate-400">
            <span>Price</span>
            <span className="text-right">Quantity</span>
            <span className="text-right">Orders</span>
          </div>

          <div className="mt-2 space-y-1">
            {[...state.asks].slice(0, 8).reverse().map((level) => (
              <div
                key={`ask-${level.price}`}
                className="relative grid grid-cols-3 items-center rounded px-1.5 py-0.5 font-mono text-xs"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-rose-500/15"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative text-rose-400">{level.price}</span>
                <span className="relative text-right text-slate-200">{level.quantity}</span>
                <span className="relative text-right text-slate-400">{level.orderCount}</span>
              </div>
            ))}
            {state.asks.length === 0 && (
              <div className="py-2 text-center text-xs text-slate-500">No resting asks</div>
            )}
          </div>

          <div className="my-2 border-y border-slate-800 py-1 text-center font-mono text-xs text-slate-400">
            Spread: {spread !== null ? spread : 'N/A'}
          </div>

          <div className="space-y-1">
            {state.bids.slice(0, 8).map((level) => (
              <div
                key={`bid-${level.price}`}
                className="relative grid grid-cols-3 items-center rounded px-1.5 py-0.5 font-mono text-xs"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-emerald-500/15"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative text-emerald-400">{level.price}</span>
                <span className="relative text-right text-slate-200">{level.quantity}</span>
                <span className="relative text-right text-slate-400">{level.orderCount}</span>
              </div>
            ))}
            {state.bids.length === 0 && (
              <div className="py-2 text-center text-xs text-slate-500">No resting bids</div>
            )}
          </div>
        </div>

        {/* Order Entry */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Order Entry
          </h2>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`rounded-md py-2 text-sm font-semibold transition ${
                  side === 'BUY'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                BUY
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`rounded-md py-2 text-sm font-semibold transition ${
                  side === 'SELL'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                SELL
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrderType('LIMIT')}
                className={`rounded-md py-1.5 text-xs font-medium ${
                  orderType === 'LIMIT'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                LIMIT
              </button>
              <button
                type="button"
                onClick={() => setOrderType('MARKET')}
                className={`rounded-md py-1.5 text-xs font-medium ${
                  orderType === 'MARKET'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                MARKET
              </button>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label className="mb-1 block text-xs text-slate-400">Price (ticks)</label>
                <input
                  type="number"
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-400">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={state.status !== 'connected'}
              className={`w-full rounded-md py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                side === 'BUY'
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              Submit {side} {orderType}
            </button>
          </form>
        </div>

        {/* Recent Trades */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Recent Trades
          </h2>
          <div className="grid grid-cols-4 border-b border-slate-800 pb-1 text-xs text-slate-400">
            <span>ID</span>
            <span className="text-right">Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Time</span>
          </div>
          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
            {state.trades.slice(0, 30).map((t) => (
              <div
                key={`trade-${t.id}-${t.sequence}`}
                className="grid grid-cols-4 font-mono text-xs text-slate-200"
              >
                <span className="text-slate-400">#{t.id}</span>
                <span className="text-right text-sky-400">{t.price}</span>
                <span className="text-right">{t.quantity}</span>
                <span className="text-right text-slate-400">
                  {new Date(t.timestamp).toLocaleTimeString([], {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
            {state.trades.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                No executed trades yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Orders */}
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
          Active Orders ({activeOrders.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2">Order ID</th>
                <th>Side</th>
                <th>Type</th>
                <th className="text-right">Price</th>
                <th className="text-right">Orig Qty</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {activeOrders.map((o) => (
                <tr key={o.id}>
                  <td className="py-2 text-slate-300">#{o.id}</td>
                  <td className={o.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                    {o.side}
                  </td>
                  <td className="text-slate-300">{o.orderType}</td>
                  <td className="text-right">{o.price}</td>
                  <td className="text-right">{o.originalQuantity}</td>
                  <td className="text-right">{o.remainingQuantity}</td>
                  <td className="text-amber-400">{o.status}</td>
                  <td className="text-right">
                    <button
                      onClick={() => onCancelOrder(o.id)}
                      className="rounded bg-slate-800 px-2 py-1 text-rose-400 hover:bg-slate-700"
                    >
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
              {activeOrders.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-slate-500">
                    No active orders
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
