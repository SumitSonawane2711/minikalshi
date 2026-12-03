import type { Request, Response } from "express";
import {
  addDemoBalance,
  getWallet,
} from "../services/wallet.service";

export const onrampController = async (
  req: Request,
  res: Response
) => {
  try {
    if (process.env.NODE_ENV !== "development") {
      return res.status(403).json({
        message: "Demo top-up is disabled",
      });
    }

    const user = await addDemoBalance(
      req.authUserId!,
      req.body?.amount
    );

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      message: "Demo balance added successfully",
      wallet: {
        balance: user.rsBalance,
        lockedBalance: user.lockedRsBalance,
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Invalid amount"
    ) {
      return res.status(400).json({
        message: error.message,
      });
    }

    console.error("Onramp failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const getWalletController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = await getWallet(req.authUserId!);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      wallet: {
        balance: user.rsBalance,
        lockedBalance: user.lockedRsBalance,
      },
    });
  } catch (error) {
    console.error("Get wallet failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
