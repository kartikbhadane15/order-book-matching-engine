import type { EngineState } from '../hooks/useEngineSocket';

interface Props {
  state: EngineState;
}

const INITIAL_SIMULATED_CASH = 10_000_000;

export function Portfolio({ state }: Props) {
  // Derive simulated account metrics from real engine orders & trades.
  const orderMap = new Map(state.orders.map((o) => [o.id, o]));
  let cashBalance = INITIAL_SIMULATED_CASH;
  let position = 0;
  let costBasis = 0;
  let realizedPnl = 0;

  for (const t of [...state.trades].reverse()) {
    const isBuy = orderMap.has(t.buyOrderId);
    const isSell = orderMap.has(t.sellOrderId);

    // Track net impact of observed trades if side is known, otherwise track last price.
    if (isBuy && !isSell) {
      cashBalance -= t.price * t.quantity;
      if (position >= 0) {
        costBasis += t.price * t.quantity;
        position += t.quantity;
      } else {
        const avgEntry = Math.abs(costBasis / position);
        const closed = Math.min(t.quantity, Math.abs(position));
        realizedPnl += (avgEntry - t.price) * closed;
        position += t.quantity;
        costBasis = position * t.price;
      }
    } else if (isSell && !isBuy) {
      cashBalance += t.price * t.quantity;
      if (position <= 0) {
        costBasis += t.price * t.quantity;
        position -= t.quantity;
      } else {
        const avgEntry = costBasis / position;
        const closed = Math.min(t.quantity, position);
        realizedPnl += (t.price - avgEntry) * closed;
        position -= t.quantity;
        costBasis = Math.abs(position) * t.price;
      }
    }
  }

  const reserved = state.orders
    .filter((o) => o.side === 'BUY' && o.orderType === 'LIMIT' && (o.status === 'NEW' || o.status === 'PARTIALLY_FILLED'))
    .reduce((acc, o) => acc + o.price * o.remainingQuantity, 0);

  const availableBuyingPower = cashBalance - reserved;
  const avgExecPrice = position !== 0 ? Math.abs(costBasis / position) : null;
  const markPrice =
    state.bids.length > 0 && state.asks.length > 0
      ? (state.bids[0].price + state.asks[0].price) / 2
      : state.trades.length > 0
      ? state.trades[0].price
      : null;

  const unrealizedPnl =
    position !== 0 && avgExecPrice !== null && markPrice !== null
      ? position > 0
        ? (markPrice - avgExecPrice) * position
        : (avgExecPrice - markPrice) * Math.abs(position)
      : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-700/60 bg-amber-950/40 px-4 py-3 text-xs text-amber-200">
        <strong>Simulation Notice:</strong> This portfolio displays simulated
        balances, positions, and P&amp;L derived from local engine events. It is
        not connected to a real brokerage account.
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Simulated Cash Balance</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100">
            {cashBalance.toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Available Buying Power</div>
          <div className="mt-1 font-mono text-xl font-semibold text-sky-400">
            {availableBuyingPower.toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Net Open Position</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100">
            {position}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Average Execution Price</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-100">
            {avgExecPrice !== null ? avgExecPrice.toFixed(2) : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Realized P&amp;L</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {realizedPnl.toFixed(2)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Unrealized P&amp;L</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {unrealizedPnl.toFixed(2)}
          </div>
        </div>
      </div>
    </div>
  );
}
