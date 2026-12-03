
import axios from "axios";
import { expect, test, describe } from "bun:test";

const BACKEND_URL =
  "http://localhost:3000/api/auth/signup";

const api = axios.create({
  validateStatus: () => true,
});

const uniqueEmail = () =>
  `test-${crypto.randomUUID()}@example.com`;

describe("POST /api/auth/signup", () => {
  test("should register a user successfully", async () => {
    const email = uniqueEmail();

    const response = await api.post(BACKEND_URL, {
      email,
      password: "Test@12345",
    });

    expect(response.status).toBe(201);
    expect(response.data.user.email).toBe(email);
    expect(response.data.user.role).toBe("USER");
    expect(response.data.user.password).toBeUndefined();
  });

  test("should return 400 for missing fields", async () => {
    const response = await api.post(BACKEND_URL, {});

    expect(response.status).toBe(400);
  });

  test("should return 400 for invalid email", async () => {
    const response = await api.post(BACKEND_URL, {
      email: "invalid-email",
      password: "Test@12345",
    });

    expect(response.status).toBe(400);
  });

  test("should return 400 for short password", async () => {
    const response = await api.post(BACKEND_URL, {
      email: uniqueEmail(),
      password: "123",
    });

    expect(response.status).toBe(400);
  });

  test("should return 409 for duplicate email", async () => {
    const payload = {
      email: uniqueEmail(),
      password: "Test@12345",
    };

    const first = await api.post(BACKEND_URL, payload);
    expect(first.status).toBe(201);

    const second = await api.post(BACKEND_URL, payload);
    expect(second.status).toBe(409);
  });

  test("should not allow users to assign ADMIN role", async () => {
    const response = await api.post(BACKEND_URL, {
      email: uniqueEmail(),
      password: "Test@12345",
      role: "ADMIN",
      rsBalance: 100000,
    });

    expect(response.status).toBe(201);
    expect(response.data.user.role).toBe("USER");
  });
});


describe("POST /api/auth/signin", () => {
  const signinUrl =
    "http://localhost:3000/api/auth/signin";

  const signupUrl =
    "http://localhost:3000/api/auth/signup";

  const api = axios.create({
    validateStatus: () => true,
  });

  test("should sign in with valid credentials", async () => {
    const email = `test-${crypto.randomUUID()}@example.com`;
    const password = "Test@12345";

    // First create a user.
    const signup = await api.post(signupUrl, {
      email,
      password,
    });

    expect(signup.status).toBe(201);

    // Then sign in.
    const response = await api.post(signinUrl, {
      email,
      password,
    });

    expect(response.status).toBe(200);
    expect(response.data.user.email).toBe(email);
    expect(response.data.user.role).toBe("USER");
    expect(response.data.user.password).toBeUndefined();
  }, 20000);

  test("should reject incorrect password", async () => {
    const email = `test-${crypto.randomUUID()}@example.com`;

    const signup = await api.post(signupUrl, {
      email,
      password: "Test@12345",
    });

    expect(signup.status).toBe(201);

    const response = await api.post(signinUrl, {
      email,
      password: "WrongPassword123",
    });

    expect(response.status).toBe(401);
    expect(response.data.message).toBe(
      "Invalid email or password",
    );
  }, 20000);

  test("should reject unregistered email", async () => {
    const response = await api.post(signinUrl, {
      email: `missing-${crypto.randomUUID()}@example.com`,
      password: "Test@12345",
    });

    expect(response.status).toBe(401);
  }, 15000);

  test("should reject missing credentials", async () => {
    const response = await api.post(signinUrl, {});

    expect(response.status).toBe(400);
  });

  test("should reject invalid email format", async () => {
    const response = await api.post(signinUrl, {
      email: "invalid-email",
      password: "Test@12345",
    });

    expect(response.status).toBe(400);
  });
});

