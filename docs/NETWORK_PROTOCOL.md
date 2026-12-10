# Network Protocol

## Transport

1. **TCP Order-Entry Server** (`127.0.0.1:9001` by default)
   - Framing: newline-delimited JSON (`\n` terminated, `\r\n` tolerated).
   - Each request receives a single-line JSON response.

2. **WebSocket Market-Data & Order Endpoint** (`127.0.0.1:9002` by default)
   - Standard RFC 6455 WebSocket text frames (`opcode = 0x1`).
   - On connect (or reconnect), the server immediately sends a `SNAPSHOT` of the current order book.
   - Real-time engine events (`TRADE`, `ORDER_UPDATE`, `ORDER_CANCELLED`, `ORDER_REJECTED`, `STATS`) are broadcast to all connected clients.
   - Clients may also send any of the JSON request messages below as WebSocket text frames and receive the corresponding ack/reject frame.

---

## Client Requests

### 1. New Order (`NEW_ORDER`)
```json
{"type":"NEW_ORDER","side":"BUY","orderType":"LIMIT","price":10000,"quantity":10}
```
- `side`: `"BUY"` | `"SELL"`
- `orderType`: `"LIMIT"` | `"MARKET"`
- `price`: positive integer tick (required for `LIMIT`, optional/`0` for `MARKET`)
- `quantity`: positive integer

### 2. Cancel Order (`CANCEL_ORDER`)
```json
{"type":"CANCEL_ORDER","orderId":1}
```

### 3. Modify Order (`MODIFY_ORDER`)
```json
{"type":"MODIFY_ORDER","orderId":1,"price":10050,"quantity":8}
```

### 4. Request Snapshot (`SNAPSHOT`)
```json
{"type":"SNAPSHOT"}
```

---

## Server Responses & Broadcasts

### Order Acknowledgement / Rejection
```json
{
  "type": "ORDER_ACK",
  "accepted": true,
  "reason": "",
  "order": {"id":1,"side":"BUY","orderType":"LIMIT","price":10000,"originalQuantity":10,"remainingQuantity":10,"status":"NEW","sequence":1},
  "trades": []
}
```
If rejected by pre-trade risk or validation, `type` is `"ORDER_REJECT"`, `accepted` is `false`, and `reason` explains why.

### Cancel Acknowledgement / Rejection
```json
{"type":"CANCEL_ACK","orderId":1,"accepted":true,"reason":""}
```

### Trade Broadcast (`TRADE`)
```json
{
  "type": "TRADE",
  "sequence": 2,
  "trade": {"id":1,"buyOrderId":1,"sellOrderId":2,"price":10000,"quantity":5,"sequence":2},
  "bids": [{"price":10000,"quantity":5,"orderCount":1}],
  "asks": []
}
```

### Book Snapshot (`SNAPSHOT`)
```json
{
  "type": "SNAPSHOT",
  "sequence": 2,
  "bids": [{"price":10000,"quantity":5,"orderCount":1}],
  "asks": []
}
```

### Engine Statistics (`STATS`)
```json
{"type":"STATS","ordersProcessed":10,"tradesExecuted":3,"activeOrders":4,"queueSize":0,"connectedClients":1}
```

### Error Handling
Malformed JSON, missing required fields, or unknown `type` values return:
```json
{"type":"ERROR","accepted":false,"reason":"<description>"}
```
Disconnected clients are cleaned up safely without affecting the matching engine or other clients.
