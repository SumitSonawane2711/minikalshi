import type { Request, Response } from "express";
import { placeOrder, cancelOrder } from "../services/order.service";


export const placeOrderController = async (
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

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        message: "Invalid request body",
      });
    }

    const { marketId, stockType, side, price, quantity } =
      req.body;

    const order = await placeOrder(userId, {
      marketId,
      stockType,
      side,
      price,
      quantity,
    });

    return res.status(201).json({
      message: "Order placed successfully",
      data: order,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error";

    const validationErrors = [
      "Invalid market ID",
      "Invalid stock type",
      "Invalid order side",
      "Invalid price",
      "Invalid quantity",
      "Invalid order amount",
    ];

    const conflictErrors = [
      "Market is not open for trading",
      "Insufficient wallet balance",
      "Insufficient available contracts",
      "Self-matching orders are not allowed",
    ];

    if (validationErrors.includes(message)) {
      return res.status(400).json({ message });
    }

    if (conflictErrors.includes(message)) {
      return res.status(409).json({ message });
    }

    console.error("Order placement failed:", error);

    return res.status(500).json({
      message: "Failed to place order",
    });
  }
};

export const cancelOrderController = async (
    req: Request,
    res: Response
  ) => {
    try {
      const userId = req.authUserId;
      const orderId = req.params.orderId;
      const side = req.body?.side;
  
      if (!userId) {
        return res.status(401).json({
          message: "Unauthorized",
        });
      }
  
      if (typeof orderId !== "string") {
        return res.status(400).json({
          message: "Invalid order ID",
        });
      }
  
      const order = await cancelOrder(
        userId,
        orderId,
        side
      );
  
      return res.status(200).json({
        message: "Order cancelled successfully",
        data: order,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown error";
  
      if (
        ["Invalid order ID", "Invalid order side"]
          .includes(message)
      ) {
        return res.status(400).json({ message });
      }
  
      if (message === "Order not found") {
        return res.status(404).json({ message });
      }
  
      if (message === "Order cannot be cancelled") {
        return res.status(409).json({ message });
      }
  
      console.error("Order cancellation failed:", error);
  
      return res.status(500).json({
        message: "Failed to cancel order",
      });
    }
  };