import { useMemo, useRef, useState } from 'react';
import type { OrderSide, OrderType } from '../types/engine';
import { LocalOrderBook, type SimulationSnapshot } from '../utils/localOrderBook';

interface TutorialStep {
  id: number;
  title: string;
  badge: string;
  concept: string;
  goal: string;
  actionLabel: string;
  setup: (book: LocalOrderBook) => SimulationSnapshot;
  runAction: (book: LocalOrderBook) => SimulationSnapshot;
  takeaway: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    title: 'Meet the Order Book',
    badge: 'Basics',
    concept:
      'An order book is a live list of buyers (Bids, green) and sellers (Asks, red) waiting to trade. Buyers want the lowest price; sellers want the highest price.',
    goal: 'See how resting Bids and Asks create the Best Bid, Best Ask, and the Spread.',
    actionLabel: 'Seed Sample Orders',
    setup: (book) => book.reset(false),
    runAction: (book) => book.reset(true),
    takeaway:
      'Best Bid (10,000) is the highest buyer price. Best Ask (10,100) is the lowest seller price. The gap between them (100) is the Spread.',
  },
  {
    id: 2,
    title: 'Passive Limit Order (Resting)',
    badge: 'Limit Order',
    concept:
      'A Limit Order sets the maximum price you will pay (Buy) or minimum price you will accept (Sell). If it does not reach the other side, it waits ("rests") on the book.',
    goal: 'Submit a BUY Limit order for 12 units @ 10,050 (below the Best Ask of 10,100).',
    actionLabel: 'Place Buy Limit 12 @ 10,050',
    setup: (book) => book.reset(true),
    runAction: (book) => book.submitOrder('BUY', 'LIMIT', 10050, 12),
    takeaway:
      'Because 10,050 < 10,100 (Best Ask), no trade happens yet. Your order becomes the new Best Bid (10,050), tightening the spread from 100 down to 50!',
  },
  {
    id: 3,
    title: 'Price-Time Priority (FIFO)',
    badge: 'Priority',
    concept:
      'When two orders are at the exact same price, the matching engine uses First-In, First-Out (FIFO): whoever arrived earlier gets filled first.',
    goal: 'Add a second BUY order @ 10,000 (behind the existing 10 units), then sell 12 units @ 10,000.',
    actionLabel: 'Queue 2nd Bid & Sell 12 @ 10,000',
    setup: (book) => book.reset(true),
    runAction: (book) => {
      book.submitOrder('BUY', 'LIMIT', 10000, 8);
      return book.submitOrder('SELL', 'LIMIT', 10000, 12);
    },
    takeaway:
      'The Sell 12 filled the first 10-unit Bid completely, then filled 2 units from the newer 8-unit Bid—leaving 6 units resting at 10,000.',
  },
  {
    id: 4,
    title: 'Crossing the Spread & Partial Fill',
    badge: 'Matching',
    concept:
      'If your Buy Limit price is at or above the Best Ask, it "crosses the spread" and matches immediately! Any leftover quantity rests on the book.',
    goal: 'Submit a BUY Limit for 15 units @ 10,100 when only 10 units are available @ 10,100.',
    actionLabel: 'Place Buy Limit 15 @ 10,100',
    setup: (book) => book.reset(true),
    runAction: (book) => book.submitOrder('BUY', 'LIMIT', 10100, 15),
    takeaway:
      '10 units matched immediately @ 10,100 (creating Trade #1). The remaining 5 units could not match 10,200, so they rested as the new Best Bid @ 10,100!',
  },
  {
    id: 5,
    title: 'Market Order (Sweeping Levels)',
    badge: 'Market Order',
    concept:
      'A Market Order has no price limit—it executes immediately against the best available resting orders, walking through multiple price levels if needed.',
    goal: 'Submit a SELL Market order for 18 units to sweep the Bid book.',
    actionLabel: 'Place Sell Market (Qty 18)',
    setup: (book) => book.reset(true),
    runAction: (book) => book.submitOrder('SELL', 'MARKET', 0, 18),
    takeaway:
      'It took all 10 units @ 10,000 first, then walked down to take 8 units @ 9,900—producing 2 trades at different prices!',
  },
  {
    id: 6,
    title: 'Cancelling a Resting Order',
    badge: 'Cancel',
    concept:
      'Resting orders stay on the book until they are filled or cancelled. The C++ engine removes cancelled orders in O(1) time.',
    goal: 'Cancel one of the resting orders in the Open Orders table below.',
    actionLabel: 'Cancel Best Bid Order (#2)',
    setup: (book) => book.reset(true),
    runAction: (book) => book.cancelOrder(2),
    takeaway:
      'Order #2 (10 @ 10,000) was removed immediately. The Best Bid dropped back to 9,900, and the spread widened to 200.',
  },
];

