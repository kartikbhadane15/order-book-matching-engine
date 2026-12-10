import type { EngineState } from '../hooks/useEngineSocket';

interface Props {
  state: EngineState;
}

function SimpleLineChart({
  values,
  stroke,
  emptyLabel,
}: {
  values: number[];
  stroke: string;
  emptyLabel: string;
}) {
  if (values.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-slate-500">
        {emptyLabel}
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 400;
  const height = 140;

  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 16) - 8;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-40 w-full">
        <polyline fill="none" stroke={stroke} strokeWidth="2" points={points} />
      </svg>
      <div className="flex justify-between font-mono text-xs text-slate-400">
        <span>Min: {min}</span>
        <span>Latest: {values[values.length - 1]}</span>
        <span>Max: {max}</span>
      </div>
    </div>
  );
}

export function MarketAnalytics({ state }: Props) {
  const orderedTrades = [...state.trades].reverse();
  const tradePrices = orderedTrades.map((t) => t.price);
  const totalVolume = state.trades.reduce((acc, t) => acc + t.quantity, 0);
  const totalNotional = state.trades.reduce((acc, t) => acc + t.price * t.quantity, 0);
  const avgTradeSize = state.trades.length > 0 ? totalVolume / state.trades.length : null;
  const vwap = totalVolume > 0 ? totalNotional / totalVolume : null;

  const spreads = state.spreadHistory
    .map((s) => s.spread)
    .filter((s): s is number => s !== null);

  const maxDepthQty = Math.max(
    1,
    ...state.bids.map((b) => b.quantity),
    ...state.asks.map((a) => a.quantity)
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Executed Trades</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-100">
            {state.trades.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Total Volume</div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-400">
            {totalVolume}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">VWAP</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400">
            {vwap !== null ? vwap.toFixed(2) : 'N/A'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
          <div className="text-xs text-slate-400">Avg Trade Size</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-100">
            {avgTradeSize !== null ? avgTradeSize.toFixed(2) : 'N/A'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Execution Price History
          </h2>
          <SimpleLineChart
            values={tradePrices}
            stroke="#38bdf8"
            emptyLabel="Waiting for at least 2 trades from engine..."
          />
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Spread History
          </h2>
          <SimpleLineChart
            values={spreads}
            stroke="#f59e0b"
            emptyLabel="Waiting for two-sided book quotes..."
          />
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Market Depth
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="text-xs text-emerald-400">Bids</div>
              {state.bids.slice(0, 8).map((b) => (
                <div key={`depth-b-${b.price}`} className="flex items-center gap-2 font-mono text-xs">
                  <span className="w-14 text-slate-300">{b.price}</span>
                  <div className="h-3 flex-1 rounded bg-slate-800">
                    <div
                      className="h-3 rounded bg-emerald-500"
                      style={{ width: `${(b.quantity / maxDepthQty) * 100}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-slate-400">{b.quantity}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <div className="text-xs text-rose-400">Asks</div>
              {state.asks.slice(0, 8).map((a) => (
                <div key={`depth-a-${a.price}`} className="flex items-center gap-2 font-mono text-xs">
                  <span className="w-14 text-slate-300">{a.price}</span>
                  <div className="h-3 flex-1 rounded bg-slate-800">
                    <div
                      className="h-3 rounded bg-rose-500"
                      style={{ width: `${(a.quantity / maxDepthQty) * 100}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-slate-400">{a.quantity}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Recent Trade Volume Bars
          </h2>
          {orderedTrades.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-slate-500">
              No trade volume recorded yet
            </div>
          ) : (
            <div className="flex h-40 items-end gap-1 pt-4">
              {orderedTrades.slice(-30).map((t) => {
                const maxQ = Math.max(1, ...orderedTrades.slice(-30).map((x) => x.quantity));
                const h = Math.max(6, (t.quantity / maxQ) * 100);
                return (
                  <div
                    key={`vol-${t.id}-${t.sequence}`}
                    title={`Trade #${t.id}: ${t.quantity} @ ${t.price}`}
                    className="flex-1 rounded-t bg-sky-500/70"
                    style={{ height: `${h}%` }}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
