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
      <div className="flex h-40 items-center justify-center text-xs text-[#697386]">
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
        <polyline fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" points={points} />
      </svg>
      <div className="mt-2 flex justify-between border-t border-[#E3E8EE] pt-2 tabular-nums text-xs text-[#697386]">
        <span>Min: {min}</span>
        <span className="font-medium text-[#0A2540]">Latest: {values[values.length - 1]}</span>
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
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Sampled Trades</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {state.trades.length}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Sampled Volume</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#635BFF]">
            {totalVolume}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">VWAP</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#09825D]">
            {vwap !== null ? vwap.toFixed(2) : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Avg Trade Size</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#0A2540]">
            {avgTradeSize !== null ? avgTradeSize.toFixed(2) : '—'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="stripe-card p-5">
          <h2 className="mb-2 text-sm font-semibold text-[#0A2540]">
            Execution Price History
          </h2>
          <SimpleLineChart
            values={tradePrices}
            stroke="#635BFF"
            emptyLabel="Waiting for at least 2 trades..."
          />
        </div>

        <div className="stripe-card p-5">
          <h2 className="mb-2 text-sm font-semibold text-[#0A2540]">
            Spread History
          </h2>
          <SimpleLineChart
            values={spreads}
            stroke="#09825D"
            emptyLabel="Waiting for two-sided quotes..."
          />
        </div>

        <div className="stripe-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#0A2540]">Market Depth</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#09825D]">Bids</div>
              {state.bids.slice(0, 8).map((b) => (
                <div key={`depth-b-${b.price}`} className="flex items-center gap-2 tabular-nums text-xs">
                  <span className="w-12 text-[#425466]">{b.price}</span>
                  <div className="h-2.5 flex-1 rounded-full bg-[#F6F9FC]">
                    <div
                      className="h-2.5 rounded-full bg-[#09825D]"
                      style={{ width: `${(b.quantity / maxDepthQty) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-[#697386]">{b.quantity}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#DF1B41]">Asks</div>
              {state.asks.slice(0, 8).map((a) => (
                <div key={`depth-a-${a.price}`} className="flex items-center gap-2 tabular-nums text-xs">
                  <span className="w-12 text-[#425466]">{a.price}</span>
                  <div className="h-2.5 flex-1 rounded-full bg-[#F6F9FC]">
                    <div
                      className="h-2.5 rounded-full bg-[#DF1B41]"
                      style={{ width: `${(a.quantity / maxDepthQty) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-[#697386]">{a.quantity}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="stripe-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#0A2540]">
            Recent Trade Volume
          </h2>
          {orderedTrades.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-[#697386]">
              No trade volume recorded yet
            </div>
          ) : (
            <div className="flex h-40 items-end gap-1.5 pt-4">
              {orderedTrades.slice(-25).map((t) => {
                const maxQ = Math.max(1, ...orderedTrades.slice(-25).map((x) => x.quantity));
                const h = Math.max(8, (t.quantity / maxQ) * 100);
                return (
                  <div
                    key={`vol-${t.id}-${t.sequence}`}
                    title={`Trade #${t.id}: ${t.quantity} @ ${t.price}`}
                    className="flex-1 rounded-t bg-[#635BFF]/75"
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
