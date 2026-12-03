import type { Request, Response } from "express";
import { getUserFills } from "../services/fill.service";

export const getUserFillsController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.authUserId;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const { page, limit } = req.query;

    if (
      page !== undefined &&
      (typeof page !== "string" || !/^\d+$/.test(page))
    ) {
      return res.status(400).json({
        message: "Invalid page",
      });
    }

    if (
      limit !== undefined &&
      (typeof limit !== "string" || !/^\d+$/.test(limit))
    ) {
      return res.status(400).json({
        message: "Invalid limit",
      });
    }

    const result = await getUserFills(
      userId,
      Number(page ?? 1),
      Number(limit ?? 20)
    );

    return res.status(200).json({
      message: "Fills fetched successfully",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    if (
      ["Invalid page", "Invalid limit"].includes(message)
    ) {
      return res.status(400).json({ message });
    }

    console.error("Failed to fetch fills:", error);

    return res.status(500).json({
      message: "Failed to fetch fills",
    });
  }
};