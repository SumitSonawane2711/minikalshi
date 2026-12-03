# Mini Kalshi: Project Context & Development Handoff

## 1. Project Goal

Build a simplified Kalshi-like prediction market backend from scratch.

The goal is to understand and practice:

- Backend architecture
- MongoDB schema design and relationships
- REST API development
- Orderbook and matching engine
- Wallet and stock balance management
- Split, merge, and settlement
- Unit and integration testing

**Important:** This is a learning project using demo INR balances, not real money.

## 2. Technology Stack (Finalized)

| Layer | Technology |
|---|---|
| Runtime | Bun |
| Backend | Express.js |
| Language | TypeScript |
| Database | MongoDB |
| Testing | Jest |
| API Style | REST |
| Currency | Demo INR |

Do not introduce additional frameworks, databases, payment gateways, or third-party services without discussion.

MongoDB driver/ODM, authentication mechanism, and project folder structure are not finalized yet.

## 3. Core Business Rules (Finalized)

### Contract Pricing

- Each winning contract pays ₹1.
- ₹1 = 100 paise.
- YES and NO are the two outcomes.
- Losing contracts pay ₹0.
- Prices are determined by orders, not by the market creator.
- A new market has no last traded price (`null`).
- For implementation, use integer paise internally to avoid floating-point errors.

### User Roles

Only two roles:

- `USER`
- `ADMIN`

A USER can:

- Create markets
- Split and merge contracts
- Buy and sell YES/NO
- Cancel pending orders
- View portfolio and balances
- Claim winning contracts

An ADMIN can:

- Approve or reject markets
- Resolve markets
- Emergency-close markets

Market Creator and Market Maker are not separate database roles.

A market creator can also trade in their own market, but cannot approve or resolve it.

## 4. Market Lifecycle (Finalized)

```text
USER CREATES MARKET
        |
        v
     PENDING
      /   \
 APPROVE  REJECT
    |       |
    v       v
   OPEN   REJECTED
    |
    | tradingEndsAt reached
    v
  CLOSED
    |
    | Admin declares YES/NO
    v
 RESOLVED
    |
    v
 USERS CLAIM WINNINGS
```

Rules:

- Admin approval is mandatory.
- Trading is allowed only in OPEN markets.
- Markets close automatically at `tradingEndsAt`.
- Admin can emergency-close a market.
- Pending orders are cancelled when a market closes.
- Locked money and stocks from cancelled orders are released.
- Only Admin can resolve a CLOSED market.
- Users manually claim winning contracts.

## 5. Onramp (Finalized)

- User can add demo INR using an API.
- No payment gateway.
- Amount increases `rsBalance`.
- Every onramp is recorded in `tx_logs`.

## 6. Split (Finalized)

Any USER can split in an OPEN market.

Example:

```text
User splits ₹100
       |
       v
100 YES + 100 NO
```

Rules:

- ₹1 creates 1 YES + 1 NO.
- Sufficient wallet balance is required.
- Split amount is reserved as market collateral.
- `totalIssued` increases by the number of pairs.
- Split is recorded in `tx_logs`.
- Any user can split, not just the first market maker.

The split collateral is separate from the user's pending-order locked balance.

## 7. Orderbook & Matching Engine (Finalized)

Keep the first implementation simple.

- Limit orders only.
- YES buyer matches YES seller.
- NO buyer matches NO seller.
- No direct YES buyer + NO buyer matching.
- Price priority followed by FIFO.
- Partial fills supported.
- Pending orders can be cancelled.
- Matching occurs only when a compatible order exists.

Example:

```text
Seller: 100 YES @ ₹0.60
Buyer:   40 YES @ ₹0.60

Result:
40 YES transferred
₹24 transferred
60 YES remain on seller's order
```

Order rules:

- Buy price must be greater than or equal to sell price.
- Existing resting order price determines execution price.
- A buy order locks its maximum required INR.
- A sell order locks its required stock quantity.
- Partial fills update remaining locked amounts.
- Completed orders release any unused locked funds.

## 8. Balance Management (Finalized)

Two balance systems:

**Money balance**

- `rsBalance`: Available INR
- `lockedRsBalance`: INR reserved for pending buy orders

**Stock balance**

- `qty`: Total owned YES/NO contracts
- `lockedBalance`: Contracts reserved for pending sell orders

