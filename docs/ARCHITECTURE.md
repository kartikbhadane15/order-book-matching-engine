# Architecture

## High-Level Data Flow

```text
React + TypeScript Dashboard (frontend/)
                 |
       WebSocket (ws://127.0.0.1:9002)
                 |
         WebSocketServer
                 |
        MarketDataPublisher Thread
                 ^
                 | (BoundedQueue<MarketDataEvent>)
          Matching Thread  <--- Single Writer per Order Book
        (MatchingEngine + OrderBook + RiskManager)
                 ^
                 | (BoundedQueue<EngineCommand>)
      Multiple Producer Threads
    (TcpServer :9001, WebSocketServer :9002, MarketSimulator)
```

## Concurrency Model

- **Single Writer per Order Book**: Only the dedicated matching thread inside `EnginePipeline` mutates `MatchingEngine`, `OrderBook`, and `RiskManager`. This preserves deterministic price-time priority without lock contention on the book.
- **Bounded Thread-Safe Queues**: `BoundedQueue<T>` uses `std::mutex` and `std::condition_variable` to provide backpressure (`push` blocks when full, `tryPush` returns `false`) and clean draining shutdown (`close()`).
- **Separate Market-Data Publisher**: The matching thread pushes `MarketDataEvent` items onto `marketDataQueue_`, and a separate publisher thread broadcasts serialized JSON events to all connected WebSocket clients.

## Key Components

- `Order` & `Trade`: Integer price ticks (`int64_t`) and quantities (`int64_t`).
- `OrderBook`: `std::map` price levels (`std::greater` for bids, `std::less` for asks) with `std::list<Order>` FIFO queues and an `std::unordered_map<OrderId, OrderLocation>` index.
- `RiskManager`: Pre-trade validation (quantity, notional, buying power, position limits, duplicate IDs).
- `TcpServer`: POSIX `poll()`-based local TCP server accepting newline-delimited JSON.
- `WebSocketServer`: RFC 6455 WebSocket server broadcasting snapshots, trades, order updates, and engine stats.
- `MarketSimulator`: Seeded synthetic order-flow generator submitting orders through `EnginePipeline`.
