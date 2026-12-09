
import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import {
  createTestUser,
  loginTestAdmin,
} from "../helper/auth";
import {
  createTestMarket,
  createOpenMarket,
} from "../helper/market";

let adminToken: string;

beforeAll(async () => {
  const admin = await loginTestAdmin();
  adminToken = admin.accessToken;
}, 15000);

// ============================================
// Test Helpers
// ============================================

const createFundedUser = async () => {
  const user = await createTestUser();

  const response = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(user.accessToken)
  );

  expect(response.status).toBe(200);

  return user.accessToken;
};

const setupOrderbook = async () => {
  const buyerToken = await createFundedUser();
  const sellerToken = await createFundedUser();

  const market = await createOpenMarket(
    sellerToken,
    adminToken
  );

  const marketId = market.id as string;

  const split = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity: 20 },
    authHeaders(sellerToken)
  );

  expect(split.status).toBe(200);

  return {
    buyerToken,
    sellerToken,
    marketId,
  };
};

const placeOrder = async (
  token: string,
  marketId: string,
  side: "BUY" | "SELL",
  price: number,
  quantity: number,
  stockType: "YES" | "NO" = "YES"
) => {
  const response = await api.post(
    "/api/orders",
    {
      marketId,
      stockType,
      side,
      price,
      quantity,
    },
    authHeaders(token)
  );

  expect(response.status).toBe(201);

  return response.data.data;
};

