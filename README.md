# Order Book Matching Engine

A 100% free, locally running, multithreaded C++20 limit order book and matching engine with price-time priority, pre-trade risk checks, TCP/WebSocket networking, synthetic market simulation, and a React + TypeScript trading dashboard with an interactive tutorial.

- **Live Frontend Demo (Vercel):** https://frontend-kartik-ab.vercel.app/
  > **Note:** The C++ backend (`obme_cli`) is **not** hosted on the Vercel website — Vercel serves the React frontend with the **Interactive Tutorial** and **In-Browser Sandbox Simulator** (with **Auto-Simulate Market**). To run the live multithreaded C++20 engine, start `./build/engine/obme_cli --serve --sim` locally (see [Build and Run](#build-and-run) below).

## Features

- **Core Matching Engine**: Price-time priority (FIFO) limit order book using integer price ticks (`int64_t`) and integer quantities, supporting limit orders, market orders, partial/full fills, multiple executions, O(1) cancellation, and priority-preserving/losing modification.
- **Pre-Trade Risk Management**: Configurable max order quantity, max notional value, simulated buying power reservation/release, long/short position limits, and duplicate order-ID prevention.
- **Multithreaded Pipeline**: Multiple producer threads, mutex/condition-variable `BoundedQueue<T>` with backpressure, single-writer matching thread, and dedicated market-data publishing thread.
- **Networking**: Local POSIX TCP order-entry server (`127.0.0.1:9001`, newline-delimited JSON) and RFC 6455 WebSocket server (`ws://127.0.0.1:9002` or `$PORT`) with snapshot sync on connect/reconnect.
- **Synthetic Market Simulator**: Deterministic seeded or live simulated BUY/SELL limit orders, market orders, and cancellations submitted through the real engine pipeline.
- **React + TypeScript Dashboard**: Full-width dashboard with Order Book & Trade Terminal (live order impact preview & clickable book rows), **Interactive 6-Lesson Tutorial**, **In-Browser Sandbox Simulator** (with Auto-Simulate Market mode), Orders & Simulated Portfolio, and Analytics & Engine Monitor.

## Screenshots

### Interactive Tutorial (Step-by-Step Matching Lessons)
![Interactive Tutorial](docs/images/tutorial.jpg)

### Orders & Simulated Portfolio
![Orders and Portfolio](docs/images/portfolio.jpg)

### Analytics & C++ Engine Monitor
![Analytics and System Monitor](docs/images/analytics.png)

## Architecture

```text
React + TypeScript Dashboard (frontend/)
                 |
       WebSocket (ws://127.0.0.1:9002)
                 |
         WebSocketServer
                 |
        MarketDataPublisher Thread
                 ^
                 |
          Matching Thread (Single Writer)
        (MatchingEngine + OrderBook + RiskManager)
                 ^
                 | (BoundedQueue)
      Producers (TcpServer :9001, WebSocketServer :9002, MarketSimulator)
```

## Technology Stack

- **Backend**: C++20, CMake, STL, POSIX sockets (`poll`), GoogleTest / CTest, ASan & TSan
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, WebSocket

## Build and Run

See [docs/BUILD_INSTRUCTIONS.md](docs/BUILD_INSTRUCTIONS.md) for full details.

```bash
# Build & test C++ engine
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure

# Start server with live simulator
./build/engine/obme_cli --serve --sim

# Start React dashboard (in another terminal)
cd frontend && npm install && npm run dev
```

## Measured Benchmarks

Measured on **Apple M4 (`arm64`)**, **Apple clang 21.0.0**, **Release (`-O3`)** via `obme_bench` (full details in [docs/BENCHMARKS.md](docs/BENCHMARKS.md)):

| Order Events | Orders / sec | Avg Latency (ns) | P50 (ns) | P95 (ns) | P99 (ns) | Executed Trades |
|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 2,535,148.6 | 342.2 | 250.0 | 625.0 | 1,292.0 | 7,417 |
| 100,000 | 3,261,166.4 | 257.9 | 167.0 | 500.0 | 917.0 | 74,492 |
| 1,000,000 | 7,071,681.5 | 115.8 | 83.0 | 208.0 | 334.0 | 746,034 |

Both **AddressSanitizer** and **ThreadSanitizer** pass all **25/25** tests with zero errors.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/MATCHING_LOGIC.md](docs/MATCHING_LOGIC.md)
- [docs/NETWORK_PROTOCOL.md](docs/NETWORK_PROTOCOL.md)
- [docs/BUILD_INSTRUCTIONS.md](docs/BUILD_INSTRUCTIONS.md)
- [docs/BENCHMARKS.md](docs/BENCHMARKS.md)

## Known Limitations & Future Improvements

- Single instrument (`OrderBook`) per engine instance; multi-symbol routing can be added by mapping symbol keys to per-symbol books/threads.
- Simulated single-account risk state; multi-account/session authentication can be layered onto `RiskManager`.
- In-memory state only; optional SQLite persistence for trade history and snapshots can be added without changing the core matching path.
- Per-order engine latency histograms are not yet streamed over WebSocket `STATS` (Engine Monitor displays `N/A (not measured)`).
