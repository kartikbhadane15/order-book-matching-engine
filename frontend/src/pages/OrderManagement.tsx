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
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              filter === f
                ? 'border-[#635BFF] bg-[#635BFF] text-white'
                : 'border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="stripe-card p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E3E8EE] text-[11px] font-medium uppercase tracking-wider text-[#697386]">
              <tr>
                <th className="py-2.5">Order ID</th>
                <th>Side</th>
                <th>Type</th>
                <th className="text-right">Price</th>
                <th className="text-right">Orig Qty</th>
                <th className="text-right">Filled</th>
                <th className="text-right">Remaining</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE]">
              {filtered.map((o) => {
                const filled = Math.max(0, o.originalQuantity - o.remainingQuantity);
                const canCancel = o.status === 'NEW' || o.status === 'PARTIALLY_FILLED';
                return (
                  <tr key={`${o.id}-${o.sequence}-${o.status}`} className="hover:bg-[#F6F9FC]">
                    <td className="py-2.5 font-mono text-[#425466]">#{o.id}</td>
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
                    <td className="text-[#425466]">{o.orderType}</td>
                    <td className="text-right tabular-nums font-medium text-[#0A2540]">
                      {o.price}
                    </td>
                    <td className="text-right tabular-nums text-[#425466]">
                      {o.originalQuantity}
                    </td>
                    <td className="text-right tabular-nums text-[#425466]">{filled}</td>
                    <td className="text-right tabular-nums text-[#425466]">
                      {o.remainingQuantity}
                    </td>
                    <td className="text-[#425466]">
                      {o.status}
                      {o.reason ? ` (${o.reason})` : ''}
                    </td>
                    <td className="text-right">
                      {canCancel ? (
                        <button
                          onClick={() => onCancelOrder(o.id)}
                          className="rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-xs font-medium text-[#425466] hover:border-rose-200 hover:bg-rose-50 hover:text-[#DF1B41]"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-[#CBD5E1]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-[#697386]">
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
