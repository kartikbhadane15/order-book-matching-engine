#pragma once

#include "EnginePipeline.hpp"

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

namespace obme {

/**
 * @brief Lightweight RFC 6455 WebSocket server for browser clients.
 *
 * Broadcasts real-time market-data events (trades, book snapshots, updates,
 * and engine stats) and also accepts JSON order/cancel/modify commands from
 * connected frontend clients.
 */
class WebSocketServer {
public:
    WebSocketServer(EnginePipeline& pipeline, std::uint16_t port = 9002);
    ~WebSocketServer();

    WebSocketServer(const WebSocketServer&) = delete;
    WebSocketServer& operator=(const WebSocketServer&) = delete;

    bool start();
    void stop();

    void broadcast(const std::string& message);

    bool isRunning() const { return running_.load(); }
    std::uint16_t getPort() const { return port_.load(); }
    std::size_t connectedClientCount() const;

private:
    struct ClientState {
        bool handshakeDone = false;
        std::vector<std::uint8_t> buffer;
    };

    EnginePipeline& pipeline_;
    std::atomic<std::uint16_t> port_;
    int listenFd_ = -1;
    std::atomic<bool> running_{false};
    std::thread serverThread_;

    mutable std::mutex clientsMutex_;
    std::mutex sendMutex_;
    std::unordered_map<int, ClientState> clients_;

    void runLoop();
    bool handleHandshake(int fd, ClientState& state);
    bool handleFrames(int fd, ClientState& state);
    std::string handleClientMessage(const std::string& message);
    static bool sendFrame(int fd, std::uint8_t opcode, const std::string& payload);
    void removeClient(int fd);
};

}  // namespace obme
