#include "JsonCodec.hpp"

#include <cctype>
#include <sstream>

namespace obme {

namespace {

void skipWhitespace(const std::string& s, std::size_t& pos) {
    while (pos < s.size() && std::isspace(static_cast<unsigned char>(s[pos]))) {
        ++pos;
    }
}

bool parseStringToken(const std::string& s, std::size_t& pos, std::string& out) {
    if (pos >= s.size() || s[pos] != '"') {
        return false;
    }
    ++pos;
    out.clear();
    while (pos < s.size()) {
        char c = s[pos++];
        if (c == '"') {
            return true;
        }
        if (c == '\\') {
            if (pos >= s.size()) {
                return false;
            }
            char esc = s[pos++];
            switch (esc) {
                case '"': out.push_back('"'); break;
                case '\\': out.push_back('\\'); break;
                case '/': out.push_back('/'); break;
                case 'n': out.push_back('\n'); break;
                case 'r': out.push_back('\r'); break;
                case 't': out.push_back('\t'); break;
                default: out.push_back(esc); break;
            }
        } else {
            out.push_back(c);
        }
    }
    return false;
}

bool parseFlatJsonObject(
    const std::string& input,
    std::unordered_map<std::string, std::string>& fields,
    std::string& error) {
    std::size_t pos = 0;
    skipWhitespace(input, pos);
    if (pos >= input.size() || input[pos] != '{') {
        error = "Expected JSON object starting with '{'";
        return false;
    }
    ++pos;

    skipWhitespace(input, pos);
    if (pos < input.size() && input[pos] == '}') {
        ++pos;
        skipWhitespace(input, pos);
        if (pos != input.size()) {
            error = "Unexpected trailing characters after JSON object";
            return false;
        }
        return true;
    }

    while (pos < input.size()) {
        skipWhitespace(input, pos);
        std::string key;
        if (!parseStringToken(input, pos, key)) {
            error = "Expected string key in JSON object";
            return false;
        }

        skipWhitespace(input, pos);
        if (pos >= input.size() || input[pos] != ':') {
            error = "Expected ':' after JSON key";
            return false;
        }
        ++pos;
        skipWhitespace(input, pos);

        std::string val;
        if (pos < input.size() && input[pos] == '"') {
            if (!parseStringToken(input, pos, val)) {
                error = "Unterminated string value";
                return false;
            }
        } else {
            std::size_t start = pos;
            while (pos < input.size() && input[pos] != ',' && input[pos] != '}' &&
                   !std::isspace(static_cast<unsigned char>(input[pos]))) {
                ++pos;
            }
            if (pos == start) {
                error = "Empty value for key '" + key + "'";
                return false;
            }
            val = input.substr(start, pos - start);
        }

        fields[key] = val;
        skipWhitespace(input, pos);

        if (pos < input.size() && input[pos] == ',') {
            ++pos;
            continue;
        }
        if (pos < input.size() && input[pos] == '}') {
            ++pos;
            skipWhitespace(input, pos);
            if (pos != input.size()) {
                error = "Unexpected trailing characters after JSON object";
                return false;
            }
            return true;
        }
        error = "Expected ',' or '}' in JSON object";
        return false;
    }

    error = "Unterminated JSON object";
    return false;
}

bool parseInt64(const std::string& s, std::int64_t& out) {
    try {
        std::size_t idx = 0;
        long long v = std::stoll(s, &idx, 10);
        if (idx != s.size()) {
            return false;
        }
        out = static_cast<std::int64_t>(v);
        return true;
    } catch (...) {
        return false;
    }
}

bool parseUint64(const std::string& s, std::uint64_t& out) {
    try {
        if (s.empty() || s[0] == '-') {
            return false;
        }
        std::size_t idx = 0;
        unsigned long long v = std::stoull(s, &idx, 10);
        if (idx != s.size()) {
            return false;
        }
        out = static_cast<std::uint64_t>(v);
        return true;
    } catch (...) {
        return false;
    }
}

void appendDepthLevels(std::ostringstream& oss, const std::vector<PriceLevelSummary>& levels) {
    oss << "[";
    for (std::size_t i = 0; i < levels.size(); ++i) {
        if (i > 0) oss << ",";
        oss << "{\"price\":" << levels[i].price
            << ",\"quantity\":" << levels[i].totalQuantity
            << ",\"orderCount\":" << levels[i].orderCount << "}";
    }
    oss << "]";
}

void appendOrderJson(std::ostringstream& oss, const Order& o) {
    oss << "{\"id\":" << o.id
        << ",\"side\":\"" << toString(o.side) << "\""
        << ",\"orderType\":\"" << toString(o.type) << "\""
        << ",\"price\":" << o.price
        << ",\"originalQuantity\":" << o.originalQuantity
        << ",\"remainingQuantity\":" << o.remainingQuantity
        << ",\"status\":\"" << toString(o.status) << "\""
        << ",\"sequence\":" << o.sequence << "}";
}

void appendTradeJson(std::ostringstream& oss, const Trade& t) {
    oss << "{\"id\":" << t.id
        << ",\"buyOrderId\":" << t.buyOrderId
        << ",\"sellOrderId\":" << t.sellOrderId
        << ",\"price\":" << t.price
        << ",\"quantity\":" << t.quantity
        << ",\"sequence\":" << t.sequence << "}";
}

}  // namespace

std::string JsonCodec::escapeString(const std::string& input) {
    std::string out;
    out.reserve(input.size());
    for (char c : input) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out.push_back(c); break;
        }
    }
    return out;
}

