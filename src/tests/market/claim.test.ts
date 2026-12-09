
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

const setupClaim = async (
  resolution: "YES" | "NO" = "YES",
  status: "OPEN" | "CLOSED" | "RESOLVED" = "RESOLVED"
) => {
  const user = await createTestUser();
  const token = user.accessToken;

  const market = await createOpenMarket(
    token,
    adminToken
  );

  const marketId = market.id as string;

  
  const onramp = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(token)
  );

  expect(onramp.status).toBe(200);

  const split = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity: 10 },
    authHeaders(token)
  );

  expect(split.status).toBe(200);

  if (status !== "OPEN") {
    const close = await api.patch(
      `/api/markets/${marketId}/close`,
      {},
      authHeaders(adminToken)
    );

    expect(close.status).toBe(200);
  }

  if (status === "RESOLVED") {
    const resolve = await api.patch(
      `/api/markets/${marketId}/resolve`,
      { resolution },
      authHeaders(adminToken)
    );

    expect(resolve.status).toBe(200);
  }

  return { token, marketId };
};

describe("POST /api/markets/:marketId/claim", () => {
  test("should claim YES winning contracts", async () => {
    const { token, marketId } = await setupClaim("YES");

    const response = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );


    expect(response.status).toBe(200);

    const data = response.data.data;

    expect(data.marketId).toBe(marketId);
    expect(data.winningType).toBe("YES");
    expect(data.claimedQuantity).toBe(10);
    expect(data.amount).toBe(1000);
    expect(data.walletBalance).toBe(10000);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(10000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);

  test("should claim NO winning contracts", async () => {
    const { token, marketId } = await setupClaim("NO");

    const response = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(response.status).toBe(200);

    const data = response.data.data;

    expect(data.winningType).toBe("NO");
    expect(data.claimedQuantity).toBe(10);
    expect(data.amount).toBe(1000);
    expect(data.walletBalance).toBe(10000);
  }, 30000);

  test("should reject an unauthenticated request", async () => {
    const { marketId } = await setupClaim();

    const response = await api.post(
      `/api/markets/${marketId}/claim`
    );

    expect(response.status).toBe(401);
  }, 30000);

  test("should reject an invalid market ID", async () => {
    const user = await createTestUser();

    const response = await api.post(
      "/api/markets/invalid-id/claim",
      {},
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(400);
  }, 15000);

  test("should reject claim in an OPEN market", async () => {
    const { token, marketId } = await setupClaim(
      "YES",
      "OPEN"
    );

    const response = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(response.status).toBe(409);
  }, 30000);

  test("should reject claim in a CLOSED market", async () => {
    const { token, marketId } = await setupClaim(
      "YES",
      "CLOSED"
    );

    const response = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(response.status).toBe(409);
  }, 30000);

  test("should reject claim without winning contracts", async () => {
    const { marketId } = await setupClaim();
    const user = await createTestUser();

    const response = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(409);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(user.accessToken)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(0);
  }, 30000);

  test("should prevent double claim", async () => {
    const { token, marketId } = await setupClaim();

    const firstClaim = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(firstClaim.status).toBe(200);

    const secondClaim = await api.post(
      `/api/markets/${marketId}/claim`,
      {},
      authHeaders(token)
    );

    expect(secondClaim.status).toBe(409);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(10000);
  }, 30000);

  test("should prevent concurrent double claims", async () => {
    const { token, marketId } = await setupClaim();

    const responses = await Promise.all([
      api.post(
        `/api/markets/${marketId}/claim`,
        {},
        authHeaders(token)
      ),
      api.post(
        `/api/markets/${marketId}/claim`,
        {},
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

    expect(successful.data.data.claimedQuantity).toBe(10);
    expect(successful.data.data.amount).toBe(1000);

    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(10000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);
});
