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
  const [showGuide, setShowGuide] = useState(true);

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
      {/* Beginner Guide Banner */}
      {showGuide && (
        <div className="rounded-lg border border-sky-800/60 bg-sky-950/30 p-4 text-xs text-slate-300">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="font-semibold text-sky-300">
                How this Order Book works (Quick Guide)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-300">
                <li>
                  <strong className="text-emerald-400">Buyers (Bids)</strong> list the highest price they are willing to pay.
                </li>
                <li>
                  <strong className="text-rose-400">Sellers (Asks)</strong> list the lowest price they are willing to accept.
                </li>
                <li>
                  When a Buy price meets or beats a Sell price (or you send a <strong>Market</strong> order), the C++ engine matches them into a <strong>Trade</strong> immediately.
                </li>
              </ul>
            </div>
            <button
              onClick={() => setShowGuide(false)}
              className="shrink-0 rounded bg-slate-800 px-2 py-1 text-slate-400 hover:text-slate-200"
            >
              Hide
            </button>
          </div>
        </div>
      )}

      {/* Top Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Best Buyer (Bid)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400">
            {bestBid !== null ? bestBid : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Best Seller (Ask)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-rose-400">
            {bestAsk !== null ? bestAsk : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Price Gap (Spread)</div>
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
          Risk / Engine Notice: {state.lastError}
        </div>
      )}

      {/* Main 3-Column Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Order Book */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-semibold text-slate-200">Live Order Book</h2>
          <p className="mb-3 text-xs text-slate-400">
            Waiting orders sorted by best price
          </p>
          <div className="grid grid-cols-3 border-b border-slate-800 pb-1 text-xs text-slate-400">
            <span>Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Orders</span>
          </div>

          <div className="mt-2 space-y-1">
            <div className="text-[11px] font-medium text-rose-400/80">Sellers (Asks)</div>
            {[...state.asks].slice(0, 6).reverse().map((level) => (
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
              <div className="py-2 text-center text-xs text-slate-500">No waiting sellers</div>
            )}
          </div>

          <div className="my-2 border-y border-slate-800 py-1 text-center font-mono text-xs text-slate-400">
            Gap (Spread): {spread !== null ? spread : 'N/A'}
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-emerald-400/80">Buyers (Bids)</div>
            {state.bids.slice(0, 6).map((level) => (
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
              <div className="py-2 text-center text-xs text-slate-500">No waiting buyers</div>
            )}
          </div>
        </div>

        {/* Place an Order */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-semibold text-slate-200">Place an Order</h2>
          <p className="mb-3 text-xs text-slate-400">
            Send a real order to the C++ matching engine
          </p>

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
                LIMIT (Set Price)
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
                MARKET (Instant)
              </button>
            </div>

            <div className="text-[11px] text-slate-400">
              {orderType === 'LIMIT'
                ? 'Limit order waits in the book if no match is available at your price.'
                : 'Market order fills immediately against the best available orders.'}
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

          {/* 1-Click Beginner Actions */}
          <div className="mt-4 border-t border-slate-800 pt-3">
            <div className="mb-2 text-[11px] text-slate-400">Quick try (1 click):</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={state.status !== 'connected'}
                onClick={() => onSubmitOrder('BUY', 'MARKET', 0, 5)}
                className="rounded bg-emerald-950/70 px-2 py-1.5 text-xs text-emerald-300 hover:bg-emerald-900/70 disabled:opacity-40"
              >
                Buy 5 Now (Market)
              </button>
              <button
                type="button"
                disabled={state.status !== 'connected'}
                onClick={() => onSubmitOrder('SELL', 'MARKET', 0, 5)}
                className="rounded bg-rose-950/70 px-2 py-1.5 text-xs text-rose-300 hover:bg-rose-900/70 disabled:opacity-40"
              >
                Sell 5 Now (Market)
              </button>
            </div>
          </div>
        </div>

        {/* Recent Trades */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-semibold text-slate-200">Recent Executed Trades</h2>
          <p className="mb-3 text-xs text-slate-400">
            Matched buyer &amp; seller pairs
          </p>
          <div className="grid grid-cols-4 border-b border-slate-800 pb-1 text-xs text-slate-400">
            <span>Trade</span>
            <span className="text-right">Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Time</span>
          </div>
          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
            {state.trades.slice(0, 12).map((t) => (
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
        <h2 className="mb-2 text-sm font-semibold text-slate-200">
          Your Open / Waiting Orders ({Math.min(activeOrders.length, 10)}
          {activeOrders.length > 10 ? ` of ${activeOrders.length}` : ''})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2">Order ID</th>
                <th>Side</th>
                <th>Type</th>
                <th className="text-right">Price</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {activeOrders.slice(0, 10).map((o) => (
                <tr key={o.id}>
                  <td className="py-2 text-slate-300">#{o.id}</td>
                  <td className={o.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                    {o.side}
                  </td>
                  <td className="text-slate-300">{o.orderType}</td>
                  <td className="text-right">{o.price}</td>
                  <td className="text-right">
                    {o.remainingQuantity} / {o.originalQuantity}
                  </td>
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
                  <td colSpan={7} className="py-4 text-center text-slate-500">
                    No open orders right now — submit a Limit order above to see it here.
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
