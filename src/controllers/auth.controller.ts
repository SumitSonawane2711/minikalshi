
import type { Request, Response } from "express";
import {
  signupService,
  EmailAlreadyExistsError,
  signinService,
  InvalidCredentialsError,
} from "../services/auth.service";

import {
  refreshService,
  logoutService,
  InvalidSessionError,
} from "../services/auth.service";
import {
  setRefreshCookie,
  clearRefreshCookie,
} from "../utils/auth-token";
import { User } from "../models/users";

export const signupController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      password.length < 8
    ) {
      res.status(400).json({
        message: "Valid email and password (min 8 characters) required",
      });
      return;
    }

    const user = await signupService(email, password);

    res.status(201).json({
      message: "User registered successfully",
      user,
    });
  } catch (error) {
    if (error instanceof EmailAlreadyExistsError) {
      res.status(409).json({
        message: error.message,
      });
      return;
    }

    console.error("Signup error:", error);

    res.status(500).json({
      message: "Internal server error",
    });
  }
};




export const signinController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      password.length === 0
    ) {
      res.status(400).json({
        message: "Valid email and password are required",
      });
      return;
    }

    const result = await signinService(email, password);

    setRefreshCookie(res, result.refreshToken);

    res.status(200).json({
      message: "Sign in successful",
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      res.status(401).json({ message: error.message });
      return;
    }

    console.error("Signin error:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const refreshController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (typeof refreshToken !== "string") {
      res.status(401).json({
        message: "Refresh token missing",
      });
      return;
    }

    const result = await refreshService(refreshToken);

    setRefreshCookie(res, result.refreshToken);

    res.status(200).json({
      accessToken: result.accessToken,
    });
  } catch (error) {
    if (error instanceof InvalidSessionError) {
      clearRefreshCookie(res);
      res.status(401).json({ message: error.message });
      return;
    }

    console.error("Refresh error:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const logoutController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (typeof refreshToken === "string") {
      await logoutService(refreshToken);
    }

    clearRefreshCookie(res);

    res.status(200).json({
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const meController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const user = await User.findById(req.authUserId)
      .select("email role");

    if (!user) {
      res.status(401).json({
        message: "User no longer exists",
      });
      return;
    }

    res.status(200).json({
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Me error:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};
