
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

const setupFills = async () => {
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

  return { buyerToken, sellerToken, marketId };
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

const executeTrade = async (
  buyerToken: string,
  sellerToken: string,
  marketId: string,
  price = 50,
  quantity = 5
) => {
  const sell = await placeOrder(
    sellerToken,
    marketId,
    "SELL",
    price,
    quantity
  );

  expect(sell.status).toBe("OPEN");

  const buy = await placeOrder(
    buyerToken,
    marketId,
    "BUY",
    price + 10,
    quantity
  );

  expect(buy.status).toBe("FILLED");
  expect(buy.filledQty).toBe(quantity);
};

const getFills = async (
  token: string,
  page = 1,
  limit = 20
) => {
  const response = await api.get("/api/fills", {
    ...authHeaders(token),
    params: { page, limit },
  });

  expect(response.status).toBe(200);

  return response.data.data;
};

// Fills API tests

describe("GET /api/fills", () => {

  // 1. Empty fills

  test("should return empty fills for a new user", async () => {
    const user = await createTestUser();

    const data = await getFills(user.accessToken);

    expect(data.fills).toEqual([]);
    expect(data.pagination.total).toBe(0);
    expect(data.pagination.page).toBe(1);
    expect(data.pagination.hasNextPage).toBe(false);
  }, 15000);


  // 2. BUY fill

  test("should return the executed BUY fill", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    await executeTrade(
      buyerToken,
      sellerToken,
      marketId
    );

    const data = await getFills(buyerToken);

    expect(data.fills).toHaveLength(1);

    const fill = data.fills[0];

    expect(fill.type).toBe("BUY");
    expect(fill.price).toBe(50);
    expect(fill.qty).toBe(5);
    expect(fill.isMaker).toBe(false);

    expect(fill.orderbookId.type).toBe("YES");
    expect(fill.orderbookId.marketId._id).toBe(marketId);

    expect(fill.orderbookId.marketId.title).toBeDefined();
    expect(fill.createdAt).toBeDefined();

    expect(data.pagination.total).toBe(1);
  }, 30000);


  // 3. SELL fill

  test("should return the executed SELL fill", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    await executeTrade(
      buyerToken,
      sellerToken,
      marketId
    );

    const data = await getFills(sellerToken);

    expect(data.fills).toHaveLength(1);

    const fill = data.fills[0];

    expect(fill.type).toBe("SELL");
    expect(fill.price).toBe(50);
    expect(fill.qty).toBe(5);
    expect(fill.isMaker).toBe(true);

    expect(fill.orderbookId.type).toBe("YES");
    expect(fill.orderbookId.marketId._id).toBe(marketId);

    expect(data.pagination.total).toBe(1);
  }, 30000);


  // 4. Maker and taker

  test("should correctly identify BUY maker and SELL taker", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    // Resting BUY order is the maker
    const buy = await placeOrder(
      buyerToken,
      marketId,
      "BUY",
      60,
      5
    );

    expect(buy.status).toBe("OPEN");

    // Incoming SELL order is the taker
    const sell = await placeOrder(
      sellerToken,
      marketId,
      "SELL",
      50,
      5
    );

    expect(sell.status).toBe("FILLED");

    const buyerData = await getFills(buyerToken);
    const sellerData = await getFills(sellerToken);

    expect(buyerData.fills).toHaveLength(1);
    expect(sellerData.fills).toHaveLength(1);

    const buyFill = buyerData.fills[0];
    const sellFill = sellerData.fills[0];

    expect(buyFill.type).toBe("BUY");
    expect(buyFill.isMaker).toBe(true);

    expect(sellFill.type).toBe("SELL");
    expect(sellFill.isMaker).toBe(false);

    // Execution happens at the maker price
    expect(buyFill.price).toBe(60);
    expect(sellFill.price).toBe(60);

    expect(buyFill.qty).toBe(5);
    expect(sellFill.qty).toBe(5);
  }, 30000);


  // 5. Unexecuted orders

  test("should not create fills for open or unfilled cancelled orders", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    const buy = await placeOrder(
      buyerToken,
      marketId,
      "BUY",
      40,
      5
    );

    const sell = await placeOrder(
      sellerToken,
      marketId,
      "SELL",
      60,
      5
    );

    expect(buy.status).toBe("OPEN");
    expect(sell.status).toBe("OPEN");

    const buyerBefore = await getFills(buyerToken);
    const sellerBefore = await getFills(sellerToken);

    expect(buyerBefore.fills).toEqual([]);
    expect(sellerBefore.fills).toEqual([]);

    const cancelBuy = await api.post(
      `/api/orders/${buy.orderId}/cancel`,
      { side: "BUY" },
      authHeaders(buyerToken)
    );

    expect(cancelBuy.status).toBe(200);

    const cancelSell = await api.post(
      `/api/orders/${sell.orderId}/cancel`,
      { side: "SELL" },
      authHeaders(sellerToken)
    );

    expect(cancelSell.status).toBe(200);

    const buyerAfter = await getFills(buyerToken);
    const sellerAfter = await getFills(sellerToken);

    expect(buyerAfter.fills).toEqual([]);
    expect(sellerAfter.fills).toEqual([]);
  }, 30000);


  // 6. User isolation

  test("should only return fills belonging to the authenticated user", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    await executeTrade(
      buyerToken,
      sellerToken,
      marketId
    );

    const anotherUser = await createTestUser();

    const buyerData = await getFills(buyerToken);
    const sellerData = await getFills(sellerToken);

    const anotherUserData = await getFills(
      anotherUser.accessToken
    );

    expect(buyerData.fills).toHaveLength(1);
    expect(buyerData.fills[0].type).toBe("BUY");

    expect(sellerData.fills).toHaveLength(1);
    expect(sellerData.fills[0].type).toBe("SELL");

    expect(anotherUserData.fills).toEqual([]);
    expect(anotherUserData.pagination.total).toBe(0);
  }, 30000);


  // 7. Pagination and sorting

  test("should paginate fills and return latest fills first", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupFills();

    for (const price of [40, 50, 60]) {
      await executeTrade(
        buyerToken,
        sellerToken,
        marketId,
        price,
        2
      );
    }

    // First page
    const firstPage = await getFills(
      buyerToken, 1, 2
    );

    expect(firstPage.fills).toHaveLength(2);

    expect(
      firstPage.fills.map(
        (fill: { price: number }) => fill.price
      )
    ).toEqual([60, 50]);

    expect(firstPage.pagination.page).toBe(1);
    expect(firstPage.pagination.limit).toBe(2);
    expect(firstPage.pagination.total).toBe(3);
    expect(firstPage.pagination.totalPages).toBe(2);
    expect(firstPage.pagination.hasNextPage).toBe(true);

    // Second page
    const secondPage = await getFills(
      buyerToken, 2, 2
    );

    expect(secondPage.fills).toHaveLength(1);
    expect(secondPage.fills[0].price).toBe(40);

    expect(secondPage.pagination.page).toBe(2);
    expect(secondPage.pagination.total).toBe(3);
    expect(secondPage.pagination.hasNextPage).toBe(false);

    // Page beyond available results
    const thirdPage = await getFills(
      buyerToken, 3, 2
    );

    expect(thirdPage.fills).toEqual([]);
    expect(thirdPage.pagination.total).toBe(3);
    expect(thirdPage.pagination.hasNextPage).toBe(false);
  }, 30000);


  // 8. Invalid pagination

  test("should reject invalid pagination parameters", async () => {
    const user = await createTestUser();

    const invalidParams = [
      { page: 0 },
      { page: -1 },
      { page: 1.5 },
      { page: "invalid" },
      { limit: 0 },
      { limit: -1 },
      { limit: 1.5 },
      { limit: 101 },
      { limit: "invalid" },
    ];

    for (const params of invalidParams) {
      const response = await api.get("/api/fills", {
        ...authHeaders(user.accessToken),
        params,
      });

      expect(response.status).toBe(400);
    }
  }, 30000);


  // 9. Authentication

  test("should reject unauthenticated requests", async () => {
    const response = await api.get("/api/fills");

    expect(response.status).toBe(401);
  }, 15000);

});
