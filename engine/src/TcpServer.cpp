#include "TcpServer.hpp"
#include "JsonCodec.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

#include <cstring>
#include <unordered_map>
#include <vector>

namespace obme {

namespace {

bool sendAll(int fd, const std::string& data) {
    std::size_t totalSent = 0;
    while (totalSent < data.size()) {
        ssize_t n = ::send(fd, data.data() + totalSent, data.size() - totalSent, 0);
        if (n <= 0) {
            return false;
        }
        totalSent += static_cast<std::size_t>(n);
    }
    return true;
}

}  // namespace

TcpServer::TcpServer(EnginePipeline& pipeline, std::uint16_t port)
    : pipeline_(pipeline), port_(port) {}

TcpServer::~TcpServer() {
    stop();
}

bool TcpServer::start() {
    if (running_.load()) {
        return true;
    }

    listenFd_ = ::socket(AF_INET, SOCK_STREAM, 0);
    if (listenFd_ < 0) {
        return false;
    }

    int opt = 1;
    ::setsockopt(listenFd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(port_.load());

    if (::bind(listenFd_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
        ::close(listenFd_);
        listenFd_ = -1;
        return false;
    }

    socklen_t len = sizeof(addr);
    if (::getsockname(listenFd_, reinterpret_cast<sockaddr*>(&addr), &len) == 0) {
        port_.store(ntohs(addr.sin_port));
    }

    if (::listen(listenFd_, 16) < 0) {
        ::close(listenFd_);
        listenFd_ = -1;
        return false;
    }

    running_.store(true);
    serverThread_ = std::thread(&TcpServer::runLoop, this);
    return true;
}

void TcpServer::stop() {
    bool expected = true;
    if (!running_.compare_exchange_strong(expected, false)) {
        return;
    }

    if (listenFd_ >= 0) {
        ::shutdown(listenFd_, SHUT_RDWR);
        ::close(listenFd_);
        listenFd_ = -1;
    }

    if (serverThread_.joinable()) {
        serverThread_.join();
    }
}

void TcpServer::runLoop() {
    std::unordered_map<int, std::string> clientBuffers;

    while (running_.load()) {
        std::vector<pollfd> fds;
        fds.reserve(1 + clientBuffers.size());
        fds.push_back(pollfd{listenFd_, POLLIN, 0});
        for (const auto& [fd, _] : clientBuffers) {
            fds.push_back(pollfd{fd, POLLIN, 0});
        }

        int ready = ::poll(fds.data(), static_cast<nfds_t>(fds.size()), 50);
        if (ready <= 0) {
            continue;
        }

        if (fds[0].revents & POLLIN) {
            int clientFd = ::accept(listenFd_, nullptr, nullptr);
            if (clientFd >= 0) {
                clientBuffers[clientFd] = "";
            }
        }

        for (std::size_t i = 1; i < fds.size(); ++i) {
            int fd = fds[i].fd;
            if (fds[i].revents & (POLLERR | POLLHUP | POLLNVAL)) {
                ::close(fd);
                clientBuffers.erase(fd);
                continue;
            }
            if (!(fds[i].revents & POLLIN)) {
                continue;
            }

            char buf[4096];
            ssize_t n = ::recv(fd, buf, sizeof(buf), 0);
            if (n <= 0) {
                ::close(fd);
                clientBuffers.erase(fd);
                continue;
            }

            auto& lineBuf = clientBuffers[fd];
            lineBuf.append(buf, static_cast<std::size_t>(n));

            std::size_t newlinePos = 0;
            while ((newlinePos = lineBuf.find('\n')) != std::string::npos) {
                std::string line = lineBuf.substr(0, newlinePos);
                lineBuf.erase(0, newlinePos + 1);
                if (!line.empty() && line.back() == '\r') {
                    line.pop_back();
                }
                if (line.empty()) {
                    continue;
                }

                std::string response = handleLine(line) + "\n";
                if (!sendAll(fd, response)) {
                    ::close(fd);
                    clientBuffers.erase(fd);
                    break;
                }
            }
        }
    }

    for (const auto& [fd, _] : clientBuffers) {
        ::close(fd);
    }
}

std::string TcpServer::handleLine(const std::string& line) {
    ParseResult parsed = JsonCodec::parseClientRequest(line);
    if (!parsed.ok) {
        return JsonCodec::serializeError(parsed.error);
    }

    const ClientRequest& req = parsed.request;
    if (req.type == "NEW_ORDER") {
        OrderResult res = pipeline_.submitOrder(req.side, req.orderType, req.price, req.quantity).get();
        return JsonCodec::serializeOrderAck(res);
    }
    if (req.type == "CANCEL_ORDER") {
        bool ok = pipeline_.cancelOrder(req.orderId).get();
        return JsonCodec::serializeCancelAck(req.orderId, ok);
    }
    if (req.type == "MODIFY_ORDER") {
        OrderResult res = pipeline_.modifyOrder(req.orderId, req.price, req.quantity).get();
        return JsonCodec::serializeOrderAck(res);
    }
    if (req.type == "SNAPSHOT") {
        MarketDepth depth = pipeline_.getMarketDepth(10).get();
        return JsonCodec::serializeDepthSnapshot(depth, pipeline_.getCommandsProcessed());
    }

    return JsonCodec::serializeError("Unsupported request type");
}

}  // namespace obme
