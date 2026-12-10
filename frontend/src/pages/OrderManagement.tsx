import { useState } from 'react';
import type { EngineState } from '../hooks/useEngineSocket';
import type { OrderStatus } from '../types/engine';

interface Props {
  state: EngineState;
  onCancelOrder: (orderId: number) => boolean;
}

const FILTERS: Array<'ALL' | OrderStatus> = [
  'ALL',
  'NEW',
  'PARTIALLY_FILLED',
  'FILLED',
  'CANCELLED',
  'REJECTED',
];

export function OrderManagement({ state, onCancelOrder }: Props) {
  const [filter, setFilter] = useState<'ALL' | OrderStatus>('ALL');

  const filtered =
    filter === 'ALL'
      ? state.orders
      : state.orders.filter((o) => o.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              filter === f
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2">Order ID</th>
                <th>Side</th>
                <th>Type</th>
                <th className="text-right">Price</th>
                <th className="text-right">Orig Qty</th>
                <th className="text-right">Filled Qty</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((o) => {
                const filled = Math.max(0, o.originalQuantity - o.remainingQuantity);
                const canCancel = o.status === 'NEW' || o.status === 'PARTIALLY_FILLED';
                return (
                  <tr key={`${o.id}-${o.sequence}-${o.status}`}>
                    <td className="py-2 text-slate-300">#{o.id}</td>
                    <td className={o.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                      {o.side}
                    </td>
                    <td>{o.orderType}</td>
                    <td className="text-right">{o.price}</td>
                    <td className="text-right">{o.originalQuantity}</td>
                    <td className="text-right">{filled}</td>
                    <td className="text-right">{o.remainingQuantity}</td>
                    <td className="text-slate-200">
                      {o.status}
                      {o.reason ? ` (${o.reason})` : ''}
                    </td>
                    <td className="text-right">
                      {canCancel ? (
                        <button
                          onClick={() => onCancelOrder(o.id)}
                          className="rounded bg-slate-800 px-2 py-1 text-rose-400 hover:bg-slate-700"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-500">
                    No orders matching filter {filter}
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
