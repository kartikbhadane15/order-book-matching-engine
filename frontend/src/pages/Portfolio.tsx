import type { EngineState } from '../hooks/useEngineSocket';

interface Props {
  state: EngineState;
}

const INITIAL_SIMULATED_CASH = 10_000_000;

export function Portfolio({ state }: Props) {
  const orderMap = new Map(state.orders.map((o) => [o.id, o]));
  let cashBalance = INITIAL_SIMULATED_CASH;
  let position = 0;
  let costBasis = 0;
  let realizedPnl = 0;

  for (const t of [...state.trades].reverse()) {
    const isBuy = orderMap.has(t.buyOrderId);
    const isSell = orderMap.has(t.sellOrderId);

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
    .filter(
      (o) =>
        o.side === 'BUY' &&
        o.orderType === 'LIMIT' &&
        (o.status === 'NEW' || o.status === 'PARTIALLY_FILLED')
    )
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
      <div className="rounded-xl border border-[#E3E8EE] bg-white px-4 py-3 text-xs text-[#425466]">
        <span className="mr-2 rounded bg-[#635BFF]/10 px-2 py-0.5 font-semibold text-[#635BFF]">
          Simulation
        </span>
        Balances and positions are simulated locally from engine events (not a real brokerage account).
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Simulated Cash Balance</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {cashBalance.toLocaleString()}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Available Buying Power</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#635BFF]">
            {availableBuyingPower.toLocaleString()}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Net Open Position</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {position}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Average Execution Price</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {avgExecPrice !== null ? avgExecPrice.toFixed(2) : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Realized P&amp;L</div>
          <div
            className={`mt-1 tabular-nums text-2xl font-semibold ${
              realizedPnl >= 0 ? 'text-[#09825D]' : 'text-[#DF1B41]'
            }`}
          >
            {realizedPnl.toFixed(2)}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Unrealized P&amp;L</div>
          <div
            className={`mt-1 tabular-nums text-2xl font-semibold ${
              unrealizedPnl >= 0 ? 'text-[#09825D]' : 'text-[#DF1B41]'
            }`}
          >
            {unrealizedPnl.toFixed(2)}
          </div>
        </div>
      </div>
    </div>
  );
}
