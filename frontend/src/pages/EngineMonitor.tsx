import type { EngineState } from '../hooks/useEngineSocket';

interface Props {
  state: EngineState;
}

export function EngineMonitor({ state }: Props) {
  const s = state.stats;

  const cards = [
    { label: 'Engine Status', value: state.status === 'connected' ? 'Online' : 'Offline' },
    { label: 'WebSocket', value: state.status === 'connected' ? 'Connected' : state.status },
    { label: 'Orders Processed', value: s ? s.ordersProcessed.toLocaleString() : '—' },
    {
      label: 'Orders / Sec',
      value: state.ordersPerSecond !== null ? String(state.ordersPerSecond) : '—',
    },
    { label: 'Executed Trades', value: s ? s.tradesExecuted.toLocaleString() : '—' },
    { label: 'Command Queue Size', value: s ? String(s.queueSize) : '—' },
    { label: 'Connected Clients', value: s ? String(s.connectedClients) : '—' },
    { label: 'Avg Latency', value: 'N/A (not measured)' },
    { label: 'P50 / P95 / P99 Latency', value: 'N/A (not measured)' },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map((c) => (
        <div key={c.label} className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">{c.label}</div>
          <div className="mt-1 tabular-nums text-xl font-semibold text-[#0A2540]">
            {c.value}
          </div>
        </div>
      ))}
    </div>
  );
}