ParseResult JsonCodec::parseClientRequest(const std::string& jsonLine) {
    std::unordered_map<std::string, std::string> fields;
    std::string error;
    if (!parseFlatJsonObject(jsonLine, fields, error)) {
        return {false, error, {}};
    }

    auto typeIt = fields.find("type");
    if (typeIt == fields.end() || typeIt->second.empty()) {
        return {false, "Missing required field 'type'", {}};
    }

    ClientRequest req;
    req.type = typeIt->second;

    if (req.type == "NEW_ORDER") {
        auto sideIt = fields.find("side");
        auto orderTypeIt = fields.find("orderType");
        auto qtyIt = fields.find("quantity");
        if (sideIt == fields.end() || orderTypeIt == fields.end() || qtyIt == fields.end()) {
            return {false, "NEW_ORDER requires 'side', 'orderType', and 'quantity'", {}};
        }

        if (sideIt->second == "BUY") {
            req.side = OrderSide::Buy;
        } else if (sideIt->second == "SELL") {
            req.side = OrderSide::Sell;
        } else {
            return {false, "Invalid 'side' (expected BUY or SELL)", {}};
        }

        if (orderTypeIt->second == "LIMIT") {
            req.orderType = OrderType::Limit;
        } else if (orderTypeIt->second == "MARKET") {
            req.orderType = OrderType::Market;
        } else {
            return {false, "Invalid 'orderType' (expected LIMIT or MARKET)", {}};
        }

        if (!parseInt64(qtyIt->second, req.quantity)) {
            return {false, "Invalid integer 'quantity'", {}};
        }

        if (req.orderType == OrderType::Limit) {
            auto priceIt = fields.find("price");
            if (priceIt == fields.end() || !parseInt64(priceIt->second, req.price)) {
                return {false, "LIMIT order requires valid integer 'price'", {}};
            }
        } else if (auto priceIt = fields.find("price"); priceIt != fields.end()) {
            if (!parseInt64(priceIt->second, req.price)) {
                return {false, "Invalid integer 'price'", {}};
            }
        }

        return {true, "", req};
    }

    if (req.type == "CANCEL_ORDER") {
        auto idIt = fields.find("orderId");
        if (idIt == fields.end() || !parseUint64(idIt->second, req.orderId)) {
            return {false, "CANCEL_ORDER requires valid 'orderId'", {}};
        }
        return {true, "", req};
    }

    if (req.type == "MODIFY_ORDER") {
        auto idIt = fields.find("orderId");
        auto priceIt = fields.find("price");
        auto qtyIt = fields.find("quantity");
        if (idIt == fields.end() || priceIt == fields.end() || qtyIt == fields.end()) {
            return {false, "MODIFY_ORDER requires 'orderId', 'price', and 'quantity'", {}};
        }
        if (!parseUint64(idIt->second, req.orderId) ||
            !parseInt64(priceIt->second, req.price) ||
            !parseInt64(qtyIt->second, req.quantity)) {
            return {false, "Invalid numeric field in MODIFY_ORDER", {}};
        }
        return {true, "", req};
    }

    if (req.type == "SNAPSHOT") {
        return {true, "", req};
    }

    return {false, "Unknown request type: " + req.type, {}};
}

