
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import type { Response } from "express";

export const REFRESH_TOKEN_MAX_AGE =
  30 * 24 * 60 * 60 * 1000;

const getJwtSecret = (): string => {
  const secret = process.env.JWT_ACCESS_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "JWT_ACCESS_SECRET must be at least 32 characters",
    );
  }

  return secret;
};

export const createAccessToken = (userId: string) => {
  return jwt.sign({}, getJwtSecret(), {
    subject: userId,
    expiresIn: "15m",
    algorithm: "HS256",
  });
};

export const verifyAccessToken = (token: string) => {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });
};

export const createRefreshToken = () => {
  return randomBytes(32).toString("hex");
};

export const hashRefreshToken = (token: string) => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

const refreshCookieOptions = {
  httpOnly: true,                                       //Browser JavaScript cookie read nahi kar sakta.
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,                         //Cross-site cookie requests restrict karta hai.
  path: "/api/auth",
};

export const setRefreshCookie = (
  res: Response,
  token: string,
) => {
  res.cookie("refreshToken", token, {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });
};

export const clearRefreshCookie = (res: Response) => {
  res.clearCookie("refreshToken", refreshCookieOptions);
};
