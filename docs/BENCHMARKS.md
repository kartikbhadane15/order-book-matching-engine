# Benchmarks and Sanitizer Results

## Environment
- **CPU**: Apple M4 (`arm64`)
- **OS**: Darwin 27.0.0 (macOS)
- **Compiler**: Apple clang 21.0.0 (`-std=c++20`)
- **Build Mode**: `Release` (`-O3`)
- **Workload**: `obme_bench` — seeded (`seed=42`) uniform random BUY/SELL limit orders across price ticks `[9950, 10050]` and quantities `[1, 20]`, including pre-trade risk validation.

## Measured Throughput & Latency

| Order Events | Orders / sec | Avg Latency (ns) | P50 (ns) | P95 (ns) | P99 (ns) | Executed Trades |
|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 2,535,148.6 | 342.2 | 250.0 | 625.0 | 1,292.0 | 7,417 |
| 100,000 | 3,261,166.4 | 257.9 | 167.0 | 500.0 | 917.0 | 74,492 |
| 1,000,000 | 7,071,681.5 | 115.8 | 83.0 | 208.0 | 334.0 | 746,034 |

## Sanitizer Verification

- **AddressSanitizer** (`-DOBME_SANITIZER=ASAN`): **25/25** tests passed (0 memory errors).
- **ThreadSanitizer** (`-DOBME_SANITIZER=TSAN`): **25/25** tests passed (0 data races).

## Reproducing

```bash
# Release benchmark
cmake -S . -B build-release -DCMAKE_BUILD_TYPE=Release
cmake --build build-release --target obme_bench -j4
./build-release/engine/obme_bench

# AddressSanitizer
cmake -S . -B build-asan -DOBME_SANITIZER=ASAN
cmake --build build-asan -j4
ctest --test-dir build-asan --output-on-failure

# ThreadSanitizer
cmake -S . -B build-tsan -DOBME_SANITIZER=TSAN
cmake --build build-tsan -j4
ctest --test-dir build-tsan --output-on-failure
```