Available stock:

```text
availableQty = qty - lockedBalance
```

All balance changes must be consistent and protected against double spending.

## 9. Merge (Finalized)

Any USER can merge equal YES and NO quantities in an OPEN market.

```text
10 YES + 10 NO
       |
      MERGE
       |
      ₹10
```

Rules:

- Contracts must belong to the same market.
- Only unlocked contracts can be merged.
- ₹1 is returned per merged pair.
- Merged contracts are removed.
- `totalIssued` decreases.
- Transaction recorded in `tx_logs`.

## 10. Market Resolution & Claim (Finalized)

- Admin declares YES or NO as the winning outcome.
- Market becomes RESOLVED.
- User manually calls the claim API.
- Each winning contract pays ₹1.
- Claimed contracts are consumed.
- Double claiming is prohibited.
- Claim recorded in `tx_logs`.

Example:

```text
User owns 100 YES
Market resolves YES
User claims ₹100
```

## 11. MongoDB Collections

The course originally proposed these eight collections. We discussed updated schemas, but they still require field-by-field implementation review.

### users

```ts
{
  _id: ObjectId,
  email: string,
  password: string,
  role: "USER" | "ADMIN",
  rsBalance: number,
  lockedRsBalance: number,
  createdAt: Date,
  updatedAt: Date
}
```

### markets

```ts
{
  _id: ObjectId,
  creatorId: ObjectId,
  title: string,
  totalIssued: number,
  status: "PENDING" | "OPEN" | "CLOSED" | "RESOLVED" | "REJECTED",
  tradingEndsAt: Date,
  resolution: "YES" | "NO" | null,
  createdAt: Date,
  updatedAt: Date
}
```

### orderbooks

```ts
{
  _id: ObjectId,
  marketId: ObjectId,
  type: "YES" | "NO",
  createdAt: Date
}
```

Each market has one YES orderbook and one NO orderbook.

### stockBalances

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  marketId: ObjectId,
  type: "YES" | "NO",
  qty: number,
  lockedBalance: number
}
```

### bids

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  stockType: "YES" | "NO",
  price: number,
  qty: number,
  filledQty: number,
  status: "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED",
  createdAt: Date
}
```

### asks

Same structure as bids.

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  stockType: "YES" | "NO",
  price: number,
  qty: number,
  filledQty: number,
  status: "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED",
  createdAt: Date
}
```

### fills

Executed trade history.

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  price: number,
  qty: number,
  type: "BUY" | "SELL",
  isMaker: boolean,
  createdAt: Date
}
```

Our discussed model creates a buyer-side and seller-side fill record for each matched trade.

