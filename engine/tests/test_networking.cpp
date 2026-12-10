#include "EnginePipeline.hpp"
#include "JsonCodec.hpp"
#include "TcpServer.hpp"
#include "WebSocketServer.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <chrono>
#include <cstring>
#include <gtest/gtest.h>
#include <string>
#include <thread>

namespace obme {
namespace {

int connectLoopback(std::uint16_t port) {
    int fd = ::socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return -1;

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(port);

    if (::connect(fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
        ::close(fd);
        return -1;
    }
    return fd;
}

std::string recvLine(int fd) {
    std::string line;
    char ch = 0;
    while (::recv(fd, &ch, 1, 0) == 1) {
        if (ch == '\n') break;
        line.push_back(ch);
    }
    return line;
}

TEST(JsonCodecTest, ParsesValidAndRejectsMalformedRequests) {
    auto ok = JsonCodec::parseClientRequest(
        R"({"type":"NEW_ORDER","side":"BUY","orderType":"LIMIT","price":100,"quantity":5})");
    ASSERT_TRUE(ok.ok);
    EXPECT_EQ(ok.request.type, "NEW_ORDER");
    EXPECT_EQ(ok.request.side, OrderSide::Buy);
    EXPECT_EQ(ok.request.orderType, OrderType::Limit);
    EXPECT_EQ(ok.request.price, 100);
    EXPECT_EQ(ok.request.quantity, 5);

    auto badJson = JsonCodec::parseClientRequest("{not valid json");
    EXPECT_FALSE(badJson.ok);

    auto missingField = JsonCodec::parseClientRequest(R"({"type":"CANCEL_ORDER"})");
    EXPECT_FALSE(missingField.ok);
}

TEST(TcpServerTest, AcceptsOrdersCancelsAndHandlesMalformedMessages) {
    EnginePipeline pipeline;
    pipeline.start();

    TcpServer server(pipeline, 0);
    ASSERT_TRUE(server.start());
    ASSERT_GT(server.getPort(), 0);

    int client = connectLoopback(server.getPort());
    ASSERT_GE(client, 0);

    std::string req1 = R"({"type":"NEW_ORDER","side":"BUY","orderType":"LIMIT","price":100,"quantity":10})" "\n";
    ASSERT_EQ(::send(client, req1.data(), req1.size(), 0), static_cast<ssize_t>(req1.size()));
    std::string ack1 = recvLine(client);
    EXPECT_NE(ack1.find("\"type\":\"ORDER_ACK\""), std::string::npos);
    EXPECT_NE(ack1.find("\"accepted\":true"), std::string::npos);

    std::string bad = "garbage\n";
    ASSERT_EQ(::send(client, bad.data(), bad.size(), 0), static_cast<ssize_t>(bad.size()));
    std::string errResp = recvLine(client);
    EXPECT_NE(errResp.find("\"type\":\"ERROR\""), std::string::npos);

    std::string cancel = R"({"type":"CANCEL_ORDER","orderId":1})" "\n";
    ASSERT_EQ(::send(client, cancel.data(), cancel.size(), 0), static_cast<ssize_t>(cancel.size()));
    std::string cancelAck = recvLine(client);
    EXPECT_NE(cancelAck.find("\"type\":\"CANCEL_ACK\""), std::string::npos);

    ::close(client);
    server.stop();
    pipeline.stop();
}

TEST(WebSocketServerTest, HandshakeSnapshotBroadcastAndReconnect) {
    EnginePipeline pipeline;
    WebSocketServer ws(pipeline, 0);
    pipeline.setMarketDataCallback([&ws](const MarketDataEvent& ev) {
        ws.broadcast(JsonCodec::serializeMarketDataEvent(ev));
    });

    pipeline.start();
    ASSERT_TRUE(ws.start());

    auto connectAndHandshake = [&]() -> int {
        int fd = connectLoopback(ws.getPort());
        if (fd < 0) return -1;
        std::string req =
            "GET / HTTP/1.1\r\n"
            "Host: localhost\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n";
        ::send(fd, req.data(), req.size(), 0);
        return fd;
    };

    int wsClient = connectAndHandshake();
    ASSERT_GE(wsClient, 0);

    // Read HTTP 101 response + initial SNAPSHOT frame.
    char buf[4096];
    std::this_thread::sleep_for(std::chrono::milliseconds(80));
    ssize_t n = ::recv(wsClient, buf, sizeof(buf), 0);
    ASSERT_GT(n, 0);
    std::string initial(buf, static_cast<std::size_t>(n));
    EXPECT_NE(initial.find("101 Switching Protocols"), std::string::npos);
    EXPECT_NE(initial.find("Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo="), std::string::npos);
    EXPECT_NE(initial.find("\"type\":\"SNAPSHOT\""), std::string::npos);
    EXPECT_EQ(ws.connectedClientCount(), 1u);

    // Submit a crossing pair through pipeline and verify broadcast arrives.
    static_cast<void>(pipeline.submitOrder(OrderSide::Sell, OrderType::Limit, 100, 5).get());
    static_cast<void>(pipeline.submitOrder(OrderSide::Buy, OrderType::Limit, 100, 5).get());
    std::this_thread::sleep_for(std::chrono::milliseconds(80));

    n = ::recv(wsClient, buf, sizeof(buf), 0);
    ASSERT_GT(n, 0);
    std::string broadcastData(buf, static_cast<std::size_t>(n));
    EXPECT_NE(broadcastData.find("\"type\":\"TRADE\""), std::string::npos);

    // Disconnect and reconnect.
    ::close(wsClient);
    std::this_thread::sleep_for(std::chrono::milliseconds(80));

    int reconnected = connectAndHandshake();
    ASSERT_GE(reconnected, 0);
    std::this_thread::sleep_for(std::chrono::milliseconds(80));
    n = ::recv(reconnected, buf, sizeof(buf), 0);
    ASSERT_GT(n, 0);
    std::string reconnData(buf, static_cast<std::size_t>(n));
    EXPECT_NE(reconnData.find("\"type\":\"SNAPSHOT\""), std::string::npos);

    ::close(reconnected);
    ws.stop();
    pipeline.stop();
}

}  // namespace
}  // namespace obme
