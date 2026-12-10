# Matching Logic

## Price-Time Priority

- **Bids (Buy orders)**: Ordered highest price first (`std::map<Price, std::list<Order>, std::greater<Price>>`).
- **Asks (Sell orders)**: Ordered lowest price first (`std::map<Price, std::list<Order>, std::less<Price>>`).
- **Time Priority (FIFO)**: Within each price level, orders are stored in a `std::list<Order>`. New resting orders are appended to the back, and incoming orders match against the front (`queue.front()`).

## Order Types

- **Limit Order**:
  - Matches against opposing levels as long as `buyPrice >= bestAsk` (for buys) or `sellPrice <= bestBid` (for sells).
  - Execution occurs at the **resting order's price**.
  - Any unfilled remainder rests on the book at its limit price.
- **Market Order**:
  - Matches immediately against the best available opposing price levels until filled or the opposing book is empty.
  - Any unfilled remainder does **not** rest on the book.

## Cancellation & Modification

- **Cancellation (`cancelOrder`)**: Uses `orderIndex_` (`std::unordered_map<OrderId, OrderLocation>`) to erase the order from its `std::list<Order>` in O(1) time and removes the price level if it becomes empty.
- **Modification (`modifyOrder`)**:
  - **Quantity reduction at the same price**: Updates `remainingQuantity` in place and **preserves** FIFO time priority.
  - **Price change or quantity increase**: **Loses** time priority — the order is removed and re-submitted (retaining its `OrderId`), matching immediately if the new price crosses the spread or resting at the back of the new price level.
