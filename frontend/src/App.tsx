import { useEffect, useRef, useState } from 'react';
import { InteractiveTutorial } from './components/InteractiveTutorial';
import { useEngineSocket, type EngineState } from './hooks/useEngineSocket';
import { EngineMonitor } from './pages/EngineMonitor';
import { MarketAnalytics } from './pages/MarketAnalytics';
import { OrderManagement } from './pages/OrderManagement';
import { Portfolio } from './pages/Portfolio';
import { TradingTerminal } from './pages/TradingTerminal';
import type { OrderSide, OrderType, SpreadPoint } from './types/engine';
import { LocalOrderBook, type SimulationSnapshot } from './utils/localOrderBook';

type PageKey = 'terminal' | 'tutorial' | 'orders_portfolio' | 'charts_monitor';

const NAV_ITEMS: Array<{
  key: PageKey;
  label: string;
  subtitle: string;
  badge?: string;
}> = [
  { key: 'terminal', label: 'Order Book & Trade', subtitle: 'Live book, order entry & trades' },
  {
    key: 'tutorial',
    label: 'Interactive Tutorial',
    subtitle: 'Step-by-step matching lessons',
    badge: 'Learn',
  },
  { key: 'orders_portfolio', label: 'Orders & Portfolio', subtitle: 'Simulated balances & blotter' },
  { key: 'charts_monitor', label: 'Analytics & System', subtitle: 'Charts & C++ engine health' },
];

const isRemoteWithoutWs =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1' &&
  !import.meta.env.VITE_WS_URL;

