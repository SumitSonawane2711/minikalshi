import { beforeAll, describe, expect, test } from "bun:test";
import axios from "axios";

const BACKEND_URL =
  process.env.TEST_API_URL || "http://localhost:3000";

const api = axios.create({
  baseURL: BACKEND_URL,
  validateStatus: () => true,
});

let accessToken: string;

beforeAll(async () => {
    const credentials = {
      email: `market-test-${crypto.randomUUID()}@example.com`,
      password: "Test@12345",
    };
  
    const signup = await api.post(
      "/api/auth/signup",
      credentials
    );
  
    expect(signup.status).toBe(201);
  
    const signin = await api.post(
      "/api/auth/signin",
      credentials
    );
  
    expect(signin.status).toBe(200);
  
    accessToken = signin.data.accessToken;
  
    expect(typeof accessToken).toBe("string");
  });

  
const getValidMarket = () => ({
    title: "Will India win the next World Cup?",
    tradingEndsAt: new Date(
      Date.now() + 24 * 60 * 60 * 1000
    ).toISOString(),
  });

describe("POST /api/markets", () => {
    test("should create a market successfully", async () => {
      const payload = getValidMarket();
  
      const response = await api.post(
        "/api/markets",
        payload,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(201);
  
      expect(response.data.message).toBe(
        "Market created successfully"
      );

      const market = response.data.market;
  
      expect(market.id).toBeDefined();
      expect(market.title).toBe(payload.title);
      expect(market.status).toBe("PENDING");
      expect(market.totalIssued).toBe(0);
      expect(market.resolution).toBeNull();
    });
  
    test("should reject an unauthenticated request", async () => {
      const response = await api.post(
        "/api/markets",
        getValidMarket()
      );
  
      expect(response.status).toBe(401);
    });
  
    test("should reject a missing request body", async () => {
      const response = await api.post(
        "/api/markets",
        {},
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should reject a short market title", async () => {
      const response = await api.post(
        "/api/markets",
        {
          ...getValidMarket(),
          title: "Short",
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should reject a title longer than 200 characters", async () => {
      const response = await api.post(
        "/api/markets",
        {
          ...getValidMarket(),
          title: "A".repeat(201),
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should reject an invalid trading end date", async () => {
      const response = await api.post(
        "/api/markets",
        {
          ...getValidMarket(),
          tradingEndsAt: "invalid-date",
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should reject a past trading end date", async () => {
      const response = await api.post(
        "/api/markets",
        {
          ...getValidMarket(),
          tradingEndsAt: new Date(
            Date.now() - 60 * 1000
          ).toISOString(),
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should not allow clients to override market state", async () => {
      const response = await api.post(
        "/api/markets",
        {
          ...getValidMarket(),
          status: "OPEN",
          totalIssued: 1000,
          resolution: "YES",
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
  
      expect(response.status).toBe(201);
  
      const market = response.data.market;
  
      expect(market.status).toBe("PENDING");
      expect(market.totalIssued).toBe(0);
      expect(market.resolution).toBeNull();
    });
  });