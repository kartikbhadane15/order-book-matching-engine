# Order Book Matching Engine

A locally running C++20 limit order book and matching engine with price-time priority, built incrementally.

## Current Status: Phase 2 — Pre-Trade Risk Management

Implemented:
- **Phase 1 — Core Matching Engine**:
  - `Order` and `Trade` types with integer price ticks and quantities (`OrderSide`, `OrderType`, `OrderStatus`).
  - `OrderBook` with separate bid (`std::greater<Price>`) and ask (`std::less<Price>`) price levels, FIFO order queues (`std::list`), and O(1) order-ID lookup (`std::unordered_map`).
  - `MatchingEngine` supporting limit orders, market orders, partial/full fills, multiple executions, cancellation, modification (with documented priority rules), best bid/ask, spread, mid-price, and market depth.
- **Phase 2 — Pre-Trade Risk Management**:
  - `RiskManager` with configurable limits (`maxOrderQuantity`, `maxOrderNotional`, `maxPosition`, `defaultMarketOrderRefPrice`) and simulated `AccountState` (`cashBalance`, `reservedBuyingPower`, `position`).
  - Validates price/quantity, duplicate order IDs, max quantity, max notional, position limits, and simulated buying power before orders reach the matching engine.
  - Unit tests (`obme_tests`) via GoogleTest and CLI demo (`obme_cli`).

## Build and Run

```bash
cmake -S . -B build
cmake --build build -j4
ctest --test-dir build --output-on-failure
./build/engine/obme_cli
```
