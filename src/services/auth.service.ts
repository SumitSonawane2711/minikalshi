import { User } from "../models/users";
import { AuthSession } from "../models/auth-session.model";
import {
    createAccessToken,
    createRefreshToken,
    hashRefreshToken,
    REFRESH_TOKEN_MAX_AGE,
  } from "../utils/auth-token";

export class EmailAlreadyExistsError extends Error {
    constructor() {
      super("Email already registered");
      this.name = "EmailAlreadyExistsError";
    }
  }

  export class InvalidCredentialsError extends Error {
    constructor() {
      super("Invalid email or password");
      this.name = "InvalidCredentialsError";
    }
  }
  
  export class InvalidSessionError extends Error {
    constructor() {
      super("Invalid or expired session");
      this.name = "InvalidSessionError";
    }
  }

  export const signupService = async (
    email: String,
    password: string
  ) => {
    const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw new EmailAlreadyExistsError();
  }

  const hashedPassword = await Bun.password.hash(password);

  try {
    const user = await User.create({
        email: normalizedEmail,
        password: hashedPassword,
      });

      return {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
      };
  } catch (error) {
     // MongoDB duplicate key error.
     if (
        error !== null &&
        typeof error === "object" &&
        "code" in error &&
        error.code === 11000
      ) {
        throw new EmailAlreadyExistsError();
      }
  
      throw error;
    }
  }
  
  export const signinService = async (
    email: string,
    password: string,
  ) => {
    const normalizedEmail = email.trim().toLowerCase();
  
    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password");
  
    if (!user) {
      throw new InvalidCredentialsError();
    }
  
    const validPassword = await Bun.password.verify(
      password,
      user.password,
    );
  
    if (!validPassword) {
      throw new InvalidCredentialsError();
    }
  
    const refreshToken = createRefreshToken();
  
    await AuthSession.create({
      userId: user._id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(
        Date.now() + REFRESH_TOKEN_MAX_AGE,
      ),
    });
  
    return {
      accessToken: createAccessToken(user._id.toString()),
      refreshToken,
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
      },
    };
  };
  
  export const refreshService = async (
    oldRefreshToken: string,
  ) => {
    const now = new Date();
    const newRefreshToken = createRefreshToken();
  
    // Atomic rotation: old token can be used only once.
    const session = await AuthSession.findOneAndUpdate(
      {
        tokenHash: hashRefreshToken(oldRefreshToken),
        expiresAt: { $gt: now },
      },
      {
        $set: {
          tokenHash: hashRefreshToken(newRefreshToken),
          expiresAt: new Date(
            Date.now() + REFRESH_TOKEN_MAX_AGE,
          ),
        },
      },
      { returnDocument: "after" },
    );
  
    if (!session) {
      throw new InvalidSessionError();
    }
  
    const user = await User.findById(session.userId);
  
    if (!user) {
      await AuthSession.deleteOne({ _id: session._id });
      throw new InvalidSessionError();
    }
  
    return {
      accessToken: createAccessToken(user._id.toString()),
      refreshToken: newRefreshToken,
    };
  };
  
  export const logoutService = async (
    refreshToken: string,
  ) => {
    await AuthSession.deleteOne({
      tokenHash: hashRefreshToken(refreshToken),
    });
  };
  
  