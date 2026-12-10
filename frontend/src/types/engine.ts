export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET';
export type OrderStatus =
  | 'NEW'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'CANCELLED'
  | 'REJECTED';

export interface PriceLevel {
  price: number;
  quantity: number;
  orderCount: number;
}

export interface Order {
  id: number;
  side: OrderSide;
  orderType: OrderType;
  price: number;
  originalQuantity: number;
  remainingQuantity: number;
  status: OrderStatus;
  sequence: number;
  reason?: string;
}

export interface Trade {
  id: number;
  buyOrderId: number;
  sellOrderId: number;
  price: number;
  quantity: number;
  sequence: number;
  timestamp: number;
}

export interface EngineStats {
  ordersProcessed: number;
  tradesExecuted: number;
  activeOrders: number;
  queueSize: number;
  connectedClients: number;
}

export interface SpreadPoint {
  sequence: number;
  spread: number | null;
  midPrice: number | null;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';
