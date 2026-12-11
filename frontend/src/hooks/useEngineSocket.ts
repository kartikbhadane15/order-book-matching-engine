import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConnectionStatus,
  EngineStats,
  Order,
  OrderSide,
  OrderType,
  PriceLevel,
  SpreadPoint,
  Trade,
} from '../types/engine';

const DEFAULT_WS_URL = import.meta.env.VITE_WS_URL || 'ws://127.0.0.1:9002';
const MAX_HISTORY = 50;

export interface EngineState {
  status: ConnectionStatus;
  wsUrl: string;
  bids: PriceLevel[];
  asks: PriceLevel[];
  trades: Trade[];
  orders: Order[];
  stats: EngineStats | null;
  ordersPerSecond: number | null;
  spreadHistory: SpreadPoint[];
  lastError: string | null;
}

export function useEngineSocket(wsUrl: string = DEFAULT_WS_URL, enabled: boolean = true) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const lastRateSampleRef = useRef<{ time: number; count: number } | null>(null);

  const [state, setState] = useState<EngineState>({
    status: 'disconnected',
    wsUrl,
    bids: [],
    asks: [],
    trades: [],
    orders: [],
    stats: null,
    ordersPerSecond: null,
    spreadHistory: [],
    lastError: null,
  });

  const recordDepth = useCallback(
    (bids: PriceLevel[], asks: PriceLevel[], sequence: number) => {
      const bestBid = bids.length > 0 ? bids[0].price : null;
      const bestAsk = asks.length > 0 ? asks[0].price : null;
      const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
      const midPrice =
        bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;
      return { bestBid, bestAsk, spread, midPrice, sequence };
    },
    []
  );

  const upsertOrder = (list: Order[], order: Order): Order[] => {
    const idx = list.findIndex((o) => o.id === order.id && order.id !== 0);
    if (idx >= 0) {
      const next = [...list];
      next[idx] = order;
      return next;
    }
    return [order, ...list].slice(0, MAX_HISTORY);
  };

  useEffect(() => {
    if (!enabled) {
      setState((prev) => ({ ...prev, status: 'disconnected', wsUrl }));
      return;
    }
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setState((prev) => ({ ...prev, status: 'connecting', wsUrl }));

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setState((prev) => ({ ...prev, status: 'connected', lastError: null }));
        ws.send(JSON.stringify({ type: 'SNAPSHOT' }));
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data as string);

          if (msg.type === 'SNAPSHOT') {
            const bids: PriceLevel[] = msg.bids ?? [];
            const asks: PriceLevel[] = msg.asks ?? [];
            const pt = recordDepth(bids, asks, msg.sequence ?? 0);
            setState((prev) => ({
              ...prev,
              bids,
              asks,
              spreadHistory: [...prev.spreadHistory, { sequence: pt.sequence, spread: pt.spread, midPrice: pt.midPrice }].slice(-MAX_HISTORY),
            }));
          } else if (msg.type === 'ORDER_UPDATE') {
            const bids: PriceLevel[] = msg.bids ?? [];
            const asks: PriceLevel[] = msg.asks ?? [];
            const pt = recordDepth(bids, asks, msg.sequence ?? 0);
            setState((prev) => ({
              ...prev,
              bids,
              asks,
              orders: msg.order ? upsertOrder(prev.orders, msg.order as Order) : prev.orders,
              spreadHistory: [...prev.spreadHistory, { sequence: pt.sequence, spread: pt.spread, midPrice: pt.midPrice }].slice(-MAX_HISTORY),
            }));
          } else if (msg.type === 'ORDER_REJECTED' || msg.type === 'ORDER_REJECT') {
            const rejected: Order | null = msg.order
              ? { ...(msg.order as Order), status: 'REJECTED', reason: msg.reason }
              : null;
            setState((prev) => ({
              ...prev,
              lastError: msg.reason || 'Order rejected',
              orders: rejected ? upsertOrder(prev.orders, rejected) : prev.orders,
            }));
          } else if (msg.type === 'ORDER_ACK') {
            const acked = msg.order as Order | undefined;
            setState((prev) => ({
              ...prev,
              lastError: null,
              orders: acked ? upsertOrder(prev.orders, acked) : prev.orders,
            }));
          } else if (msg.type === 'ORDER_CANCELLED') {
            const bids: PriceLevel[] = msg.bids ?? [];
            const asks: PriceLevel[] = msg.asks ?? [];
            setState((prev) => ({
              ...prev,
              bids,
              asks,
              orders: prev.orders.map((o) =>
                o.id === msg.orderId ? { ...o, status: 'CANCELLED', remainingQuantity: 0 } : o
              ),
            }));
          } else if (msg.type === 'TRADE') {
            const bids: PriceLevel[] = msg.bids ?? [];
            const asks: PriceLevel[] = msg.asks ?? [];
            const pt = recordDepth(bids, asks, msg.sequence ?? 0);
            const trade: Trade | null = msg.trade
              ? { ...(msg.trade as Trade), timestamp: Date.now() }
              : null;
            setState((prev) => ({
              ...prev,
              bids,
              asks,
              trades: trade ? [trade, ...prev.trades].slice(0, MAX_HISTORY) : prev.trades,
              orders: trade
                ? prev.orders.map((o) => {
                    if (o.id === trade.buyOrderId || o.id === trade.sellOrderId) {
                      const rem = Math.max(0, o.remainingQuantity - trade.quantity);
                      return {
                        ...o,
                        remainingQuantity: rem,
                        status: rem === 0 ? 'FILLED' : 'PARTIALLY_FILLED',
                      };
                    }
                    return o;
                  })
                : prev.orders,
              spreadHistory: [...prev.spreadHistory, { sequence: pt.sequence, spread: pt.spread, midPrice: pt.midPrice }].slice(-MAX_HISTORY),
            }));
          } else if (msg.type === 'STATS') {
            const now = Date.now();
            const count = Number(msg.ordersProcessed ?? 0);
            let ops: number | null = null;
            if (lastRateSampleRef.current) {
              const dt = (now - lastRateSampleRef.current.time) / 1000;
              if (dt >= 0.5) {
                ops = Math.max(0, Math.round((count - lastRateSampleRef.current.count) / dt));
                lastRateSampleRef.current = { time: now, count };
              }
            } else {
              lastRateSampleRef.current = { time: now, count };
            }

            setState((prev) => ({
              ...prev,
              stats: {
                ordersProcessed: count,
                tradesExecuted: Number(msg.tradesExecuted ?? 0),
                activeOrders: Number(msg.activeOrders ?? 0),
                queueSize: Number(msg.queueSize ?? 0),
                connectedClients: Number(msg.connectedClients ?? 0),
              },
              ordersPerSecond: ops !== null ? ops : prev.ordersPerSecond,
            }));
          } else if (msg.type === 'ERROR') {
            setState((prev) => ({ ...prev, lastError: msg.reason ?? 'Protocol error' }));
          }
        } catch {
          // Ignore malformed JSON frames safely
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setState((prev) => ({ ...prev, status: 'disconnected' }));
        reconnectTimerRef.current = window.setTimeout(connect, 1500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [wsUrl, enabled, recordDepth]);

  const sendJson = useCallback((payload: object) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const submitOrder = useCallback(
    (side: OrderSide, orderType: OrderType, price: number, quantity: number) =>
      sendJson({
        type: 'NEW_ORDER',
        side,
        orderType,
        price: orderType === 'MARKET' ? 0 : price,
        quantity,
      }),
    [sendJson]
  );

  const cancelOrder = useCallback(
    (orderId: number) => sendJson({ type: 'CANCEL_ORDER', orderId }),
    [sendJson]
  );

  return { state, submitOrder, cancelOrder };
}
