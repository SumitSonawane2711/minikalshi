
import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import {
  createTestUser,
  loginTestAdmin,
} from "../helper/auth";
import { createOpenMarket } from "../helper/market";

let adminToken: string;

beforeAll(async () => {
  const admin = await loginTestAdmin();
  adminToken = admin.accessToken;
}, 15000);

// Test helpers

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

const splitContracts = async (
  token: string,
  marketId: string,
  quantity = 10
) => {
  const response = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity },
    authHeaders(token)
  );

  expect(response.status).toBe(200);
};

const setupPortfolio = async () => {
  const token = await createFundedUser();

  const market = await createOpenMarket(
    token,
    adminToken
  );

  const marketId = market.id as string;

  await splitContracts(token, marketId);

  return { token, marketId };
};

const getPortfolio = async (token: string) => {
  const response = await api.get(
    "/api/portfolio",
    authHeaders(token)
  );

  expect(response.status).toBe(200);
  expect(Array.isArray(response.data.data)).toBe(true);

  return response.data.data;
};

const getPosition = async (
  token: string,
  marketId: string
) => {
  const portfolio = await getPortfolio(token);

  const position = portfolio.find(
    (item: { marketId: string }) =>
      item.marketId === marketId
  );

  expect(position).toBeDefined();

  return position;
};

const placeOrder = async (
  token: string,
  marketId: string,
  side: "BUY" | "SELL",
  price: number,
  quantity: number
) => {
  const response = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side,
      price,
      quantity,
    },
    authHeaders(token)
  );

  expect(response.status).toBe(201);

  return response.data.data;
};

// Portfolio API tests

