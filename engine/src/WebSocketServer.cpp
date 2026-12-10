#include "WebSocketServer.hpp"
#include "JsonCodec.hpp"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <cstring>

namespace obme {

namespace {

constexpr const char* kWsMagicGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

inline std::uint32_t rotl32(std::uint32_t x, int n) {
    return (x << n) | (x >> (32 - n));
}

std::array<std::uint8_t, 20> sha1(const std::string& input) {
    std::vector<std::uint8_t> data(input.begin(), input.end());
    std::uint64_t bitLen = static_cast<std::uint64_t>(data.size()) * 8;
    data.push_back(0x80);
    while ((data.size() % 64) != 56) {
        data.push_back(0x00);
    }
    for (int i = 7; i >= 0; --i) {
        data.push_back(static_cast<std::uint8_t>((bitLen >> (i * 8)) & 0xFF));
    }

    std::uint32_t h0 = 0x67452301;
    std::uint32_t h1 = 0xEFCDAB89;
    std::uint32_t h2 = 0x98BADCFE;
    std::uint32_t h3 = 0x10325476;
    std::uint32_t h4 = 0xC3D2E1F0;

    for (std::size_t chunk = 0; chunk < data.size(); chunk += 64) {
        std::uint32_t w[80];
        for (int i = 0; i < 16; ++i) {
            w[i] = (static_cast<std::uint32_t>(data[chunk + i * 4]) << 24) |
                   (static_cast<std::uint32_t>(data[chunk + i * 4 + 1]) << 16) |
                   (static_cast<std::uint32_t>(data[chunk + i * 4 + 2]) << 8) |
                   static_cast<std::uint32_t>(data[chunk + i * 4 + 3]);
        }
        for (int i = 16; i < 80; ++i) {
            w[i] = rotl32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        }

        std::uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; ++i) {
            std::uint32_t f = 0, k = 0;
            if (i < 20) {
                f = (b & c) | ((~b) & d);
                k = 0x5A827999;
            } else if (i < 40) {
                f = b ^ c ^ d;
                k = 0x6ED9EBA1;
            } else if (i < 60) {
                f = (b & c) | (b & d) | (c & d);
                k = 0x8F1BBCDC;
            } else {
                f = b ^ c ^ d;
                k = 0xCA62C1D6;
            }
            std::uint32_t temp = rotl32(a, 5) + f + e + k + w[i];
            e = d;
            d = c;
            c = rotl32(b, 30);
            b = a;
            a = temp;
        }

        h0 += a;
        h1 += b;
        h2 += c;
        h3 += d;
        h4 += e;
    }

    std::array<std::uint8_t, 20> digest{};
    std::uint32_t hs[5] = {h0, h1, h2, h3, h4};
    for (int i = 0; i < 5; ++i) {
        digest[i * 4] = static_cast<std::uint8_t>((hs[i] >> 24) & 0xFF);
        digest[i * 4 + 1] = static_cast<std::uint8_t>((hs[i] >> 16) & 0xFF);
        digest[i * 4 + 2] = static_cast<std::uint8_t>((hs[i] >> 8) & 0xFF);
        digest[i * 4 + 3] = static_cast<std::uint8_t>(hs[i] & 0xFF);
    }
    return digest;
}

std::string base64Encode(const std::uint8_t* data, std::size_t len) {
    static constexpr const char* kTable =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (std::size_t i = 0; i < len; i += 3) {
        std::uint32_t b = static_cast<std::uint32_t>(data[i]) << 16;
        if (i + 1 < len) b |= static_cast<std::uint32_t>(data[i + 1]) << 8;
        if (i + 2 < len) b |= static_cast<std::uint32_t>(data[i + 2]);

        out.push_back(kTable[(b >> 18) & 0x3F]);
        out.push_back(kTable[(b >> 12) & 0x3F]);
        out.push_back((i + 1 < len) ? kTable[(b >> 6) & 0x3F] : '=');
        out.push_back((i + 2 < len) ? kTable[b & 0x3F] : '=');
    }
    return out;
}

bool sendRaw(int fd, const void* data, std::size_t len) {
    const auto* ptr = static_cast<const std::uint8_t*>(data);
    std::size_t sent = 0;
    while (sent < len) {
        ssize_t n = ::send(fd, ptr + sent, len - sent, 0);
        if (n <= 0) {
            return false;
        }
        sent += static_cast<std::size_t>(n);
    }
    return true;
}

std::string extractHeaderValue(const std::string& headers, const std::string& key) {
    std::string lowerHeaders = headers;
    std::string lowerKey = key;
    std::transform(lowerHeaders.begin(), lowerHeaders.end(), lowerHeaders.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    std::transform(lowerKey.begin(), lowerKey.end(), lowerKey.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });

    std::size_t pos = lowerHeaders.find(lowerKey + ":");
    if (pos == std::string::npos) {
        return "";
    }
    pos += key.size() + 1;
    while (pos < headers.size() && (headers[pos] == ' ' || headers[pos] == '\t')) {
        ++pos;
    }
    std::size_t end = headers.find("\r\n", pos);
    if (end == std::string::npos) {
        end = headers.size();
    }
    std::string val = headers.substr(pos, end - pos);
    while (!val.empty() && (val.back() == ' ' || val.back() == '\t')) {
        val.pop_back();
    }
    return val;
}

}  // namespace

