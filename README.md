# Order Book Matching Engine

A locally running C++20 limit order book and matching engine with price-time priority and a React + TypeScript trading dashboard, built incrementally.

## Current Status: Phase 6 — Frontend Trading Dashboard

Implemented:
- **Phase 1 — Core Matching Engine**: `Order`, `Trade`, `OrderBook` (FIFO price-time priority), `MatchingEngine` (limit/market, fills, cancel, modify, depth).
- **Phase 2 — Pre-Trade Risk Management**: `RiskManager` with configurable limits and simulated `AccountState`.
- **Phase 3 — Multithreading**: `BoundedQueue<T>` and `EnginePipeline` (single-writer matching thread + market-data publisher thread).
- **Phase 4 — Networking**: `JsonCodec`, `TcpServer` (`127.0.0.1:9001`), `WebSocketServer` (`ws://127.0.0.1:9002`), and [docs/NETWORK_PROTOCOL.md](docs/NETWORK_PROTOCOL.md).
- **Phase 5 — Synthetic Market Simulator**: `MarketSimulator` generating deterministic or live simulated order flow through `EnginePipeline`.
- **Phase 6 — React + TypeScript Dashboard**: Dark-mode trading UI (`frontend/`) with 5 pages: Trading Terminal, Market Analytics, Order Management, Portfolio (Simulation), and Engine Monitor, connected via WebSocket to the C++ engine.

## Build and Run

### Backend (C++20)
```bash
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure

# Start local TCP + WebSocket server with live simulator:
./build/engine/obme_cli --serve --sim
```

### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` while `./build/engine/obme_cli --serve --sim` is running.
