
import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import { createTestUser } from "../helper/auth";
import { createTestMarket } from "../helper/market";

let userAToken: string;
let userBToken: string;

let userAMarketId: string;
let userBMarketId: string;

beforeAll(async () => {
  const userA = await createTestUser();
  const userB = await createTestUser();

  userAToken = userA.accessToken;
  userBToken = userB.accessToken;

  const marketA = await createTestMarket(userAToken);
  const marketB = await createTestMarket(userBToken);

  userAMarketId = marketA.id;
  userBMarketId = marketB.id;
});

describe("GET /api/markets/my", () => {
  test("should return user's own created markets", async () => {
    const response = await api.get(
      "/api/markets/my",
      authHeaders(userAToken)
    );

    expect(response.status).toBe(200);

    const markets = response.data.markets;

    console.log(JSON.stringify(markets, null, 2));
    console.log("Expected market ID:", userAMarketId);


    expect(Array.isArray(markets)).toBe(true);

    expect(
        markets.some(
          (market: { _id: string }) =>
            market._id === userAMarketId
        )
    ).toBe(true);
  });

  test("should include user's PENDING markets", async () => {
    const response = await api.get(
      "/api/markets/my",
      authHeaders(userAToken)
    );

    expect(response.status).toBe(200);

    const market = response.data.markets.find(
        (market: { _id: string }) =>
          market._id === userAMarketId
      );
      
      expect(market).toBeDefined();
      expect(market.status).toBe("PENDING");
  });

  test("should not return another user's markets", async () => {
    const response = await api.get(
      "/api/markets/my",
      authHeaders(userAToken)
    );

    expect(response.status).toBe(200);

    const markets = response.data.markets;

    expect(
        markets.some(
          (market: { _id: string }) =>
            market._id === userBMarketId
        )
      ).toBe(false);
  });

  test("should return an empty array for a user without markets", async () => {
    const user = await createTestUser();

    const response = await api.get(
      "/api/markets/my",
      authHeaders(user.accessToken)
    );



    expect(response.status).toBe(200);
    expect(response.data.markets).toEqual([]);
  });

  test("should reject an unauthenticated request", async () => {
    const response = await api.get("/api/markets/my");

    expect(response.status).toBe(401);
  });

  test("should reject an invalid access token", async () => {
    const response = await api.get(
      "/api/markets/my",
      authHeaders("invalid-token")
    );

    expect(response.status).toBe(401);
  });
});
