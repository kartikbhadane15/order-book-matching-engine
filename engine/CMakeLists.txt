add_library(obme_core STATIC
    src/OrderBook.cpp
    src/MatchingEngine.cpp
    src/RiskManager.cpp
    src/EnginePipeline.cpp
    src/JsonCodec.cpp
    src/TcpServer.cpp
    src/WebSocketServer.cpp
    src/MarketSimulator.cpp
)

target_include_directories(obme_core
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_compile_options(obme_core
    PRIVATE
        -Wall -Wextra -Wpedantic
)

add_executable(obme_cli
    src/main.cpp
)

target_link_libraries(obme_cli
    PRIVATE
        obme_core
)

add_executable(obme_bench
    benchmarks/benchmark_engine.cpp
)

target_link_libraries(obme_bench
    PRIVATE
        obme_core
)

include(FetchContent)
FetchContent_Declare(
    googletest
    URL https://github.com/google/googletest/archive/refs/tags/v1.15.2.zip
    DOWNLOAD_EXTRACT_TIMESTAMP TRUE
)
FetchContent_MakeAvailable(googletest)

add_executable(obme_tests
    tests/test_matching_engine.cpp
    tests/test_risk_manager.cpp
    tests/test_pipeline.cpp
    tests/test_networking.cpp
    tests/test_simulator.cpp
)

target_link_libraries(obme_tests
    PRIVATE
        obme_core
        GTest::gtest_main
)

include(GoogleTest)
gtest_discover_tests(obme_tests)
