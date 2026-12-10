# Order Book Matching Engine

A locally running C++20 limit order book and matching engine with price-time priority, built incrementally.

## Current Status: Phase 1 — Core Matching Engine

Implemented:
- `Order` and `Trade` types with integer price ticks and quantities (`OrderSide`, `OrderType`, `OrderStatus`).
- `OrderBook` with separate bid (`std::greater<Price>`) and ask (`std::less<Price>`) price levels, FIFO order queues (`std::list`), and O(1) order-ID lookup (`std::unordered_map`).
- `MatchingEngine` supporting limit orders, market orders, partial/full fills, multiple executions, cancellation, modification (with documented priority rules), best bid/ask, spread, mid-price, and market depth.
- CMake build, CLI demo (`obme_cli`), and GoogleTest unit test suite (`obme_tests`).

## Build and Run

```bash
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure
./build/engine/obme_cli
```