interface Props {
  onGoToLiveTerminal: () => void;
}

export function InteractiveTutorial({ onGoToLiveTerminal }: Props) {
  const bookRef = useRef<LocalOrderBook>(new LocalOrderBook());
  const [stepIndex, setStepIndex] = useState(0);
  const [stepCompleted, setStepCompleted] = useState(false);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() =>
    TUTORIAL_STEPS[0].setup(bookRef.current)
  );

  // Custom sandbox order form inside tutorial
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('LIMIT');
  const [price, setPrice] = useState('10050');
  const [quantity, setQuantity] = useState('10');

  const currentStep = TUTORIAL_STEPS[stepIndex];

  const selectStep = (idx: number) => {
    setStepIndex(idx);
    setStepCompleted(false);
    setSnapshot(TUTORIAL_STEPS[idx].setup(bookRef.current));
  };

  const handleRunStep = () => {
    const next = currentStep.runAction(bookRef.current);
    setSnapshot(next);
    setStepCompleted(true);
  };

  const handleResetStep = () => {
    setStepCompleted(false);
    setSnapshot(currentStep.setup(bookRef.current));
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = parseInt(quantity, 10);
    const priceNum = orderType === 'MARKET' ? 0 : parseInt(price, 10);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return;
    if (orderType === 'LIMIT' && (!Number.isFinite(priceNum) || priceNum <= 0)) return;
    setSnapshot(bookRef.current.submitOrder(side, orderType, priceNum, qtyNum));
  };

  const bestBid = snapshot.bids.length > 0 ? snapshot.bids[0].price : null;
  const bestAsk = snapshot.asks.length > 0 ? snapshot.asks[0].price : null;
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const midPrice = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;

  const maxLevelQty = useMemo(
    () =>
      Math.max(
        1,
        ...snapshot.bids.map((b) => b.quantity),
        ...snapshot.asks.map((a) => a.quantity)
      ),
    [snapshot.bids, snapshot.asks]
  );

  const activeOrders = snapshot.orders.filter(
    (o) => o.status === 'NEW' || o.status === 'PARTIALLY_FILLED'
  );

  return (
    <div className="space-y-5">
      {/* Lesson Stepper Header */}
      <div className="stripe-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#635BFF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#635BFF]">
                Lesson {stepIndex + 1} of {TUTORIAL_STEPS.length}
              </span>
              <span className="rounded-full bg-[#F6F9FC] px-2.5 py-0.5 text-[11px] font-medium text-[#425466]">
                {currentStep.badge}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-semibold text-[#0A2540]">{currentStep.title}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetStep}
              className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-medium text-[#425466] hover:bg-[#F6F9FC]"
            >
              Reset Lesson
            </button>
            <button
              type="button"
              onClick={onGoToLiveTerminal}
              className="rounded-lg border border-[#635BFF]/30 bg-[#635BFF]/5 px-3 py-1.5 text-xs font-semibold text-[#635BFF] hover:bg-[#635BFF]/10"
            >
              Open Full Terminal
            </button>
          </div>
        </div>

        {/* Step Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => selectStep(idx)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                idx === stepIndex
                  ? 'border-[#635BFF] bg-[#635BFF] text-white'
                  : 'border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]'
              }`}
            >
              {s.id}. {s.title}
            </button>
          ))}
        </div>

        {/* Concept & Action Box */}
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-[#E3E8EE] bg-[#F6F9FC] p-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-2">
            <p className="text-xs leading-relaxed text-[#0A2540]">
              <strong className="font-semibold">How it works:</strong> {currentStep.concept}
            </p>
            <p className="text-xs leading-relaxed text-[#425466]">
              <strong className="font-semibold text-[#0A2540]">Your goal:</strong> {currentStep.goal}
            </p>
            {stepCompleted && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-[#09825D]">
                <strong>Key takeaway:</strong> {currentStep.takeaway}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-center gap-2">
            <button
              type="button"
              onClick={handleRunStep}
              className="w-full rounded-lg bg-[#635BFF] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#5851DF]"
            >
              {stepCompleted ? `Replay: ${currentStep.actionLabel}` : currentStep.actionLabel}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => selectStep(stepIndex - 1)}
                className="flex-1 rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-xs font-medium text-[#425466] hover:bg-[#F6F9FC] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={stepIndex === TUTORIAL_STEPS.length - 1}
                onClick={() => selectStep(stepIndex + 1)}
                className="flex-1 rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-xs font-medium text-[#0A2540] hover:bg-[#F6F9FC] disabled:opacity-40"
              >
                Next Lesson
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Narration Banner */}
      <div className="rounded-xl border border-[#635BFF]/25 bg-[#635BFF]/5 px-4 py-3 text-xs text-[#0A2540]">
        <span className="mr-2 rounded bg-[#635BFF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          Engine Narration
        </span>
        {snapshot.lastSummary}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Best Bid (Top Buyer)</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#09825D]">
            {bestBid !== null ? bestBid.toLocaleString() : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Best Ask (Top Seller)</div>
          <div className="mt-1 tabular-nums text-2xl font-semibold text-[#DF1B41]">
            {bestAsk !== null ? bestAsk.toLocaleString() : '—'}
          </div>
        </div>
        <div className="stripe-card p-4">
          <div className="text-xs font-medium text-[#697386]">Spread (Gap)</div>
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

      {/* Interactive Book + Custom Try-It Form + Trades */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Order Book */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#0A2540]">Simulated Order Book</h3>
            <span className="text-[11px] text-[#697386]">Click row to fill price</span>
          </div>

          <div className="mt-3 grid grid-cols-3 border-b border-[#E3E8EE] pb-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
            <span>Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Orders</span>
          </div>

          <div className="mt-2 space-y-1">
            <div className="text-[11px] font-medium text-[#DF1B41]">Sellers (Asks)</div>
            {[...snapshot.asks].slice(0, 6).reverse().map((level) => (
              <button
                key={`tut-ask-${level.price}`}
                type="button"
                onClick={() => {
                  setSide('BUY');
                  setOrderType('LIMIT');
                  setPrice(String(level.price));
                }}
                className="relative grid w-full grid-cols-3 items-center rounded px-2 py-1 text-left tabular-nums text-xs hover:bg-[#F6F9FC]"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-rose-500/10"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative font-medium text-[#DF1B41]">{level.price}</span>
                <span className="relative text-right text-[#0A2540]">{level.quantity}</span>
                <span className="relative text-right text-[#697386]">{level.orderCount}</span>
              </button>
            ))}
            {snapshot.asks.length === 0 && (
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
            {snapshot.bids.slice(0, 6).map((level) => (
              <button
                key={`tut-bid-${level.price}`}
                type="button"
                onClick={() => {
                  setSide('SELL');
                  setOrderType('LIMIT');
                  setPrice(String(level.price));
                }}
                className="relative grid w-full grid-cols-3 items-center rounded px-2 py-1 text-left tabular-nums text-xs hover:bg-[#F6F9FC]"
              >
                <div
                  className="absolute inset-y-0 right-0 rounded bg-emerald-500/10"
                  style={{ width: `${(level.quantity / maxLevelQty) * 100}%` }}
                />
                <span className="relative font-medium text-[#09825D]">{level.price}</span>
                <span className="relative text-right text-[#0A2540]">{level.quantity}</span>
                <span className="relative text-right text-[#697386]">{level.orderCount}</span>
              </button>
            ))}
            {snapshot.bids.length === 0 && (
              <div className="py-3 text-center text-xs text-[#697386]">No resting bids</div>
            )}
          </div>
        </div>

        {/* Try Your Own Order */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#0A2540]">Try It Yourself</h3>
            <span className="text-[11px] text-[#697386]">Safe sandbox</span>
          </div>

          <form onSubmit={handleCustomSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F6F9FC] p-1">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`rounded-md py-1.5 text-xs font-semibold transition ${
                  side === 'BUY' ? 'bg-white text-[#09825D] shadow-sm' : 'text-[#697386]'
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`rounded-md py-1.5 text-xs font-semibold transition ${
                  side === 'SELL' ? 'bg-white text-[#DF1B41] shadow-sm' : 'text-[#697386]'
                }`}
              >
                Sell
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrderType('LIMIT')}
                className={`rounded-lg border py-1.5 text-xs font-medium ${
                  orderType === 'LIMIT'
                    ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                    : 'border-[#E3E8EE] bg-white text-[#425466]'
                }`}
              >
                Limit
              </button>
              <button
                type="button"
                onClick={() => setOrderType('MARKET')}
                className={`rounded-lg border py-1.5 text-xs font-medium ${
                  orderType === 'MARKET'
                    ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                    : 'border-[#E3E8EE] bg-white text-[#425466]'
                }`}
              >
                Market
              </button>
            </div>

            {orderType === 'LIMIT' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#425466]">Price</label>
                <input
                  type="number"
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#E3E8EE] px-3 py-1.5 tabular-nums text-sm focus:border-[#635BFF] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#425466]">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-1.5 tabular-nums text-sm focus:border-[#635BFF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#0A2540] py-2 text-xs font-semibold text-white hover:bg-[#163859]"
            >
              Simulate {side} {orderType}
            </button>
          </form>
        </div>

        {/* Executed Trades */}
        <div className="stripe-card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[#0A2540]">Executed Trades</h3>
            <span className="text-[11px] text-[#697386]">{snapshot.trades.length} total</span>
          </div>

          <div className="mt-3 grid grid-cols-4 border-b border-[#E3E8EE] pb-2 text-[11px] font-medium uppercase tracking-wider text-[#697386]">
            <span>ID</span>
            <span className="text-right">Price</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Match</span>
          </div>

          <div className="mt-2 space-y-1.5">
            {snapshot.trades.slice(0, 10).map((t) => (
              <div
                key={`tut-trade-${t.id}-${t.sequence}`}
                className="grid grid-cols-4 items-center tabular-nums text-xs"
              >
                <span className="text-[#697386]">#{t.id}</span>
                <span className="text-right font-medium text-[#0A2540]">{t.price}</span>
                <span className="text-right text-[#425466]">{t.quantity}</span>
                <span className="text-right text-[11px] text-[#697386]">
                  B#{t.buyOrderId}/S#{t.sellOrderId}
                </span>
              </div>
            ))}
            {snapshot.trades.length === 0 && (
              <div className="py-10 text-center text-xs text-[#697386]">
                No trades yet in this lesson.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Resting Open Orders */}
      <div className="stripe-card p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#0A2540]">
            Resting Open Orders ({activeOrders.length})
          </h3>
          <span className="text-[11px] text-[#697386]">Click Cancel to remove from book</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E3E8EE] text-[11px] font-medium uppercase tracking-wider text-[#697386]">
              <tr>
                <th className="py-2">Order</th>
                <th>Side</th>
                <th className="text-right">Price</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE]">
              {activeOrders.map((o) => (
                <tr key={`tut-ord-${o.id}`} className="hover:bg-[#F6F9FC]">
                  <td className="py-2 font-mono text-[#425466]">#{o.id}</td>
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
                  <td className="text-right tabular-nums font-medium text-[#0A2540]">{o.price}</td>
                  <td className="text-right tabular-nums text-[#425466]">
                    {o.remainingQuantity} / {o.originalQuantity}
                  </td>
                  <td className="text-[#425466]">{o.status}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => setSnapshot(bookRef.current.cancelOrder(o.id))}
                      className="rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-xs font-medium text-[#425466] hover:border-rose-200 hover:bg-rose-50 hover:text-[#DF1B41]"
                    >
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
              {activeOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-xs text-[#697386]">
                    No resting orders right now.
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
