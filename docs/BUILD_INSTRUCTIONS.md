# Build and Run Instructions

## Prerequisites

- C++20 compiler (Apple Clang 21+ / GCC 11+ / Clang 14+)
- CMake 3.20+
- Node.js 18+ and npm (for the React dashboard)

## Build Backend (C++20)

```bash
cmake -S . -B build
cmake --build build -j4
```

## Run Tests

```bash
ctest --test-dir build --output-on-failure
```

### Run with Sanitizers

```bash
# AddressSanitizer
cmake -S . -B build-asan -DOBME_SANITIZER=ASAN
cmake --build build-asan -j4
ctest --test-dir build-asan --output-on-failure

# ThreadSanitizer
cmake -S . -B build-tsan -DOBME_SANITIZER=TSAN
cmake --build build-tsan -j4
ctest --test-dir build-tsan --output-on-failure
```

## Run Benchmarks (Release Mode)

```bash
cmake -S . -B build-release -DCMAKE_BUILD_TYPE=Release
cmake --build build-release --target obme_bench -j4
./build-release/engine/obme_bench
```

## Run the Engine & Trading Dashboard

1. Start the C++ engine server with the synthetic market simulator:
   ```bash
   ./build/engine/obme_cli --serve --sim
   ```
   - TCP Order-Entry Server: `127.0.0.1:9001`
   - WebSocket Market-Data Endpoint: `ws://127.0.0.1:9002`

2. Start the React + TypeScript frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.
