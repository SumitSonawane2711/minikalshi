import { expect } from "bun:test";
import { api, authHeaders } from "./api";

export const getValidMarket = () => ({
  title: "Will India win the next World Cup?",
  tradingEndsAt: new Date(
    Date.now() + 24 * 60 * 60 * 1000
  ).toISOString(),
});

export const createTestMarket = async (
  accessToken: string
) => {
  const payload = getValidMarket();

  const response = await api.post(
    "/api/markets",
    payload,
    authHeaders(accessToken)
  );

  expect(response.status).toBe(201);
  expect(response.data.market.id).toBeDefined();

  return response.data.market;
};

export const createOpenMarket = async (
    userToken: string,
    adminToken: string
  ) => {
    const market = await createTestMarket(userToken);
  
    const response = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(adminToken)
    );
  
    expect(response.status).toBe(200);
  
    return {
      ...market,
      status: "OPEN" as const,
    };
  };

  export const createClosedMarket = async (
    userToken: string,
    adminToken: string
  ) => {
    const market = await createOpenMarket(
      userToken,
      adminToken
    );
  
    const response = await api.patch(
      `/api/markets/${market.id}/close`,
      {},
      authHeaders(adminToken)
    );
  
    expect(response.status).toBe(200);
  
    return {
      ...market,
      status: "CLOSED" as const,
    };
  };