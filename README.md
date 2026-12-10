# Order Book Matching Engine

A locally running C++20 limit order book and matching engine with price-time priority, built incrementally.

## Current Status: Phase 4 — TCP & WebSocket Networking

Implemented:
- **Phase 1 — Core Matching Engine**:
  - `Order` and `Trade` types with integer price ticks and quantities (`OrderSide`, `OrderType`, `OrderStatus`).
  - `OrderBook` with separate bid (`std::greater<Price>`) and ask (`std::less<Price>`) price levels, FIFO order queues (`std::list`), and O(1) order-ID lookup (`std::unordered_map`).
  - `MatchingEngine` supporting limit orders, market orders, partial/full fills, multiple executions, cancellation, modification (with documented priority rules), best bid/ask, spread, mid-price, and market depth.
- **Phase 2 — Pre-Trade Risk Management**:
  - `RiskManager` with configurable limits (`maxOrderQuantity`, `maxOrderNotional`, `maxPosition`, `defaultMarketOrderRefPrice`) and simulated `AccountState`.
- **Phase 3 — Multithreading**:
  - `BoundedQueue<T>` mutex/condition-variable FIFO queue with blocking backpressure and draining `close()`.
  - `EnginePipeline` with concurrent producer threads, a dedicated single-writer matching thread, and a separate market-data publishing thread.
- **Phase 4 — Networking**:
  - `JsonCodec` for safe newline-delimited JSON request parsing and event serialization.
  - `TcpServer` (`127.0.0.1:9001`) accepting `NEW_ORDER`, `CANCEL_ORDER`, `MODIFY_ORDER`, and `SNAPSHOT` requests.
  - `WebSocketServer` (`ws://127.0.0.1:9002`) with RFC 6455 handshake, immediate snapshot on connect/reconnect, real-time event broadcasts, and order entry.
  - Protocol specification in [docs/NETWORK_PROTOCOL.md](docs/NETWORK_PROTOCOL.md).

## Build and Run

```bash
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure

# Run CLI demo:
./build/engine/obme_cli

# Or start local TCP + WebSocket server:
./build/engine/obme_cli --serve
```
