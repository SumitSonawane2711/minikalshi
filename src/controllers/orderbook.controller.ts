import type { Request, Response } from "express";
import { getOrderbook } from "../services/orderbook.service";

export const getOrderbookController = async (
  req: Request,
  res: Response
) => {
  try {
    const { marketId } = req.params;
    const { stockType } = req.query;

    if (typeof marketId !== "string") {
      return res.status(400).json({
        message: "Invalid market ID",
      });
    }

    if (stockType !== "YES" && stockType !== "NO") {
      return res.status(400).json({
        message: "Invalid stock type",
      });
    }

    const orderbook = await getOrderbook(
      marketId,
      stockType
    );

    return res.status(200).json({
      message: "Orderbook fetched successfully",
      data: orderbook,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    if (
      ["Invalid market ID", "Invalid stock type"]
        .includes(message)
    ) {
      return res.status(400).json({ message });
    }

    if (
      ["Market not found", "Orderbook not found"]
        .includes(message)
    ) {
      return res.status(404).json({ message });
    }

    console.error("Failed to fetch orderbook:", error);

    return res.status(500).json({
      message: "Failed to fetch orderbook",
    });
  }
};