WebSocketServer::WebSocketServer(EnginePipeline& pipeline, std::uint16_t port)
    : pipeline_(pipeline), port_(port) {}

WebSocketServer::~WebSocketServer() {
    stop();
}

bool WebSocketServer::start() {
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
    serverThread_ = std::thread(&WebSocketServer::runLoop, this);
    return true;
}

void WebSocketServer::stop() {
    bool expected = true;
    if (!running_.compare_exchange_strong(expected, false)) {
        return;
    }

    if (serverThread_.joinable()) {
        serverThread_.join();
    }

    if (listenFd_ >= 0) {
        ::close(listenFd_);
        listenFd_ = -1;
    }

    std::lock_guard<std::mutex> lock(clientsMutex_);
    for (const auto& [fd, _] : clients_) {
        ::close(fd);
    }
    clients_.clear();
}

std::size_t WebSocketServer::connectedClientCount() const {
    std::lock_guard<std::mutex> lock(clientsMutex_);
    std::size_t count = 0;
    for (const auto& [_, state] : clients_) {
        if (state.handshakeDone) {
            ++count;
        }
    }
    return count;
}

void WebSocketServer::broadcast(const std::string& message) {
    std::vector<int> fds;
    {
        std::lock_guard<std::mutex> lock(clientsMutex_);
        for (const auto& [fd, state] : clients_) {
            if (state.handshakeDone) {
                fds.push_back(fd);
            }
        }
    }

    for (int fd : fds) {
        std::lock_guard<std::mutex> sendLock(sendMutex_);
        if (!sendFrame(fd, 0x1, message)) {
            removeClient(fd);
        }
    }
}

void WebSocketServer::removeClient(int fd) {
    std::lock_guard<std::mutex> lock(clientsMutex_);
    auto it = clients_.find(fd);
    if (it != clients_.end()) {
        ::close(fd);
        clients_.erase(it);
    }
}

void WebSocketServer::runLoop() {
    while (running_.load()) {
        std::vector<pollfd> fds;
        {
            std::lock_guard<std::mutex> lock(clientsMutex_);
            fds.reserve(1 + clients_.size());
            fds.push_back(pollfd{listenFd_, POLLIN, 0});
            for (const auto& [fd, _] : clients_) {
                fds.push_back(pollfd{fd, POLLIN, 0});
            }
        }

        int ready = ::poll(fds.data(), static_cast<nfds_t>(fds.size()), 50);
        if (ready <= 0) {
            continue;
        }

        if (fds[0].revents & POLLIN) {
            int clientFd = ::accept(listenFd_, nullptr, nullptr);
            if (clientFd >= 0) {
                std::lock_guard<std::mutex> lock(clientsMutex_);
                clients_[clientFd] = ClientState{};
            }
        }

        for (std::size_t i = 1; i < fds.size(); ++i) {
            int fd = fds[i].fd;
            if (fds[i].revents & (POLLERR | POLLHUP | POLLNVAL)) {
                removeClient(fd);
                continue;
            }
            if (!(fds[i].revents & POLLIN)) {
                continue;
            }

            std::uint8_t buf[4096];
            ssize_t n = ::recv(fd, buf, sizeof(buf), 0);
            if (n <= 0) {
                removeClient(fd);
                continue;
            }

            ClientState localState;
            {
                std::lock_guard<std::mutex> lock(clientsMutex_);
                auto it = clients_.find(fd);
                if (it == clients_.end()) {
                    continue;
                }
                it->second.buffer.insert(it->second.buffer.end(), buf, buf + n);
                localState = it->second;
            }

            bool keepAlive = true;
            if (!localState.handshakeDone) {
                keepAlive = handleHandshake(fd, localState);
            }
            if (keepAlive && localState.handshakeDone) {
                keepAlive = handleFrames(fd, localState);
            }

            if (!keepAlive) {
                removeClient(fd);
            } else {
                std::lock_guard<std::mutex> lock(clientsMutex_);
                auto it = clients_.find(fd);
                if (it != clients_.end()) {
                    it->second = std::move(localState);
                }
            }
        }
    }
}