### tx_logs

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  marketId: ObjectId | null,
  type: "ONRAMP" | "OFFRAMP" | "SPLIT" | "MERGE" | "CLAIM",
  amount: number,
  qty: number | null,
  createdAt: Date
}
```

### Schema Notes

- All money fields should be stored as integer paise in the actual implementation. The above field names came from the original proposal.
- `qty` is the original order quantity.
- `filledQty` is the executed quantity.
- Remaining order quantity = `qty - filledQty`.
- `fills` stores executed trades.
- `stockBalances` stores current holdings.
- `tx_logs` stores wallet and split/merge/claim operations.
- `totalIssued` counts outstanding YES/NO pairs, not total YES plus NO contracts.
- Use MongoDB transactions for operations that update multiple financial or stock records.

## 12. API Endpoints

**REST-style API structure has been finalized (Option B).**

The following paths are proposed for detailed API design. Exact paths, request bodies, responses, and status codes have not yet been finalized.

### Authentication

```http
POST /api/auth/signup
POST /api/auth/signin
```

### Markets

```http
POST /api/markets
GET  /api/markets
GET  /api/markets/:marketId
```

### Admin

```http
POST /api/admin/markets/:marketId/approve
POST /api/admin/markets/:marketId/reject
POST /api/admin/markets/:marketId/resolve
```

An emergency-close endpoint still needs to be specified.

### Wallet

```http
POST /api/wallet/onramp
GET  /api/wallet/balance
GET  /api/wallet/transactions
```

Offramp is mentioned in the original requirements but its behavior and endpoint are not finalized.

### Split & Merge

```http
POST /api/markets/:marketId/split
POST /api/markets/:marketId/merge
```

### Trading

```http
POST /api/orders
POST /api/orders/:orderId/cancel
GET  /api/markets/:marketId/orderbook
GET  /api/fills
```

### Portfolio

```http
GET /api/portfolio
```

### Claim

```http
POST /api/markets/:marketId/claim
```

## 13. Decisions Still Open

Do not silently decide these during coding:

1. Authentication method and session/token handling.
2. MongoDB driver versus Mongoose.
3. Exact schema field names, indexes, validation, and constraints.
4. Detailed request/response contracts and HTTP error codes.
5. Automatic market closing mechanism.
6. Emergency-close behavior and API.
7. Offramp behavior.
8. Treatment of any open orders during exceptional failures.
9. Exact `fills` linkage to orders and matched trades.
10. Claim accounting and handling of losing contracts.
11. Portfolio response structure.
12. Tests and backend folder organization.

Discuss each when relevant, without expanding the MVP scope.

## 14. Strict Development Instructions

Follow these instructions throughout development:

1. Do not add unplanned features.
2. Do not change finalized business rules without asking.
3. Keep the same eight collections unless a change is justified and approved.
4. Do not introduce payment gateways or external services.
5. Keep implementation simple and understandable.
6. Explain important backend logic in Hinglish.
7. Keep all code, comments, filenames, and repository documentation in English.
8. Write short, clear explanations.
9. Use TypeScript, Bun, Express.js, MongoDB, and Jest.
10. Include meaningful tests for important business logic.
11. Discuss one major decision at a time.
12. Do not generate the entire backend at once.
13. Prioritize correctness of balances, holdings, and settlement.
14. Ask before making new architecture or product decisions.

## 15. Next Chat Starting Point

We have completed the requirements discussion and selected REST-style API design.

**Next task:**

Start detailed REST API design, one module at a time.

For each API, discuss:

- Endpoint and HTTP method
- Authentication and permissions
- Request body and validation
- Response structure
- Database operations
- Error scenarios
- Tests

Start with the Authentication module.

Do not begin coding until the relevant API contract is agreed upon.
# Mini Kalshi: Project Context & Development Handoff

## 1. Project Goal

Build a simplified Kalshi-like prediction market backend from scratch.

The goal is to understand and practice:

- Backend architecture
- MongoDB schema design and relationships
- REST API development
- Orderbook and matching engine
- Wallet and stock balance management
- Split, merge, and settlement
- Unit and integration testing

**Important:** This is a learning project using demo INR balances, not real money.

## 2. Technology Stack (Finalized)

| Layer | Technology |
|---|---|
| Runtime | Bun |
| Backend | Express.js |
| Language | TypeScript |
| Database | MongoDB |
| Testing | Jest |
| API Style | REST |
| Currency | Demo INR |

Do not introduce additional frameworks, databases, payment gateways, or third-party services without discussion.

MongoDB driver/ODM, authentication mechanism, and project folder structure are not finalized yet.

## 3. Core Business Rules (Finalized)

### Contract Pricing

- Each winning contract pays ₹1.
- ₹1 = 100 paise.
- YES and NO are the two outcomes.
- Losing contracts pay ₹0.
- Prices are determined by orders, not by the market creator.
- A new market has no last traded price (`null`).
- For implementation, use integer paise internally to avoid floating-point errors.

### User Roles

Only two roles:

- `USER`
- `ADMIN`

A USER can:

- Create markets
- Split and merge contracts
- Buy and sell YES/NO
- Cancel pending orders
- View portfolio and balances
- Claim winning contracts

An ADMIN can:

- Approve or reject markets
- Resolve markets
- Emergency-close markets

Market Creator and Market Maker are not separate database roles.

A market creator can also trade in their own market, but cannot approve or resolve it.

## 4. Market Lifecycle (Finalized)

```text
USER CREATES MARKET
        |
        v
     PENDING
      /   \
 APPROVE  REJECT
    |       |
    v       v
   OPEN   REJECTED
    |
    | tradingEndsAt reached
    v
  CLOSED
    |
    | Admin declares YES/NO
    v
 RESOLVED
    |
    v
 USERS CLAIM WINNINGS
