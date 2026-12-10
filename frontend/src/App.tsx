import { useState } from 'react';
import { useEngineSocket } from './hooks/useEngineSocket';
import { EngineMonitor } from './pages/EngineMonitor';
import { MarketAnalytics } from './pages/MarketAnalytics';
import { OrderManagement } from './pages/OrderManagement';
import { Portfolio } from './pages/Portfolio';
import { TradingTerminal } from './pages/TradingTerminal';

type PageKey = 'terminal' | 'orders_portfolio' | 'charts_monitor';

const NAV_ITEMS: Array<{ key: PageKey; label: string; subtitle: string }> = [
  { key: 'terminal', label: 'Order Book & Trade', subtitle: 'Live book, order entry & trades' },
  { key: 'orders_portfolio', label: 'Orders & Portfolio', subtitle: 'Simulated balances & blotter' },
  { key: 'charts_monitor', label: 'Analytics & System', subtitle: 'Charts & C++ engine health' },
];

export function App() {
  const [page, setPage] = useState<PageKey>('terminal');
  const { state, submitOrder, cancelOrder } = useEngineSocket();

  const currentNav = NAV_ITEMS.find((n) => n.key === page)!;

  const statusBadge =
    state.status === 'connected'
      ? 'bg-emerald-50 text-[#09825D] border-emerald-200'
      : state.status === 'connecting'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-rose-50 text-[#DF1B41] border-rose-200';

  const dotColor =
    state.status === 'connected'
      ? 'bg-[#09825D]'
      : state.status === 'connecting'
      ? 'bg-amber-500'
      : 'bg-[#DF1B41]';

  return (
    <div className="min-h-screen bg-[#F6F9FC] text-[#0A2540]">
      <div className="mx-auto flex min-h-screen max-w-[1400px] flex-col md:flex-row">
        {/* Stripe-style Left Sidebar */}
        <aside className="w-full shrink-0 border-b border-[#E3E8EE] bg-white px-4 py-5 md:w-64 md:border-b-0 md:border-r">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#635BFF] text-xs font-bold text-white shadow-sm">
              OB
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#0A2540]">
                OBME Exchange
              </div>
              <div className="text-[11px] text-[#697386]">Local C++20 Engine</div>
            </div>
          </div>

          <nav className="mt-6 flex gap-1 overflow-x-auto md:flex-col">
            {NAV_ITEMS.map((item) => {
              const active = page === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setPage(item.key)}
                  className={`flex shrink-0 flex-col rounded-lg px-3 py-2 text-left transition ${
                    active
                      ? 'bg-[#F6F9FC] text-[#635BFF] font-semibold'
                      : 'text-[#425466] hover:bg-[#F6F9FC] hover:text-[#0A2540]'
                  }`}
                >
                  <span className="text-xs">{item.label}</span>
                  <span className="hidden text-[11px] font-normal text-[#697386] md:block">
                    {item.subtitle}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 hidden border-t border-[#E3E8EE] pt-4 md:block">
            <div className="px-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
              Connection
            </div>
            <div className="mt-2 flex items-center gap-2 px-2 text-xs text-[#425466]">
              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
              <span className="capitalize">{state.status}</span>
            </div>
            <div className="mt-1 px-2 font-mono text-[11px] text-[#697386]">
              {state.wsUrl}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E8EE] bg-white/80 px-6 py-4 backdrop-blur">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#0A2540]">
                {currentNav.label}
              </h1>
              <p className="text-xs text-[#697386]">{currentNav.subtitle}</p>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${statusBadge}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
              {state.status === 'connected'
                ? 'Live Engine Connected'
                : state.status === 'connecting'
                ? 'Connecting...'
                : 'Engine Offline'}
            </span>
          </header>

          <main className="space-y-5 p-6">
            {state.status !== 'connected' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <strong>Engine Offline:</strong> Waiting for C++ backend at{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                  {state.wsUrl}
                </code>
                . Start it with{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                  ./build/engine/obme_cli --serve --sim
                </code>
                .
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
                  <h2 className="mb-3 text-sm font-semibold text-[#0A2540]">
                    Recent Orders (up to 50)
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
      </div>
    </div>
  );
}

export default App;
