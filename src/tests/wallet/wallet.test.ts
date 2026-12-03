import axios from "axios";
import {
  describe,
  test,
  expect,
  beforeAll,
} from "bun:test";

const BASE_URL =
  process.env.TEST_API_URL ?? "http://localhost:3000";

const api = axios.create({
  baseURL: BASE_URL,
  validateStatus: () => true,
  timeout: 10000,
});

let accessToken = "";

const email = `wallet-${crypto.randomUUID()}@example.com`;
const password = "Test@12345";

beforeAll(async () => {
  const signup = await api.post("/api/auth/signup", {
    email,
    password,
  });

  expect(signup.status).toBe(201);

  const signin = await api.post("/api/auth/signin", {
    email,
    password,
  });

  expect(signin.status).toBe(200);
  expect(signin.data.accessToken).toBeTruthy();

  accessToken = signin.data.accessToken;
}, 20000);

describe("Wallet API", () => {
  test("should fetch initial wallet balance", async () => {
    const response = await api.get("/api/wallet", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    expect(response.status).toBe(200);
    expect(response.data.wallet.balance).toBe(0);
    expect(response.data.wallet.lockedBalance).toBe(0);
  });

  test("should add demo balance successfully", async () => {
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status).toBe(200);
    expect(response.data.wallet.balance).toBe(10000);
  });

  test("should reject negative amount", async () => {
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: -100 },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status).toBe(400);
  });

  test("should reject decimal paise", async () => {
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: 10.5 },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    expect(response.status).toBe(400);
  });

  test("should reject missing JWT", async () => {
    const response = await api.get("/api/wallet");

    expect(response.status).toBe(401);
  });

  test("should handle concurrent top-ups correctly", async () => {
    const requests = Array.from({ length: 10 }, () =>
      api.post(
        "/api/wallet/onramp",
        { amount: 100 },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      )
    );

    const responses = await Promise.all(requests);

    for (const response of responses) {
      expect(response.status).toBe(200);
    }

    const wallet = await api.get("/api/wallet", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    expect(wallet.status).toBe(200);

    // Initial top-up: 10000
    // Concurrent top-ups: 10 * 100 = 1000
    expect(wallet.data.wallet.balance).toBe(11000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  });
});
