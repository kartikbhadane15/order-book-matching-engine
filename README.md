# Order Book Matching Engine

A locally running C++20 limit order book and matching engine with price-time priority, built incrementally.

## Current Status: Phase 5 — Synthetic Market Simulator

Implemented:
- **Phase 1 — Core Matching Engine**: `Order`, `Trade`, `OrderBook` (FIFO price-time priority), `MatchingEngine` (limit/market, fills, cancel, modify, depth).
- **Phase 2 — Pre-Trade Risk Management**: `RiskManager` with configurable limits and simulated `AccountState`.
- **Phase 3 — Multithreading**: `BoundedQueue<T>` and `EnginePipeline` (single-writer matching thread + market-data publisher thread).
- **Phase 4 — Networking**: `JsonCodec`, `TcpServer` (`127.0.0.1:9001`), `WebSocketServer` (`ws://127.0.0.1:9002`), and [docs/NETWORK_PROTOCOL.md](docs/NETWORK_PROTOCOL.md).
- **Phase 5 — Synthetic Market Simulator**: `MarketSimulator` generating random BUY/SELL limit & market orders and cancellations through `EnginePipeline`, with configurable speed/price/quantity, `start`/`pause`/`resume`/`reset`, and deterministic seeded runs.

## Build and Run

```bash
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure

# Run CLI demo:
./build/engine/obme_cli

# Start local TCP + WebSocket server:
./build/engine/obme_cli --serve

# Start local server with live synthetic market simulator:
./build/engine/obme_cli --serve --sim
```