export function App() {
  const [page, setPage] = useState<PageKey>('terminal');
  const [useSandbox, setUseSandbox] = useState<boolean>(isRemoteWithoutWs);
  const [autoSim, setAutoSim] = useState<boolean>(false);

  const { state: liveState, submitOrder: submitLiveOrder, cancelOrder: cancelLiveOrder } =
    useEngineSocket(undefined, !useSandbox);

  const sandboxBookRef = useRef<LocalOrderBook>(new LocalOrderBook());
  const [sandboxSnap, setSandboxSnap] = useState<SimulationSnapshot>(() =>
    sandboxBookRef.current.reset(true)
  );
  const [sandboxSpreadHistory, setSandboxSpreadHistory] = useState<SpreadPoint[]>([]);

  const updateSandboxState = (snap: SimulationSnapshot) => {
    setSandboxSnap(snap);
    const bestBid = snap.bids.length > 0 ? snap.bids[0].price : null;
    const bestAsk = snap.asks.length > 0 ? snap.asks[0].price : null;
    const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
    const midPrice = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;
    setSandboxSpreadHistory((prev) =>
      [...prev, { sequence: prev.length + 1, spread, midPrice }].slice(-50)
    );
  };

  useEffect(() => {
    if (!useSandbox || !autoSim) return;
    const timer = window.setInterval(() => {
      const book = sandboxBookRef.current;
      const cur = book.getSnapshot();
      const mid =
        cur.bids.length > 0 && cur.asks.length > 0
          ? Math.round((cur.bids[0].price + cur.asks[0].price) / 2)
          : 10050;
      const side: OrderSide = Math.random() < 0.5 ? 'BUY' : 'SELL';
      const isMarket = Math.random() < 0.25;
      const qty = Math.floor(Math.random() * 8) + 2;
      if (isMarket) {
        updateSandboxState(book.submitOrder(side, 'MARKET', 0, qty));
      } else {
        const offset = (Math.floor(Math.random() * 5) - 2) * 50;
        const price = Math.max(9500, mid + offset);
        updateSandboxState(book.submitOrder(side, 'LIMIT', price, qty));
      }
    }, 900);
    return () => clearInterval(timer);
  }, [useSandbox, autoSim]);

  const sandboxState: EngineState = {
    status: 'connected',
    wsUrl: 'in-browser://sandbox',
    bids: sandboxSnap.bids,
    asks: sandboxSnap.asks,
    trades: sandboxSnap.trades,
    orders: sandboxSnap.orders,
    stats: {
      ordersProcessed: sandboxSnap.orders.length,
      tradesExecuted: sandboxSnap.trades.length,
      activeOrders: sandboxSnap.orders.filter(
        (o) => o.status === 'NEW' || o.status === 'PARTIALLY_FILLED'
      ).length,
      queueSize: 0,
      connectedClients: 1,
    },
    ordersPerSecond: 0,
    spreadHistory: sandboxSpreadHistory,
    lastError: null,
  };

  const activeState = useSandbox ? sandboxState : liveState;

  const handleSubmitOrder = (
    side: OrderSide,
    orderType: OrderType,
    price: number,
    quantity: number
  ): boolean => {
    if (useSandbox) {
      updateSandboxState(sandboxBookRef.current.submitOrder(side, orderType, price, quantity));
      return true;
    }
    return submitLiveOrder(side, orderType, price, quantity);
  };

  const handleCancelOrder = (orderId: number): boolean => {
    if (useSandbox) {
      updateSandboxState(sandboxBookRef.current.cancelOrder(orderId));
      return true;
    }
    return cancelLiveOrder(orderId);
  };

  const currentNav = NAV_ITEMS.find((n) => n.key === page)!;

  const statusBadge = useSandbox
    ? 'bg-[#635BFF]/10 text-[#635BFF] border-[#635BFF]/25'
    : liveState.status === 'connected'
    ? 'bg-emerald-50 text-[#09825D] border-emerald-200'
    : liveState.status === 'connecting'
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-rose-50 text-[#DF1B41] border-rose-200';

  const dotColor = useSandbox
    ? 'bg-[#635BFF]'
    : liveState.status === 'connected'
    ? 'bg-[#09825D]'
    : liveState.status === 'connecting'
    ? 'bg-amber-500'
    : 'bg-[#DF1B41]';

  return (
    <div className="min-h-screen w-full bg-[#F6F9FC] text-[#0A2540]">
      <div className="flex min-h-screen w-full flex-col md:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full shrink-0 border-b border-[#E3E8EE] bg-white px-3.5 py-4 md:w-60 md:border-b-0 md:border-r">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#635BFF] text-xs font-bold text-white shadow-sm">
              OB
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#0A2540]">
                OBME Exchange
              </div>
              <div className="text-[11px] text-[#697386]">Free Local C++20 Engine</div>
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
                  <span className="flex items-center justify-between gap-2 text-xs">
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="rounded-full bg-[#635BFF]/10 px-2 py-0.5 text-[10px] font-semibold text-[#635BFF]">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="hidden text-[11px] font-normal text-[#697386] md:block">
                    {item.subtitle}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Engine Mode Switcher */}
          <div className="mt-6 hidden border-t border-[#E3E8EE] pt-4 md:block">
            <div className="px-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
              Simulation Mode
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#F6F9FC] p-1">
              <button
                type="button"
                onClick={() => setUseSandbox(false)}
                className={`rounded-md py-1.5 text-[11px] font-medium transition ${
                  !useSandbox ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#697386]'
                }`}
              >
                Live C++
              </button>
              <button
                type="button"
                onClick={() => setUseSandbox(true)}
                className={`rounded-md py-1.5 text-[11px] font-medium transition ${
                  useSandbox ? 'bg-white text-[#635BFF] shadow-xs' : 'text-[#697386]'
                }`}
              >
                Sandbox
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2 px-2 text-xs text-[#425466]">
              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
              <span className="capitalize">
                {useSandbox ? 'Local Sandbox' : liveState.status}
              </span>
            </div>
            <div className="mt-1 px-2 font-mono text-[11px] text-[#697386]">
              {useSandbox ? 'in-browser FIFO' : liveState.wsUrl}
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E8EE] bg-white/80 px-5 py-3.5 backdrop-blur">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#0A2540]">
                {currentNav.label}
              </h1>
              <p className="text-xs text-[#697386]">{currentNav.subtitle}</p>
            </div>

            <div className="flex items-center gap-2">
              {useSandbox && (
                <button
                  type="button"
                  onClick={() => setAutoSim((v) => !v)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    autoSim
                      ? 'border-emerald-200 bg-emerald-50 text-[#09825D]'
                      : 'border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]'
                  }`}
                >
                  {autoSim ? 'Pause Auto-Sim' : 'Auto-Simulate Market'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setUseSandbox((v) => !v)}
                className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-medium text-[#425466] hover:bg-[#F6F9FC]"
              >
                {useSandbox ? 'Switch to Live C++ Engine' : 'Switch to Quiet Sandbox'}
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${statusBadge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                {useSandbox
                  ? 'Sandbox Simulator'
                  : liveState.status === 'connected'
                  ? 'Live Engine Connected'
                  : liveState.status === 'connecting'
                  ? 'Connecting...'
                  : 'Engine Offline'}
              </span>
            </div>
          </header>

          <main className="space-y-4 p-4 md:p-5">
            {!useSandbox && liveState.status !== 'connected' && page !== 'tutorial' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <div>
                  <strong>C++ Engine Offline:</strong> Waiting for{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                    {liveState.wsUrl}
                  </code>
                  . Start it with{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                    ./build/engine/obme_cli --serve --sim
                  </code>{' '}
                  or simulate immediately in Sandbox mode.
                </div>
                <button
                  type="button"
                  onClick={() => setUseSandbox(true)}
                  className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  Use Sandbox Simulator
                </button>
              </div>
            )}

            {page === 'terminal' && (
              <TradingTerminal
                state={activeState}
                isSandbox={useSandbox}
                sandboxSummary={sandboxSnap.lastSummary}
                onSeedSandbox={() => updateSandboxState(sandboxBookRef.current.reset(true))}
                onResetSandbox={() => updateSandboxState(sandboxBookRef.current.reset(false))}
                onOpenTutorial={() => setPage('tutorial')}
                onSubmitOrder={handleSubmitOrder}
                onCancelOrder={handleCancelOrder}
              />
            )}

            {page === 'tutorial' && (
              <InteractiveTutorial onGoToLiveTerminal={() => setPage('terminal')} />
            )}

            {page === 'orders_portfolio' && (
              <div className="space-y-6">
                <Portfolio state={activeState} />
                <div>
                  <h2 className="mb-3 text-sm font-semibold text-[#0A2540]">
                    Recent Orders (up to 50)
                  </h2>
                  <OrderManagement state={activeState} onCancelOrder={handleCancelOrder} />
                </div>
              </div>
            )}

            {page === 'charts_monitor' && (
              <div className="space-y-6">
                <EngineMonitor state={activeState} />
                <MarketAnalytics state={activeState} />
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default App;
