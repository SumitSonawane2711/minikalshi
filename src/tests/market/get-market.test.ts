
import { beforeAll, describe, expect, test } from "bun:test";
import { createTestUser } from "../helper/auth";
import { createTestMarket } from "../helper/market";
import { api } from "../helper/api";

let pendingMarketId: string;

const openMarketId = process.env.TEST_OPEN_MARKET_ID;

beforeAll(async () => {
  const user = await createTestUser();

  const market = await createTestMarket(
    user.accessToken
  );

  pendingMarketId = market.id;
});

describe("GET /api/markets/:marketId", () => {
  test("should fetch an OPEN market without authentication", async () => {
    if (!openMarketId) {
      throw new Error("TEST_OPEN_MARKET_ID is required");
    }

    const response = await api.get(
      `/api/markets/${openMarketId}`
    );

    expect(response.status).toBe(200);

    const market = response.data.market;

    expect(market._id).toBe(openMarketId);
    expect(market.status).toBe("OPEN");
    expect(typeof market.title).toBe("string");
  });

  test("should reject an invalid market ID", async () => {
    const response = await api.get(
      "/api/markets/invalid-id"
    );

    expect(response.status).toBe(400);
  });

  test("should return 404 for a non-existing market", async () => {
    const response = await api.get(
      "/api/markets/000000000000000000000000"
    );

    expect(response.status).toBe(404);
  });

  test("should not expose a PENDING market publicly", async () => {
    const response = await api.get(
      `/api/markets/${pendingMarketId}`
    );

    expect(response.status).toBe(404);
  });
});
