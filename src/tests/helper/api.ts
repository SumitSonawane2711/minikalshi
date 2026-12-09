import axios from "axios";

const BACKEND_URL =
  process.env.TEST_API_URL || "http://localhost:3000";

export const api = axios.create({
  baseURL: BACKEND_URL,
  validateStatus: () => true,
});

export const authHeaders = (accessToken: string) => ({
  headers: {
    Authorization: `Bearer ${accessToken}`,
  },
});