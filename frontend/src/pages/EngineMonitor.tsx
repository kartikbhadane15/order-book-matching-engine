import type { EngineState } from '../hooks/useEngineSocket';

interface Props {
  state: EngineState;
}

export function EngineMonitor({ state }: Props) {
  const s = state.stats;

  const cards = [
    { label: 'Engine Status', value: state.status === 'connected' ? 'ONLINE' : 'OFFLINE' },
    { label: 'WebSocket Status', value: state.status.toUpperCase() },
    { label: 'Orders Processed', value: s ? s.ordersProcessed.toLocaleString() : 'N/A' },
    {
      label: 'Orders / Sec',
      value: state.ordersPerSecond !== null ? String(state.ordersPerSecond) : 'N/A',
    },
    { label: 'Executed Trades', value: s ? s.tradesExecuted.toLocaleString() : 'N/A' },
    { label: 'Command Queue Size', value: s ? String(s.queueSize) : 'N/A' },
    { label: 'Connected WS Clients', value: s ? String(s.connectedClients) : 'N/A' },
    { label: 'Avg Latency', value: 'N/A (not measured)' },
    { label: 'P50 / P95 / P99 Latency', value: 'N/A (not measured)' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-lg border border-slate-800 bg-slate-900 p-4">
            <div className="text-xs text-slate-400">{c.label}</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-100">
              {c.value}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900 p-4 text-xs text-slate-400">
        WebSocket endpoint: <span className="font-mono text-slate-200">{state.wsUrl}</span>
      </div>
    </div>
  );
}
