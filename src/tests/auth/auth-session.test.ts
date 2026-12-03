
import { describe, test, expect } from "bun:test";
import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:3000/api/auth",
  validateStatus: () => true,
});

describe("JWT authentication", () => {
  test("signin, me, refresh and logout flow", async () => {
    const email =
      `auth-${crypto.randomUUID()}@example.com`;
    const password = "Test@12345";

    // Signup
    const signup = await api.post("/signup", {
      email,
      password,
    });

    expect(signup.status).toBe(201);

    // Signin
    const signin = await api.post("/signin", {
      email,
      password,
    });

    expect(signin.status).toBe(200);
    expect(typeof signin.data.accessToken).toBe("string");

    const cookie = signin.headers["set-cookie"]?.[0];
    expect(cookie).toBeDefined();

    // Protected route
    const me = await api.get("/me", {
      headers: {
        Authorization:
          `Bearer ${signin.data.accessToken}`,
      },
    });

    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe(email);

    // Refresh
    const refresh = await api.post(
      "/refresh",
      {},
      {
        headers: {
          Cookie: cookie!.split(";")[0],
        },
      },
    );

    expect(refresh.status).toBe(200);
    expect(typeof refresh.data.accessToken).toBe("string");

    const rotatedCookie =
      refresh.headers["set-cookie"]?.[0];

    expect(rotatedCookie).toBeDefined();

    // Old refresh token must no longer work
    const oldTokenRetry = await api.post(
      "/refresh",
      {},
      {
        headers: {
          Cookie: cookie!.split(";")[0],
        },
      },
    );

    expect(oldTokenRetry.status).toBe(401);

    // Logout using the latest refresh token
    const logout = await api.post(
      "/logout",
      {},
      {
        headers: {
          Cookie: rotatedCookie!.split(";")[0],
        },
      },
    );

    expect(logout.status).toBe(200);

    // Refresh should fail after logout
    const afterLogout = await api.post(
      "/refresh",
      {},
      {
        headers: {
          Cookie: rotatedCookie!.split(";")[0],
        },
      },
    );

    expect(afterLogout.status).toBe(401);
  }, 30000);

  test("protected route rejects missing token", async () => {
    const response = await api.get("/me");

    expect(response.status).toBe(401);
  });
});

