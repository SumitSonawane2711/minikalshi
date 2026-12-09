import { expect } from "bun:test";
import { api } from "./api";

export const createTestUser = async () => {
  const credentials = {
    email: `test-${crypto.randomUUID()}@example.com`,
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
  expect(typeof signin.data.accessToken).toBe("string");

  return {
    ...credentials,
    accessToken: signin.data.accessToken as string,
  };
};

export const loginTestAdmin = async () => {
    const email = process.env.TEST_ADMIN_EMAIL;
    const password = process.env.TEST_ADMIN_PASSWORD;
  
    if (!email || !password) {
      throw new Error("Test admin credentials are required");
    }
  
    const response = await api.post("/api/auth/signin", {
      email,
      password,
    });
  
    expect(response.status).toBe(200);
    expect(response.data.user.role).toBe("ADMIN");
    expect(typeof response.data.accessToken).toBe("string");
  
    return {
      accessToken: response.data.accessToken as string,
    };
  };