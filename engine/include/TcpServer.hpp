#pragma once

#include "EnginePipeline.hpp"

#include <atomic>
#include <cstdint>
#include <string>
#include <thread>

namespace obme {

/**
 * @brief Local TCP server accepting newline-delimited JSON order requests
 * and returning JSON acknowledgements or rejections.
 */
class TcpServer {
public:
    TcpServer(EnginePipeline& pipeline, std::uint16_t port = 9001);
    ~TcpServer();

    TcpServer(const TcpServer&) = delete;
    TcpServer& operator=(const TcpServer&) = delete;

    bool start();
    void stop();

    bool isRunning() const { return running_.load(); }
    std::uint16_t getPort() const { return port_.load(); }

private:
    EnginePipeline& pipeline_;
    std::atomic<std::uint16_t> port_;
    int listenFd_ = -1;
    std::atomic<bool> running_{false};
    std::thread serverThread_;

    void runLoop();
    std::string handleLine(const std::string& line);
};

}  // namespace obme
