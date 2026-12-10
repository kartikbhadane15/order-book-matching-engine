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
    <div className="space-y-5">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Best Bid (Buyer)</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#09825D]">
            {bestBid !== null ? bestBid.toLocaleString() : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Best Ask (Seller)</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#DF1B41]">
            {bestAsk !== null ? bestAsk.toLocaleString() : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Spread</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {spread !== null ? spread.toLocaleString() : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Mid-Price</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#635BFF]">
            {midPrice !== null ? midPrice.toFixed(1) : '—'}
          </div>
        </div>
      </div>

      {state.lastError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-[#DF1B41]">
          {state.lastError}
        </div>
      )}

      {/* Main 3-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Order Book */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#0A2540]">Order Book</h2>
            <span className="text-[11px] text-[#697386]">Price-time priority</span>
          </div>

          <div className="mt-3 grid grid-cols-3 border-b border-[#E3E8EE] pb-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
            <span>Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Orders</span>
          </div>

          <div className="mt-2 space-y-1">
            <div className="text-[11px] font-medium text-[#DF1B41]">Sellers (Asks)</div>
            {[...state.asks].slice(0, 6).reverse().map((level) => (
              <div
                key={`ask-${level.price}`}
                className="relative grid grid-cols-3 items-center rounded px-2 py-1 tabular-nums text-xs"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-rose-500/10"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative font-medium text-[#DF1B41]">{level.price}</span>
                <span className="relative text-right text-[#0A2540]">{level.quantity}</span>
                <span className="relative text-right text-[#697386]">{level.orderCount}</span>
              </div>
            ))}
            {state.asks.length === 0 && (
              <div className="py-3 text-center text-xs text-[#697386]">No resting asks</div>
            )}
          </div>

          <div className="my-2.5 flex items-center justify-between rounded-md bg-[#F6F9FC] px-2.5 py-1.5 text-xs text-[#425466]">
            <span>Spread</span>
            <span className="tabular-nums font-semibold text-[#0A2540]">
              {spread !== null ? spread : '—'}
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-[#09825D]">Buyers (Bids)</div>
            {state.bids.slice(0, 6).map((level) => (
              <div
                key={`bid-${level.price}`}
                className="relative grid grid-cols-3 items-center rounded px-2 py-1 tabular-nums text-xs"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-emerald-500/10"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative font-medium text-[#09825D]">{level.price}</span>
                <span className="relative text-right text-[#0A2540]">{level.quantity}</span>
                <span className="relative text-right text-[#697386]">{level.orderCount}</span>
              </div>
            ))}
            {state.bids.length === 0 && (
              <div className="py-3 text-center text-xs text-[#697386]">No resting bids</div>
            )}
          </div>
        </div>

        {/* Order Entry */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#0A2540]">New Order</h2>
            <span className="text-[11px] text-[#697386]">Submits to C++ engine</span>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F6F9FC] p-1">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  side === 'BUY'
                    ? 'bg-white text-[#09825D] shadow-sm'
                    : 'text-[#697386] hover:text-[#0A2540]'
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  side === 'SELL'
                    ? 'bg-white text-[#DF1B41] shadow-sm'
                    : 'text-[#697386] hover:text-[#0A2540]'
                }`}
              >
                Sell
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrderType('LIMIT')}
                className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                  orderType === 'LIMIT'
                    ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                    : 'border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]'
                }`}
              >
                Limit Order
              </button>
              <button
                type="button"
                onClick={() => setOrderType('MARKET')}
                className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                  orderType === 'MARKET'
                    ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                    : 'border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]'
                }`}
              >
                Market Order
              </button>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#425466]">
                  Price (ticks)
                </label>
                <input
                  type="number"
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 tabular-nums text-sm text-[#0A2540] shadow-xs focus:border-[#635BFF] focus:outline-none focus:ring-2 focus:ring-[#635BFF]/20"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#425466]">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 tabular-nums text-sm text-[#0A2540] shadow-xs focus:border-[#635BFF] focus:outline-none focus:ring-2 focus:ring-[#635BFF]/20"
              />
            </div>

            <button
              type="submit"
              disabled={state.status !== 'connected'}
              className="w-full rounded-lg bg-[#635BFF] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#5851DF] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Submit {side === 'BUY' ? 'Buy' : 'Sell'} {orderType === 'LIMIT' ? 'Limit' : 'Market'} Order
            </button>
          </form>

          <div className="mt-4 border-t border-[#E3E8EE] pt-3">
            <div className="mb-2 text-[11px] font-medium text-[#697386]">Quick test</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={state.status !== 'connected'}
                onClick={() => onSubmitOrder('BUY', 'MARKET', 0, 5)}
                className="rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-medium text-[#09825D] hover:bg-emerald-100 disabled:opacity-40"
              >
                Buy 5 Market
              </button>
              <button
                type="button"
                disabled={state.status !== 'connected'}
                onClick={() => onSubmitOrder('SELL', 'MARKET', 0, 5)}
                className="rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-xs font-medium text-[#DF1B41] hover:bg-rose-100 disabled:opacity-40"
              >
                Sell 5 Market
              </button>
            </div>
          </div>
        </div>

        {/* Recent Trades */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#0A2540]">Recent Trades</h2>
            <span className="text-[11px] text-[#697386]">Latest 12 fills</span>
          </div>

          <div className="mt-3 grid grid-cols-4 border-b border-[#E3E8EE] pb-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
            <span>ID</span>
            <span className="text-right">Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Time</span>
          </div>

          <div className="mt-2 space-y-1.5">
            {state.trades.slice(0, 12).map((t) => (
              <div
                key={`trade-${t.id}-${t.sequence}`}
                className="grid grid-cols-4 items-center tabular-nums text-xs"
              >
                <span className="text-[#697386]">#{t.id}</span>
                <span className="text-right font-medium text-[#0A2540]">{t.price}</span>
                <span className="text-right text-[#425466]">{t.quantity}</span>
                <span className="text-right text-[#697386]">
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
              <div className="py-10 text-center text-xs text-[#697386]">
                Waiting for trades...
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Open Orders */}
      <div className="stripe-card p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#0A2540]">
            Open Orders ({Math.min(activeOrders.length, 10)}
            {activeOrders.length > 10 ? ` of ${activeOrders.length}` : ''})
          </h2>
          <span className="text-[11px] text-[#697386]">Showing up to 10 most recent</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E3E8EE] text-[11px] font-medium uppercase tracking-wider text-[#697386]">
              <tr>
                <th className="py-2.5">Order</th>
                <th>Side</th>
                <th>Type</th>
                <th className="text-right">Price</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE]">
              {activeOrders.slice(0, 10).map((o) => (
                <tr key={o.id} className="hover:bg-[#F6F9FC]">
                  <td className="py-2.5 font-mono text-[#425466]">#{o.id}</td>
                  <td>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        o.side === 'BUY'
                          ? 'bg-emerald-50 text-[#09825D]'
                          : 'bg-rose-50 text-[#DF1B41]'
                      }`}
                    >
                      {o.side}
                    </span>
                  </td>
                  <td className="text-[#425466]">{o.orderType}</td>
                  <td className="text-right tabular-nums font-medium text-[#0A2540]">
                    {o.price}
                  </td>
                  <td className="text-right tabular-nums text-[#425466]">
                    {o.remainingQuantity} / {o.originalQuantity}
                  </td>
                  <td>
                    <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      {o.status}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      onClick={() => onCancelOrder(o.id)}
                      className="rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-xs font-medium text-[#425466] hover:border-rose-200 hover:bg-rose-50 hover:text-[#DF1B41]"
                    >
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
              {activeOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[#697386]">
                    No open orders right now.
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