std::string JsonCodec::serializeOrderAck(const OrderResult& result) {
    std::ostringstream oss;
    oss << "{\"type\":\"" << (result.accepted ? "ORDER_ACK" : "ORDER_REJECT") << "\""
        << ",\"accepted\":" << (result.accepted ? "true" : "false")
        << ",\"reason\":\"" << escapeString(result.rejectReason) << "\""
        << ",\"order\":";
    appendOrderJson(oss, result.order);
    oss << ",\"trades\":[";
    for (std::size_t i = 0; i < result.trades.size(); ++i) {
        if (i > 0) oss << ",";
        appendTradeJson(oss, result.trades[i]);
    }
    oss << "]}";
    return oss.str();
}

std::string JsonCodec::serializeCancelAck(OrderId id, bool cancelled) {
    std::ostringstream oss;
    oss << "{\"type\":\"" << (cancelled ? "CANCEL_ACK" : "CANCEL_REJECT") << "\""
        << ",\"orderId\":" << id
        << ",\"accepted\":" << (cancelled ? "true" : "false")
        << ",\"reason\":\"" << (cancelled ? "" : "Order not found") << "\"}";
    return oss.str();
}

std::string JsonCodec::serializeError(const std::string& message) {
    return "{\"type\":\"ERROR\",\"accepted\":false,\"reason\":\"" + escapeString(message) + "\"}";
}

std::string JsonCodec::serializeMarketDataEvent(const MarketDataEvent& event) {
    std::ostringstream oss;
    switch (event.type) {
        case MarketDataEventType::OrderAccepted:
            oss << "{\"type\":\"ORDER_UPDATE\",\"sequence\":" << event.sequence;
            if (event.order) {
                oss << ",\"order\":";
                appendOrderJson(oss, *event.order);
            }
            oss << ",\"bids\":";
            appendDepthLevels(oss, event.depth.bids);
            oss << ",\"asks\":";
            appendDepthLevels(oss, event.depth.asks);
            oss << "}";
            break;
        case MarketDataEventType::OrderRejected:
            oss << "{\"type\":\"ORDER_REJECTED\",\"sequence\":" << event.sequence
                << ",\"reason\":\"" << escapeString(event.reason) << "\"";
            if (event.order) {
                oss << ",\"order\":";
                appendOrderJson(oss, *event.order);
            }
            oss << "}";
            break;
        case MarketDataEventType::OrderCancelled:
            oss << "{\"type\":\"ORDER_CANCELLED\",\"sequence\":" << event.sequence
                << ",\"orderId\":" << event.cancelledOrderId.value_or(0)
                << ",\"bids\":";
            appendDepthLevels(oss, event.depth.bids);
            oss << ",\"asks\":";
            appendDepthLevels(oss, event.depth.asks);
            oss << "}";
            break;
        case MarketDataEventType::TradeExecuted:
            oss << "{\"type\":\"TRADE\",\"sequence\":" << event.sequence;
            if (event.trade) {
                oss << ",\"trade\":";
                appendTradeJson(oss, *event.trade);
            }
            oss << ",\"bids\":";
            appendDepthLevels(oss, event.depth.bids);
            oss << ",\"asks\":";
            appendDepthLevels(oss, event.depth.asks);
            oss << "}";
            break;
        case MarketDataEventType::DepthSnapshot:
            return serializeDepthSnapshot(event.depth, event.sequence);
    }
    return oss.str();
}

std::string JsonCodec::serializeDepthSnapshot(const MarketDepth& depth, std::uint64_t sequence) {
    std::ostringstream oss;
    oss << "{\"type\":\"SNAPSHOT\",\"sequence\":" << sequence
        << ",\"bids\":";
    appendDepthLevels(oss, depth.bids);
    oss << ",\"asks\":";
    appendDepthLevels(oss, depth.asks);
    oss << "}";
    return oss.str();
}

std::string JsonCodec::serializeStats(const EngineStats& stats) {
    std::ostringstream oss;
    oss << "{\"type\":\"STATS\""
        << ",\"ordersProcessed\":" << stats.ordersProcessed
        << ",\"tradesExecuted\":" << stats.tradesExecuted
        << ",\"activeOrders\":" << stats.activeOrders
        << ",\"queueSize\":" << stats.queueSize
        << ",\"connectedClients\":" << stats.connectedClients << "}";
    return oss.str();
}

}  // namespace obme