```

Rules:

- Admin approval is mandatory.
- Trading is allowed only in OPEN markets.
- Markets close automatically at `tradingEndsAt`.
- Admin can emergency-close a market.
- Pending orders are cancelled when a market closes.
- Locked money and stocks from cancelled orders are released.
- Only Admin can resolve a CLOSED market.
- Users manually claim winning contracts.

## 5. Onramp (Finalized)

- User can add demo INR using an API.
- No payment gateway.
- Amount increases `rsBalance`.
- Every onramp is recorded in `tx_logs`.

## 6. Split (Finalized)

Any USER can split in an OPEN market.

Example:

```text
User splits ₹100
       |
       v
100 YES + 100 NO
```

Rules:

- ₹1 creates 1 YES + 1 NO.
- Sufficient wallet balance is required.
- Split amount is reserved as market collateral.
- `totalIssued` increases by the number of pairs.
- Split is recorded in `tx_logs`.
- Any user can split, not just the first market maker.

The split collateral is separate from the user's pending-order locked balance.

## 7. Orderbook & Matching Engine (Finalized)

Keep the first implementation simple.

- Limit orders only.
- YES buyer matches YES seller.
- NO buyer matches NO seller.
- No direct YES buyer + NO buyer matching.
- Price priority followed by FIFO.
- Partial fills supported.
- Pending orders can be cancelled.
- Matching occurs only when a compatible order exists.

Example:

```text
Seller: 100 YES @ ₹0.60
Buyer:   40 YES @ ₹0.60

Result:
40 YES transferred
₹24 transferred
60 YES remain on seller's order
```

Order rules:

- Buy price must be greater than or equal to sell price.
- Existing resting order price determines execution price.
- A buy order locks its maximum required INR.
- A sell order locks its required stock quantity.
- Partial fills update remaining locked amounts.
- Completed orders release any unused locked funds.

## 8. Balance Management (Finalized)

Two balance systems:

**Money balance**

- `rsBalance`: Available INR
- `lockedRsBalance`: INR reserved for pending buy orders

**Stock balance**

- `qty`: Total owned YES/NO contracts
- `lockedBalance`: Contracts reserved for pending sell orders

Available stock:

```text
availableQty = qty - lockedBalance
```

All balance changes must be consistent and protected against double spending.

## 9. Merge (Finalized)

Any USER can merge equal YES and NO quantities in an OPEN market.

```text
10 YES + 10 NO
       |
      MERGE
       |
      ₹10
```

Rules:

- Contracts must belong to the same market.
- Only unlocked contracts can be merged.
- ₹1 is returned per merged pair.
- Merged contracts are removed.
- `totalIssued` decreases.
- Transaction recorded in `tx_logs`.

## 10. Market Resolution & Claim (Finalized)

- Admin declares YES or NO as the winning outcome.
- Market becomes RESOLVED.
- User manually calls the claim API.
- Each winning contract pays ₹1.
- Claimed contracts are consumed.
- Double claiming is prohibited.
- Claim recorded in `tx_logs`.

Example:

```text
User owns 100 YES
Market resolves YES
User claims ₹100
```

## 11. MongoDB Collections

The course originally proposed these eight collections. We discussed updated schemas, but they still require field-by-field implementation review.

### users

```ts
{
  _id: ObjectId,
  email: string,
  password: string,
  role: "USER" | "ADMIN",
  rsBalance: number,
  lockedRsBalance: number,
  createdAt: Date,
  updatedAt: Date
}
```

### markets

```ts
{
  _id: ObjectId,
  creatorId: ObjectId,
  title: string,
  totalIssued: number,
  status: "PENDING" | "OPEN" | "CLOSED" | "RESOLVED" | "REJECTED",
  tradingEndsAt: Date,
  resolution: "YES" | "NO" | null,
  createdAt: Date,
  updatedAt: Date
}
```

### orderbooks

```ts
{
  _id: ObjectId,
  marketId: ObjectId,
  type: "YES" | "NO",
  createdAt: Date
}
```

Each market has one YES orderbook and one NO orderbook.

### stockBalances

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  marketId: ObjectId,
  type: "YES" | "NO",
  qty: number,
  lockedBalance: number
}
```