bool WebSocketServer::handleHandshake(int fd, ClientState& state) {
    std::string raw(state.buffer.begin(), state.buffer.end());
    std::size_t headerEnd = raw.find("\r\n\r\n");
    if (headerEnd == std::string::npos) {
        return raw.size() < 16384;
    }

    std::string headers = raw.substr(0, headerEnd);
    std::string wsKey = extractHeaderValue(headers, "Sec-WebSocket-Key");
    if (wsKey.empty()) {
        std::string bad = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n";
        sendRaw(fd, bad.data(), bad.size());
        return false;
    }

    auto digest = sha1(wsKey + kWsMagicGuid);
    std::string acceptKey = base64Encode(digest.data(), digest.size());

    std::string response =
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        "Sec-WebSocket-Accept: " + acceptKey + "\r\n\r\n";

    if (!sendRaw(fd, response.data(), response.size())) {
        return false;
    }

    state.handshakeDone = true;
    state.buffer.erase(state.buffer.begin(), state.buffer.begin() + static_cast<std::ptrdiff_t>(headerEnd + 4));

    // Send an immediate snapshot so newly connected or reconnecting clients are synced.
    MarketDepth depth = pipeline_.getMarketDepth(10).get();
    sendFrame(fd, 0x1, JsonCodec::serializeDepthSnapshot(depth, pipeline_.getCommandsProcessed()));

    return true;
}

bool WebSocketServer::handleFrames(int fd, ClientState& state) {
    while (state.buffer.size() >= 2) {
        std::uint8_t b0 = state.buffer[0];
        std::uint8_t b1 = state.buffer[1];
        std::uint8_t opcode = b0 & 0x0F;
        bool masked = (b1 & 0x80) != 0;
        std::uint64_t payloadLen = b1 & 0x7F;
        std::size_t offset = 2;

        if (payloadLen == 126) {
            if (state.buffer.size() < offset + 2) return true;
            payloadLen = (static_cast<std::uint64_t>(state.buffer[offset]) << 8) |
                         static_cast<std::uint64_t>(state.buffer[offset + 1]);
            offset += 2;
        } else if (payloadLen == 127) {
            if (state.buffer.size() < offset + 8) return true;
            payloadLen = 0;
            for (int i = 0; i < 8; ++i) {
                payloadLen = (payloadLen << 8) | static_cast<std::uint64_t>(state.buffer[offset + i]);
            }
            offset += 8;
        }

        std::array<std::uint8_t, 4> maskKey{};
        if (masked) {
            if (state.buffer.size() < offset + 4) return true;
            for (int i = 0; i < 4; ++i) {
                maskKey[i] = state.buffer[offset + i];
            }
            offset += 4;
        }

        if (state.buffer.size() < offset + payloadLen) {
            return true;
        }

        std::string payload(payloadLen, '\0');
        for (std::uint64_t i = 0; i < payloadLen; ++i) {
            std::uint8_t byte = state.buffer[offset + i];
            if (masked) {
                byte ^= maskKey[i % 4];
            }
            payload[i] = static_cast<char>(byte);
        }

        state.buffer.erase(
            state.buffer.begin(),
            state.buffer.begin() + static_cast<std::ptrdiff_t>(offset + payloadLen));

        if (opcode == 0x8) {
            sendFrame(fd, 0x8, "");
            return false;
        }
        if (opcode == 0x9) {
            std::lock_guard<std::mutex> sendLock(sendMutex_);
            if (!sendFrame(fd, 0xA, payload)) return false;
            continue;
        }
        if (opcode == 0x1 && !payload.empty()) {
            std::string reply = handleClientMessage(payload);
            std::lock_guard<std::mutex> sendLock(sendMutex_);
            if (!sendFrame(fd, 0x1, reply)) {
                return false;
            }
        }
    }
    return true;
}

std::string WebSocketServer::handleClientMessage(const std::string& message) {
    ParseResult parsed = JsonCodec::parseClientRequest(message);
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

bool WebSocketServer::sendFrame(int fd, std::uint8_t opcode, const std::string& payload) {
    std::vector<std::uint8_t> frame;
    frame.reserve(payload.size() + 10);
    frame.push_back(static_cast<std::uint8_t>(0x80 | (opcode & 0x0F)));

    std::size_t len = payload.size();
    if (len <= 125) {
        frame.push_back(static_cast<std::uint8_t>(len));
    } else if (len <= 65535) {
        frame.push_back(126);
        frame.push_back(static_cast<std::uint8_t>((len >> 8) & 0xFF));
        frame.push_back(static_cast<std::uint8_t>(len & 0xFF));
    } else {
        frame.push_back(127);
        for (int i = 7; i >= 0; --i) {
            frame.push_back(static_cast<std::uint8_t>((static_cast<std::uint64_t>(len) >> (i * 8)) & 0xFF));
        }
    }

    frame.insert(frame.end(), payload.begin(), payload.end());
    return sendRaw(fd, frame.data(), frame.size());
}

}  // namespace obme