describe("GET /api/portfolio", () => {

  // 1. Empty portfolio

  test("should return an empty portfolio for a new user", async () => {
    const user = await createTestUser();

    const portfolio = await getPortfolio(
      user.accessToken
    );

    expect(portfolio).toEqual([]);
  }, 15000);


  // 2. Portfolio after split

  test("should return YES and NO contracts after splitting", async () => {
    const { token, marketId } =
      await setupPortfolio();

    const portfolio = await getPortfolio(token);

    expect(portfolio).toHaveLength(1);

    const position = portfolio[0];

    expect(position.marketId).toBe(marketId);
    expect(position.title).toBeDefined();
    expect(position.status).toBe("OPEN");
    expect(position.resolution).toBeNull();
    expect(position.tradingEndsAt).toBeDefined();

    expect(position.YES).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });

    expect(position.NO).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });
  }, 30000);


  // 3. Portfolio after merge

  test("should reduce contract quantities after merging", async () => {
    const { token, marketId } =
      await setupPortfolio();

    const merge = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 4 },
      authHeaders(token)
    );

    expect(merge.status).toBe(200);

    const position = await getPosition(
      token,
      marketId
    );

    for (const type of ["YES", "NO"] as const) {
      expect(position[type]).toEqual({
        quantity: 6,
        lockedQuantity: 0,
        availableQuantity: 6,
      });
    }

    // Merge all remaining contracts
    const mergeRemaining = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 6 },
      authHeaders(token)
    );

    expect(mergeRemaining.status).toBe(200);

    // Zero-quantity positions should be excluded
    const portfolio = await getPortfolio(token);

    expect(portfolio).toEqual([]);
  }, 30000);


  // 4. Portfolio after SELL order

  test("should show locked contracts after placing a SELL order", async () => {
    const { token, marketId } =
      await setupPortfolio();

    const sell = await placeOrder(
      token,
      marketId,
      "SELL",
      60,
      4
    );

    expect(sell.status).toBe("OPEN");

    const position = await getPosition(
      token,
      marketId
    );

    expect(position.YES).toEqual({
      quantity: 10,
      lockedQuantity: 4,
      availableQuantity: 6,
    });

    expect(position.NO).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });
  }, 30000);


  // 5. Portfolio after cancellation

  test("should release locked contracts after cancelling a SELL order", async () => {
    const { token, marketId } =
      await setupPortfolio();

    const sell = await placeOrder(
      token,
      marketId,
      "SELL",
      60,
      4
    );

    expect(sell.status).toBe("OPEN");

    const before = await getPosition(
      token,
      marketId
    );

    expect(before.YES.lockedQuantity).toBe(4);
    expect(before.YES.availableQuantity).toBe(6);

    const cancel = await api.post(
      `/api/orders/${sell.orderId}/cancel`,
      { side: "SELL" },
      authHeaders(token)
    );

    expect(cancel.status).toBe(200);

    const after = await getPosition(
      token,
      marketId
    );

    expect(after.YES).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });

    expect(after.NO).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });
  }, 30000);


  // 6. Portfolio after trade

  test("should update buyer and seller positions after a trade", async () => {
    const {
      token: sellerToken,
      marketId,
    } = await setupPortfolio();

    const buyerToken = await createFundedUser();

    const sell = await placeOrder(
      sellerToken,
      marketId,
      "SELL",
      50,
      5
    );

    expect(sell.status).toBe("OPEN");

    // Open BUY orders do not create owned contracts
    const buyerBefore = await getPortfolio(
      buyerToken
    );

    expect(buyerBefore).toEqual([]);

    const buy = await placeOrder(
      buyerToken,
      marketId,
      "BUY",
      60,
      3
    );

    expect(buy.status).toBe("FILLED");
    expect(buy.filledQty).toBe(3);

    const buyerPosition = await getPosition(
      buyerToken,
      marketId
    );

    expect(buyerPosition.YES).toEqual({
      quantity: 3,
      lockedQuantity: 0,
      availableQuantity: 3,
    });

    expect(buyerPosition.NO).toEqual({
      quantity: 0,
      lockedQuantity: 0,
      availableQuantity: 0,
    });

    const sellerPosition = await getPosition(
      sellerToken,
      marketId
    );

    expect(sellerPosition.YES).toEqual({
      quantity: 7,
      lockedQuantity: 2,
      availableQuantity: 5,
    });

    expect(sellerPosition.NO).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });
  }, 30000);


  // 7. Multiple market positions

  test("should group contract balances by market", async () => {
    const token = await createFundedUser();

    const marketA = await createOpenMarket(
      token,
      adminToken
    );

    const marketB = await createOpenMarket(
      token,
      adminToken
    );

    await splitContracts(token, marketA.id, 5);
    await splitContracts(token, marketB.id, 8);

    const portfolio = await getPortfolio(token);

    expect(portfolio).toHaveLength(2);

    const positionA = portfolio.find(
      (item: { marketId: string }) =>
        item.marketId === marketA.id
    );

    const positionB = portfolio.find(
      (item: { marketId: string }) =>
        item.marketId === marketB.id
    );

    expect(positionA).toBeDefined();
    expect(positionB).toBeDefined();

    expect(positionA.YES.quantity).toBe(5);
    expect(positionA.NO.quantity).toBe(5);

    expect(positionB.YES.quantity).toBe(8);
    expect(positionB.NO.quantity).toBe(8);
  }, 30000);


  // 8. User isolation

  test("should only return positions belonging to the authenticated user", async () => {
    const {
      token: userAToken,
      marketId,
    } = await setupPortfolio();

    const userBToken = await createFundedUser();

    await splitContracts(
      userBToken,
      marketId,
      4
    );

    const userAPosition = await getPosition(
      userAToken,
      marketId
    );

    const userBPosition = await getPosition(
      userBToken,
      marketId
    );

    expect(userAPosition.YES.quantity).toBe(10);
    expect(userAPosition.NO.quantity).toBe(10);

    expect(userBPosition.YES.quantity).toBe(4);
    expect(userBPosition.NO.quantity).toBe(4);

    const anotherUser = await createTestUser();

    const emptyPortfolio = await getPortfolio(
      anotherUser.accessToken
    );

    expect(emptyPortfolio).toEqual([]);
  }, 30000);


  // 9. Portfolio after claim

  test("should remove claimed winning contracts from the portfolio", async () => {
    const { token, marketId } =
      await setupPortfolio();

    // Close market
    const close = await api.patch(
      `/api/markets/${marketId}/close`,
      {},
      authHeaders(adminToken)
    );

    expect(close.status).toBe(200);

    const closedPosition = await getPosition(
      token,
      marketId
    );

    expect(closedPosition.status).toBe("CLOSED");

    // Resolve market
    const resolve = await api.patch(
      `/api/markets/${marketId}/resolve`,
      { resolution: "YES" },
      authHeaders(adminToken)
    );

    expect(resolve.status).toBe(200);

    const before = await getPosition(
      token,
      marketId
    );

    expect(before.status).toBe("RESOLVED");
    expect(before.resolution).toBe("YES");
    expect(before.YES.quantity).toBe(10);

    // Claim winning contracts
    const claim = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(claim.status).toBe(200);
    expect(claim.data.data.claimedQuantity).toBe(10);
    expect(claim.data.data.amount).toBe(1000);

    const after = await getPosition(
      token,
      marketId
    );

    expect(after.status).toBe("RESOLVED");
    expect(after.resolution).toBe("YES");

    expect(after.YES).toEqual({
      quantity: 0,
      lockedQuantity: 0,
      availableQuantity: 0,
    });

    // Losing contracts remain under the current design
    expect(after.NO).toEqual({
      quantity: 10,
      lockedQuantity: 0,
      availableQuantity: 10,
    });
  }, 30000);


  // 10. Authentication

  test("should reject unauthenticated portfolio requests", async () => {
    const response = await api.get(
      "/api/portfolio"
    );

    expect(response.status).toBe(401);
  }, 15000);

});