const getOrderbook = async (
  marketId: string,
  stockType: "YES" | "NO" = "YES"
) => {
  const response = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=${stockType}`
  );

  expect(response.status).toBe(200);

  return response.data.data;
};

const cancelOrder = async (
  token: string,
  orderId: string,
  side: "BUY" | "SELL"
) => {
  const response = await api.post(
    `/api/orders/${orderId}/cancel`,
    { side },
    authHeaders(token)
  );

  expect(response.status).toBe(200);

  return response.data.data;
};

// ============================================
// Orderbook Tests
// ============================================

describe("GET /api/markets/:marketId/orderbook", () => {

  // 1. Empty orderbook

  test("should fetch an empty orderbook without authentication", async () => {
    const user = await createTestUser();

    const market = await createOpenMarket(
      user.accessToken,
      adminToken
    );

    const orderbook = await getOrderbook(market.id);

    expect(orderbook.marketId).toBe(market.id);
    expect(orderbook.orderbookId).toBeDefined();
    expect(orderbook.stockType).toBe("YES");

    expect(orderbook.bids).toEqual([]);
    expect(orderbook.asks).toEqual([]);

    expect(orderbook.bestBid).toBeNull();
    expect(orderbook.bestAsk).toBeNull();
    expect(orderbook.spread).toBeNull();
  }, 30000);


  // 2. Active BUY orders

  test("should return active BUY orders", async () => {
    const { buyerToken, marketId } =
      await setupOrderbook();

    await placeOrder(
      buyerToken, marketId, "BUY", 50, 10
    );

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([
      { price: 50, quantity: 10 },
    ]);

    expect(orderbook.asks).toEqual([]);
    expect(orderbook.bestBid).toBe(50);
    expect(orderbook.bestAsk).toBeNull();
    expect(orderbook.spread).toBeNull();
  }, 30000);


  // 3. Active SELL orders

  test("should return active SELL orders", async () => {
    const { sellerToken, marketId } =
      await setupOrderbook();

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 10
    );

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([]);

    expect(orderbook.asks).toEqual([
      { price: 60, quantity: 10 },
    ]);

    expect(orderbook.bestBid).toBeNull();
    expect(orderbook.bestAsk).toBe(60);
    expect(orderbook.spread).toBeNull();
  }, 30000);


  // 4. Aggregate orders at the same price

  test("should aggregate quantities at the same price level", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    await placeOrder(
      buyerToken, marketId, "BUY", 50, 5
    );

    await placeOrder(
      buyerToken, marketId, "BUY", 50, 8
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 4
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 6
    );

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([
      { price: 50, quantity: 13 },
    ]);

    expect(orderbook.asks).toEqual([
      { price: 60, quantity: 10 },
    ]);
  }, 30000);


  // 5. Price sorting

  test("should sort bids descending and asks ascending", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    // Place bids in random price order
    for (const price of [40, 50, 45]) {
      await placeOrder(
        buyerToken, marketId, "BUY", price, 5
      );
    }

    // Place asks in random price order
    for (const price of [70, 60, 65]) {
      await placeOrder(
        sellerToken, marketId, "SELL", price, 5
      );
    }

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([
      { price: 50, quantity: 5 },
      { price: 45, quantity: 5 },
      { price: 40, quantity: 5 },
    ]);

    expect(orderbook.asks).toEqual([
      { price: 60, quantity: 5 },
      { price: 65, quantity: 5 },
      { price: 70, quantity: 5 },
    ]);
  }, 30000);


  // 6. Best bid, best ask and spread

  test("should calculate best bid, best ask and spread", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    await placeOrder(
      buyerToken, marketId, "BUY", 45, 5
    );

    await placeOrder(
      buyerToken, marketId, "BUY", 55, 5
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 70, 5
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 5
    );

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bestBid).toBe(55);
    expect(orderbook.bestAsk).toBe(60);
    expect(orderbook.spread).toBe(5);
  }, 30000);


  // 7. Partial orders

  test("should return only remaining quantities of partially filled orders", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    // Partial resting SELL order
    await placeOrder(
      sellerToken, marketId, "SELL", 50, 10
    );

    const buy = await placeOrder(
      buyerToken, marketId, "BUY", 60, 4
    );

    expect(buy.status).toBe("FILLED");

    const yesOrderbook = await getOrderbook(
      marketId, "YES"
    );

    expect(yesOrderbook.bids).toEqual([]);

    expect(yesOrderbook.asks).toEqual([
      { price: 50, quantity: 6 },
    ]);

    // Partial resting BUY order
    await placeOrder(
      buyerToken, marketId, "BUY", 60, 10, "NO"
    );

    const sell = await placeOrder(
      sellerToken, marketId, "SELL", 50, 4, "NO"
    );

    expect(sell.status).toBe("FILLED");

    const noOrderbook = await getOrderbook(
      marketId, "NO"
    );

    expect(noOrderbook.asks).toEqual([]);

    expect(noOrderbook.bids).toEqual([
      { price: 60, quantity: 6 },
    ]);
  }, 30000);


  // 8. Exclude FILLED orders

  test("should exclude fully filled orders from the orderbook", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    await placeOrder(
      sellerToken, marketId, "SELL", 50, 10
    );

    const buy = await placeOrder(
      buyerToken, marketId, "BUY", 60, 10
    );

    expect(buy.status).toBe("FILLED");

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([]);
    expect(orderbook.asks).toEqual([]);
    expect(orderbook.bestBid).toBeNull();
    expect(orderbook.bestAsk).toBeNull();
    expect(orderbook.spread).toBeNull();
  }, 30000);


  // 9. Exclude CANCELLED orders

  test("should exclude cancelled orders from aggregated quantities", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    const buy = await placeOrder(
      buyerToken, marketId, "BUY", 50, 5
    );

    await placeOrder(
      buyerToken, marketId, "BUY", 50, 3
    );

    const sell = await placeOrder(
      sellerToken, marketId, "SELL", 60, 5
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 2
    );

    await cancelOrder(
      buyerToken, buy.orderId, "BUY"
    );

    await cancelOrder(
      sellerToken, sell.orderId, "SELL"
    );

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([
      { price: 50, quantity: 3 },
    ]);

    expect(orderbook.asks).toEqual([
      { price: 60, quantity: 2 },
    ]);
  }, 30000);


  // 10. YES/NO isolation

  test("should maintain separate YES and NO orderbooks", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    await placeOrder(
      buyerToken, marketId, "BUY", 40, 5, "YES"
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 5, "YES"
    );

    await placeOrder(
      buyerToken, marketId, "BUY", 30, 3, "NO"
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 70, 8, "NO"
    );

    const yes = await getOrderbook(marketId, "YES");
    const no = await getOrderbook(marketId, "NO");

    expect(yes.stockType).toBe("YES");
    expect(no.stockType).toBe("NO");

    expect(yes.orderbookId).not.toBe(no.orderbookId);

    expect(yes.bids).toEqual([
      { price: 40, quantity: 5 },
    ]);

    expect(yes.asks).toEqual([
      { price: 60, quantity: 5 },
    ]);

    expect(no.bids).toEqual([
      { price: 30, quantity: 3 },
    ]);

    expect(no.asks).toEqual([
      { price: 70, quantity: 8 },
    ]);
  }, 30000);


  // 11. Market isolation

  test("should isolate orderbooks belonging to different markets", async () => {
    const buyerToken = await createFundedUser();

    const marketA = await createOpenMarket(
      buyerToken, adminToken
    );

    const marketB = await createOpenMarket(
      buyerToken, adminToken
    );

    await placeOrder(
      buyerToken, marketA.id, "BUY", 50, 5
    );

    await placeOrder(
      buyerToken, marketB.id, "BUY", 60, 8
    );

    const orderbookA = await getOrderbook(marketA.id);
    const orderbookB = await getOrderbook(marketB.id);

    expect(orderbookA.marketId).toBe(marketA.id);
    expect(orderbookB.marketId).toBe(marketB.id);

    expect(orderbookA.orderbookId).not.toBe(
      orderbookB.orderbookId
    );

    expect(orderbookA.bids).toEqual([
      { price: 50, quantity: 5 },
    ]);

    expect(orderbookB.bids).toEqual([
      { price: 60, quantity: 8 },
    ]);
  }, 30000);


  // 12. Invalid market ID

  test("should reject an invalid market ID", async () => {
    const response = await api.get(
      "/api/markets/invalid-id/orderbook?stockType=YES"
    );

    expect(response.status).toBe(400);
  }, 15000);


  // 13. Invalid stock type

  test("should reject invalid stock types", async () => {
    const user = await createTestUser();

    const market = await createOpenMarket(
      user.accessToken, adminToken
    );

    const invalidTypes = [
      "INVALID",
      "yes",
      "no",
      "BUY",
      "SELL",
      "123",
      "",
    ];

    for (const stockType of invalidTypes) {
      const response = await api.get(
        `/api/markets/${market.id}/orderbook`,
        { params: { stockType } }
      );

      expect(response.status).toBe(400);
    }
  }, 30000);


  // 14. Missing stock type

  test("should reject requests without stockType", async () => {
    const user = await createTestUser();

    const market = await createOpenMarket(
      user.accessToken, adminToken
    );

    const response = await api.get(
      `/api/markets/${market.id}/orderbook`
    );

    expect(response.status).toBe(400);
  }, 30000);


  // 15. Nonexistent market

  test("should return 404 for a nonexistent market", async () => {
    const response = await api.get(
      "/api/markets/000000000000000000000000/orderbook?stockType=YES"
    );

    expect(response.status).toBe(404);
  }, 15000);


  // 16. PENDING market

  test("should not expose orderbooks of PENDING markets", async () => {
    const user = await createTestUser();

    const market = await createTestMarket(
      user.accessToken
    );

    const response = await api.get(
      `/api/markets/${market.id}/orderbook?stockType=YES`
    );

    expect(response.status).toBe(404);
  }, 30000);


  // 17. CLOSED market

  test("should return an empty orderbook for a CLOSED market", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupOrderbook();

    await placeOrder(
      buyerToken, marketId, "BUY", 40, 5
    );

    await placeOrder(
      sellerToken, marketId, "SELL", 60, 5
    );

    const close = await api.patch(
      `/api/markets/${marketId}/close`,
      {},
      authHeaders(adminToken)
    );

    expect(close.status).toBe(200);

    const orderbook = await getOrderbook(marketId);

    expect(orderbook.bids).toEqual([]);
    expect(orderbook.asks).toEqual([]);
    expect(orderbook.bestBid).toBeNull();
    expect(orderbook.bestAsk).toBeNull();
    expect(orderbook.spread).toBeNull();
  }, 30000);


  // 18. RESOLVED market

  test("should return an empty orderbook for a RESOLVED market", async () => {
    const user = await createTestUser();

    const market = await createOpenMarket(
      user.accessToken, adminToken
    );

    const close = await api.patch(
      `/api/markets/${market.id}/close`,
      {},
      authHeaders(adminToken)
    );

    expect(close.status).toBe(200);

    const resolve = await api.patch(
      `/api/markets/${market.id}/resolve`,
      { resolution: "YES" },
      authHeaders(adminToken)
    );

    expect(resolve.status).toBe(200);

    for (const stockType of ["YES", "NO"] as const) {
      const orderbook = await getOrderbook(
        market.id, stockType
      );

      expect(orderbook.bids).toEqual([]);
      expect(orderbook.asks).toEqual([]);
      expect(orderbook.bestBid).toBeNull();
      expect(orderbook.bestAsk).toBeNull();
      expect(orderbook.spread).toBeNull();
    }
  }, 30000);

});
