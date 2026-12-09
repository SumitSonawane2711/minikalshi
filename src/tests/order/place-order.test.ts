import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import {
  createTestUser,
  loginTestAdmin,
} from "../helper/auth";
import {
  createTestMarket,
  createOpenMarket,
  createClosedMarket,
} from "../helper/market";

let adminToken: string;

beforeAll(async () => {
  const admin = await loginTestAdmin();
  adminToken = admin.accessToken;
}, 15000);

const setupOrder = async (fundWallet = true) => {
  const user = await createTestUser();
  const token = user.accessToken;

  const market = await createOpenMarket(token, adminToken);

  if (fundWallet) {
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(token)
    );

    expect(response.status).toBe(200);
  }

  return {
    token,
    marketId: market.id as string,
  };
};

const getOrderInput = (marketId: string) => ({
  marketId,
  stockType: "YES",
  side: "BUY",
  price: 60,
  quantity: 10,
});

describe("POST /api/orders", () => {
  test("should place a BUY order and lock wallet balance", async () => {
    const { token, marketId } = await setupOrder();

    const response = await api.post(
      "/api/orders",
      getOrderInput(marketId),
      authHeaders(token)
    );

    expect(response.status).toBe(201);

    const order = response.data.data;

    expect(order.orderId).toBeDefined();
    expect(order.marketId).toBe(marketId);
    expect(order.side).toBe("BUY");
    expect(order.stockType).toBe("YES");
    expect(order.price).toBe(60);
    expect(order.quantity).toBe(10);
    expect(order.filledQty).toBe(0);
    expect(order.remainingQty).toBe(10);
    expect(order.status).toBe("OPEN");

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9400);
    expect(wallet.data.wallet.lockedBalance).toBe(600);
  }, 30000);

  test("should place a SELL order and lock stock quantity", async () => {
    const { token, marketId } = await setupOrder();

    const split = await api.post(
      `/api/markets/${marketId}/split`,
      { quantity: 10 },
      authHeaders(token)
    );

    expect(split.status).toBe(200);

    const response = await api.post(
      "/api/orders",
      {
        ...getOrderInput(marketId),
        side: "SELL",
        quantity: 5,
      },
      authHeaders(token)
    );

    expect(response.status).toBe(201);

    const order = response.data.data;

    expect(order.side).toBe("SELL");
    expect(order.quantity).toBe(5);
    expect(order.filledQty).toBe(0);
    expect(order.remainingQty).toBe(5);
    expect(order.status).toBe("OPEN");

    const portfolio = await api.get(
      "/api/portfolio",
      authHeaders(token)
    );

    expect(portfolio.status).toBe(200);

    const position = portfolio.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );

    expect(position).toBeDefined();

    expect(position.YES.quantity).toBe(10);
    expect(position.YES.lockedQuantity).toBe(5);
    expect(position.YES.availableQuantity).toBe(5);

    expect(position.NO.quantity).toBe(10);
    expect(position.NO.lockedQuantity).toBe(0);
    expect(position.NO.availableQuantity).toBe(10);
  }, 30000);

  test("should reject BUY order with insufficient wallet balance", async () => {
    const { token, marketId } = await setupOrder(false);

    const response = await api.post(
      "/api/orders",
      getOrderInput(marketId),
      authHeaders(token)
    );

    expect(response.status).toBe(409);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(0);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);

  test("should reject SELL order with insufficient contracts", async () => {
    const { token, marketId } = await setupOrder();

    const response = await api.post(
      "/api/orders",
      {
        ...getOrderInput(marketId),
        side: "SELL",
      },
      authHeaders(token)
    );

    expect(response.status).toBe(409);
  }, 30000);

  test("should reject invalid market ID", async () => {
    const user = await createTestUser();

    const response = await api.post(
      "/api/orders",
      getOrderInput("invalid-id"),
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(400);
  }, 15000);

  test("should reject invalid stock type", async () => {
    const { token, marketId } = await setupOrder();

    const response = await api.post(
      "/api/orders",
      {
        ...getOrderInput(marketId),
        stockType: "INVALID",
      },
      authHeaders(token)
    );

    expect(response.status).toBe(400);
  }, 30000);

  test("should reject invalid order side", async () => {
    const { token, marketId } = await setupOrder();

    const response = await api.post(
      "/api/orders",
      {
        ...getOrderInput(marketId),
        side: "INVALID",
      },
      authHeaders(token)
    );

    expect(response.status).toBe(400);
  }, 30000);

  test("should reject invalid prices", async () => {
    const { token, marketId } = await setupOrder();

    for (const price of [0, -1, 100, 50.5, "60"]) {
      const response = await api.post(
        "/api/orders",
        {
          ...getOrderInput(marketId),
          price,
        },
        authHeaders(token)
      );

      expect(response.status).toBe(400);
    }
  }, 30000);

  test("should reject invalid quantities", async () => {
    const { token, marketId } = await setupOrder();

    for (const quantity of [0, -1, 1.5, "10"]) {
      const response = await api.post(
        "/api/orders",
        {
          ...getOrderInput(marketId),
          quantity,
        },
        authHeaders(token)
      );

      expect(response.status).toBe(400);
    }
  }, 30000);

  test("should reject unauthenticated requests", async () => {
    const response = await api.post(
      "/api/orders",
      getOrderInput("507f1f77bcf86cd799439011")
    );

    expect(response.status).toBe(401);
  });

  test("should reject orders on PENDING markets", async () => {
    const user = await createTestUser();

    const market = await createTestMarket(
      user.accessToken
    );

    const response = await api.post(
      "/api/orders",
      getOrderInput(market.id),
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(409);
  }, 30000);

  test("should reject orders on CLOSED markets", async () => {
    const user = await createTestUser();

    const market = await createClosedMarket(
      user.accessToken,
      adminToken
    );

    const response = await api.post(
      "/api/orders",
      getOrderInput(market.id),
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(409);
  }, 30000);
});