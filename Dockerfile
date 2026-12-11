FROM ubuntu:24.04 AS builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY CMakeLists.txt ./
COPY engine ./engine

RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && \
    cmake --build build --target obme_cli -j4

FROM ubuntu:24.04
WORKDIR /app
COPY --from=builder /app/build/engine/obme_cli /app/obme_cli

ENV PORT=9002
EXPOSE 9002

CMD ["/app/obme_cli", "--serve", "--sim"]
