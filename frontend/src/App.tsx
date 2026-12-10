import { useState } from 'react';
import { useEngineSocket } from './hooks/useEngineSocket';
import { EngineMonitor } from './pages/EngineMonitor';
import { MarketAnalytics } from './pages/MarketAnalytics';
import { OrderManagement } from './pages/OrderManagement';
import { Portfolio } from './pages/Portfolio';
import { TradingTerminal } from './pages/TradingTerminal';

type PageKey = 'terminal' | 'orders_portfolio' | 'charts_monitor';

const TABS: Array<{ key: PageKey; label: string }> = [
  { key: 'terminal', label: 'Order Book & Trade' },
  { key: 'orders_portfolio', label: 'Orders & Portfolio (Sim)' },
  { key: 'charts_monitor', label: 'Charts & Engine Status' },
];

export function App() {
  const [page, setPage] = useState<PageKey>('terminal');
  const { state, submitOrder, cancelOrder } = useEngineSocket();

  const statusColor =
    state.status === 'connected'
      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-700'
      : state.status === 'connecting'
      ? 'bg-amber-500/20 text-amber-400 border-amber-700'
      : 'bg-rose-500/20 text-rose-400 border-rose-700';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold tracking-wider text-sky-400">
              OBME
            </span>
            <span className="text-sm font-medium text-slate-200">
              Order Book Matching Engine
            </span>
          </div>

          <nav className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setPage(t.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  page === t.key
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <span className={`rounded-full border px-2.5 py-0.5 font-mono text-xs ${statusColor}`}>
            {state.status.toUpperCase()}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 p-4">
        {state.status !== 'connected' && (
          <div className="rounded-lg border border-amber-700/60 bg-amber-950/40 px-4 py-3 text-xs text-amber-200">
            <strong>Engine Offline:</strong> Waiting for C++ backend at{' '}
            <code className="font-mono text-amber-100">{state.wsUrl}</code>. Start it with{' '}
            <code className="font-mono text-amber-100">./build/engine/obme_cli --serve --sim</code>.
          </div>
        )}

        {page === 'terminal' && (
          <TradingTerminal
            state={state}
            onSubmitOrder={submitOrder}
            onCancelOrder={cancelOrder}
          />
        )}

        {page === 'orders_portfolio' && (
          <div className="space-y-6">
            <Portfolio state={state} />
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                Order History
              </h2>
              <OrderManagement state={state} onCancelOrder={cancelOrder} />
            </div>
          </div>
        )}

        {page === 'charts_monitor' && (
          <div className="space-y-6">
            <EngineMonitor state={state} />
            <MarketAnalytics state={state} />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
