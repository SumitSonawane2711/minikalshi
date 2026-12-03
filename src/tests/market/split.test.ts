
import { describe, test, expect, beforeAll } from "bun:test";
import axios from "axios";
import { randomUUID } from "node:crypto";

const BASE_URL = process.env.TEST_API_URL ?? "http://localhost:3000";

const api = axios.create({
  baseURL: BASE_URL,
  validateStatus: () => true,
  timeout: 10000,
});

const MARKET_ID = process.env.TEST_OPEN_MARKET_ID;

let token = "";

const auth = () => ({
  headers: {
    Authorization: `Bearer ${token}`,
  },
});

const createTestUser = async () => {
  const email = `split-${randomUUID()}@example.com`;
  const password = "Test@123456";

  const signup = await api.post("/api/auth/signup", {
    email,
    password,
  });

  expect([200, 201]).toContain(signup.status);

  const signin = await api.post("/api/auth/signin", {
    email,
    password,
  });

  expect(signin.status).toBe(200);

  // Adjust if your signin response uses a different structure.
  const accessToken =
    signin.data.accessToken ??
    signin.data.data?.accessToken;

  expect(typeof accessToken).toBe("string");

  return accessToken as string;
};

const getWalletBalance = async () => {
  const response = await api.get("/api/wallet", auth());

  expect(response.status).toBe(200);

  return response.data.wallet.balance as number;
};

const split = (quantity: number, marketId = MARKET_ID!) =>
  api.post(
    `/api/markets/${marketId}/split`,
    { quantity },
    auth()
  );

describe("Split Contracts API", () => {
  beforeAll(async () => {
    if (!MARKET_ID) {
      throw new Error(
        "Set TEST_OPEN_MARKET_ID before running split tests"
      );
    }

    token = await createTestUser();
  }, 20000);

  test("rejects request without JWT", async () => {
    const response = await api.post(
      `/api/markets/${MARKET_ID}/split`,
      { quantity: 1 }
    );

    expect(response.status).toBe(401);
  });

  test("rejects invalid market ID", async () => {
    const response = await split(1, "invalid-id");

    expect(response.status).toBe(400);
  });

  test.each([0, -1, 1.5, 10001])(
    "rejects invalid quantity: %s",
    async (quantity) => {
      const response = await split(quantity);

      expect(response.status).toBe(400);
    }
  );

  test("rejects split with insufficient balance", async () => {
    const before = await getWalletBalance();

    const response = await split(10000);

    expect(response.status).toBe(409);
    expect(await getWalletBalance()).toBe(before);
  });

  test("splits 10 YES/NO pairs successfully", async () => {
    const topup = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      auth()
    );

    expect(topup.status).toBe(200);

    const before = await getWalletBalance();

    const response = await split(10);

    expect(response.status).toBe(200);
    expect(response.data.data.quantity).toBe(10);
    expect(response.data.data.cost).toBe(1000);
    expect(response.data.data.walletBalance).toBe(
      before - 1000
    );

    expect(response.data.data.yesQuantity).toBe(10);
    expect(response.data.data.noQuantity).toBe(10);

    expect(await getWalletBalance()).toBe(before - 1000);
  });

  test("prevents concurrent overspending", async () => {
    const freshToken = await createTestUser();

    await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      {
        headers: {
          Authorization: `Bearer ${freshToken}`,
        },
      }
    );

    const requests = [1, 2].map(() =>
      api.post(
        `/api/markets/${MARKET_ID}/split`,
        { quantity: 80 },
        {
          headers: {
            Authorization: `Bearer ${freshToken}`,
          },
        }
      )
    );

    const results = await Promise.all(requests);

    const successful = results.filter(
      (result) => result.status === 200
    );

    const rejected = results.filter(
      (result) => result.status === 409
    );

    expect(successful.length).toBe(1);
    expect(rejected.length).toBe(1);

    const wallet = await api.get("/api/wallet", {
      headers: {
        Authorization: `Bearer ${freshToken}`,
      },
    });

    expect(wallet.data.wallet.balance).toBe(2000);
  });
});
