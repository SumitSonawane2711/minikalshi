
import type { Request, Response } from "express";
import { claimContracts, mergeContracts, splitContracts } from "../services/trading.service";

export const splitContractsController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;

    if (typeof marketId !== "string") {
      return res.status(400).json({
        message: "Invalid market ID",
      });
    }

    const result = await splitContracts(
      req.authUserId!,
      marketId,
      req.body?.quantity
    );

    return res.status(200).json({
      message: "Contracts split successfully",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (
      message === "Invalid market ID" ||
      message === "Invalid quantity"
    ) {
      return res.status(400).json({ message });
    }

    if (
      message === "Insufficient balance" ||
      message === "Market is not open for trading"
    ) {
      return res.status(409).json({ message });
    }

    console.error("Split contracts failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};


export const mergeContractsController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;

    if (typeof marketId !== "string") {
      return res.status(400).json({
        message: "Invalid market ID",
      });
    }

    const result = await mergeContracts(
      req.authUserId!,
      marketId,
      req.body?.quantity
    );

    return res.status(200).json({
      message: "Contracts merged successfully",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (
      message === "Invalid market ID" ||
      message === "Invalid quantity"
    ) {
      return res.status(400).json({ message });
    }

    if (
      message === "Market unavailable for merge" ||
      message === "Insufficient available YES contracts" ||
      message === "Insufficient available NO contracts"
    ) {
      return res.status(409).json({ message });
    }

    if (message === "User not found") {
      return res.status(404).json({ message });
    }

    console.error("Merge contracts failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const claimContractsController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.authUserId;
    const { marketId } = req.params;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    if (typeof marketId !== "string") {
      return res.status(400).json({
        message: "Invalid market ID",
      });
    }

    const result = await claimContracts(
      userId,
      marketId
    );

    return res.status(200).json({
      message: "Contracts claimed successfully",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    if (message === "Invalid market ID") {
      return res.status(400).json({ message });
    }

    const conflictErrors = [
      "Market is not resolved",
      "Market has unsettled orders",
      "No winning contracts to claim",
      "Winning contracts are locked",
    ];

    if (conflictErrors.includes(message)) {
      return res.status(409).json({ message });
    }

    console.error("Claim failed:", error);

    return res.status(500).json({
      message: "Failed to claim contracts",
    });
  }
};