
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

const setupMerge = async () => {
  const user = await createTestUser();
  const token = user.accessToken;

  const market = await createOpenMarket(
    token,
    adminToken
  );

  const onramp = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(token)
  );

  expect(onramp.status).toBe(200);

  const split = await api.post(
    `/api/markets/${market.id}/split`,
    { quantity: 10 },
    authHeaders(token)
  );

  expect(split.status).toBe(200);

  return {
    token,
    marketId: market.id as string,
  };
};

describe("POST /api/markets/:marketId/merge", () => {
  test("should merge contracts successfully", async () => {
    const { token, marketId } = await setupMerge();

    const response = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 4 },
      authHeaders(token)
    );

    expect(response.status).toBe(200);

    const data = response.data.data;

    expect(data.marketId).toBe(marketId);
    expect(data.quantity).toBe(4);
    expect(data.amount).toBe(400);
    expect(data.walletBalance).toBe(9400);
    expect(data.yesQuantity).toBe(6);
    expect(data.noQuantity).toBe(6);
    expect(data.totalIssued).toBe(6);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9400);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);

  test("should reject an unauthenticated request", async () => {
    const { marketId } = await setupMerge();

    const response = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 1 }
    );

    expect(response.status).toBe(401);
  }, 30000);

  test("should reject an invalid market ID", async () => {
    const user = await createTestUser();

    const response = await api.post(
      "/api/markets/invalid-id/merge",
      { quantity: 1 },
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(400);
  }, 15000);

  test("should reject invalid quantities", async () => {
    const { token, marketId } = await setupMerge();

    for (const quantity of [0, -1, 1.5, 10001]) {
      const response = await api.post(
        `/api/markets/${marketId}/merge`,
        { quantity },
        authHeaders(token)
      );

      expect(response.status).toBe(400);
    }
  }, 30000);

  test("should reject insufficient contracts", async () => {
    const { token, marketId } = await setupMerge();

    const response = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 11 },
      authHeaders(token)
    );

    expect(response.status).toBe(409);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9000);
  }, 30000);

  test("should merge all available contract pairs", async () => {
    const { token, marketId } = await setupMerge();

    const response = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 10 },
      authHeaders(token)
    );

    expect(response.status).toBe(200);

    const data = response.data.data;

    expect(data.amount).toBe(1000);
    expect(data.walletBalance).toBe(10000);
    expect(data.yesQuantity).toBe(0);
    expect(data.noQuantity).toBe(0);
    expect(data.totalIssued).toBe(0);
  }, 30000);

  test("should reject merge in a CLOSED market", async () => {
    const { token, marketId } = await setupMerge();

    const close = await api.patch(
      `/api/markets/${marketId}/close`,
      {},
      authHeaders(adminToken)
    );

    expect(close.status).toBe(200);

    const response = await api.post(
      `/api/markets/${marketId}/merge`,
      { quantity: 4 },
      authHeaders(token)
    );

    expect(response.status).toBe(409);
  }, 30000);

  test("should prevent concurrent over-merging", async () => {
    const { token, marketId } = await setupMerge();

    const responses = await Promise.all([
      api.post(
        `/api/markets/${marketId}/merge`,
        { quantity: 8 },
        authHeaders(token)
      ),
      api.post(
        `/api/markets/${marketId}/merge`,
        { quantity: 8 },
        authHeaders(token)
      ),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    expect(statuses).toEqual([200, 409]);

    const successful = responses.find(
      (response) => response.status === 200
    )!;

    expect(successful.data.data.yesQuantity).toBe(2);
    expect(successful.data.data.noQuantity).toBe(2);
    expect(successful.data.data.totalIssued).toBe(2);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9800);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);
});