### bids

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  stockType: "YES" | "NO",
  price: number,
  qty: number,
  filledQty: number,
  status: "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED",
  createdAt: Date
}
```

### asks

Same structure as bids.

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  stockType: "YES" | "NO",
  price: number,
  qty: number,
  filledQty: number,
  status: "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED",
  createdAt: Date
}
```

### fills

Executed trade history.

```ts
{
  _id: ObjectId,
  orderbookId: ObjectId,
  userId: ObjectId,
  price: number,
  qty: number,
  type: "BUY" | "SELL",
  isMaker: boolean,
  createdAt: Date
}
```

Our discussed model creates a buyer-side and seller-side fill record for each matched trade.

### tx_logs

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  marketId: ObjectId | null,
  type: "ONRAMP" | "OFFRAMP" | "SPLIT" | "MERGE" | "CLAIM",
  amount: number,
  qty: number | null,
  createdAt: Date
}
```

### Schema Notes

- All money fields should be stored as integer paise in the actual implementation. The above field names came from the original proposal.
- `qty` is the original order quantity.
- `filledQty` is the executed quantity.
- Remaining order quantity = `qty - filledQty`.
- `fills` stores executed trades.
- `stockBalances` stores current holdings.
- `tx_logs` stores wallet and split/merge/claim operations.
- `totalIssued` counts outstanding YES/NO pairs, not total YES plus NO contracts.
- Use MongoDB transactions for operations that update multiple financial or stock records.

## 12. API Endpoints

**REST-style API structure has been finalized (Option B).**

The following paths are proposed for detailed API design. Exact paths, request bodies, responses, and status codes have not yet been finalized.

### Authentication

```http
POST /api/auth/signup
POST /api/auth/signin
```

### Markets

```http
POST /api/markets
GET  /api/markets
GET  /api/markets/:marketId
```

### Admin

```http
POST /api/admin/markets/:marketId/approve
POST /api/admin/markets/:marketId/reject
POST /api/admin/markets/:marketId/resolve
```

An emergency-close endpoint still needs to be specified.

### Wallet

```http
POST /api/wallet/onramp
GET  /api/wallet/balance
GET  /api/wallet/transactions
```

Offramp is mentioned in the original requirements but its behavior and endpoint are not finalized.

### Split & Merge

```http
POST /api/markets/:marketId/split
POST /api/markets/:marketId/merge
```

### Trading

```http
POST /api/orders
POST /api/orders/:orderId/cancel
GET  /api/markets/:marketId/orderbook
GET  /api/fills
```

### Portfolio

```http
GET /api/portfolio
```

### Claim

```http
POST /api/markets/:marketId/claim
```

## 13. Decisions Still Open

Do not silently decide these during coding:

1. Authentication method and session/token handling.
2. MongoDB driver versus Mongoose.
3. Exact schema field names, indexes, validation, and constraints.
4. Detailed request/response contracts and HTTP error codes.
5. Automatic market closing mechanism.
6. Emergency-close behavior and API.
7. Offramp behavior.
8. Treatment of any open orders during exceptional failures.
9. Exact `fills` linkage to orders and matched trades.
10. Claim accounting and handling of losing contracts.
11. Portfolio response structure.
12. Tests and backend folder organization.

Discuss each when relevant, without expanding the MVP scope.

## 14. Strict Development Instructions

Follow these instructions throughout development:

1. Do not add unplanned features.
2. Do not change finalized business rules without asking.
3. Keep the same eight collections unless a change is justified and approved.
4. Do not introduce payment gateways or external services.
5. Keep implementation simple and understandable.
6. Explain important backend logic in Hinglish.
7. Keep all code, comments, filenames, and repository documentation in English.
8. Write short, clear explanations.
9. Use TypeScript, Bun, Express.js, MongoDB, and Jest.
10. Include meaningful tests for important business logic.
11. Discuss one major decision at a time.
12. Do not generate the entire backend at once.
13. Prioritize correctness of balances, holdings, and settlement.
14. Ask before making new architecture or product decisions.

## 15. Next Chat Starting Point

We have completed the requirements discussion and selected REST-style API design.

**Next task:**

Start detailed REST API design, one module at a time.

For each API, discuss:

- Endpoint and HTTP method
- Authentication and permissions
- Request body and validation
- Response structure
- Database operations
- Error scenarios
- Tests

Start with the Authentication module.

Do not begin coding until the relevant API contract is agreed upon.
