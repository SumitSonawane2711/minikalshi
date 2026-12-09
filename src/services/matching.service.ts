import mongoose from "mongoose";
import { Bid } from "../models/bids";
import { Ask } from "../models/asks";
import { Fill } from "../models/fills";

interface MatchingInput {
    userId: string;
    orderbookId: mongoose.Types.ObjectId;
    side: "BUY" | "SELL";
    price: number;
    quantity: number;
  }

  const findMatchingOrders = async (
    input: MatchingInput,
    session: mongoose.ClientSession
  ) => {
    const { orderbookId, side, price } = input;
  
    const filter = {
      orderbookId,
      status: { $in: ["OPEN", "PARTIAL"] as const },
    };
  
    if (side === "BUY") {
      return Ask.find({
        ...filter,
        price: { $lte: price },
      })
        .sort({
          price: 1,
          createdAt: 1,
          _id: 1,
        })
        .session(session);
    }
  
    return Bid.find({
      ...filter,
      price: { $gte: price },
    })
      .sort({
        price: -1,
        createdAt: 1,
        _id: 1,
      })
      .session(session);
  };

  interface OrderMatch {
    makerOrderId: mongoose.Types.ObjectId;
    makerUserId: mongoose.Types.ObjectId;
    price: number;
    quantity: number;
  }


export const calculateMatches = async (
    input: MatchingInput,
    session: mongoose.ClientSession
  ) => {
    const orders = await findMatchingOrders(input, session);
  
    let remainingQty = input.quantity;
  
    const matches: OrderMatch[] = [];
  
    for (const order of orders) {
      if (remainingQty === 0) {
        break;
      }
  
      // 1. Calculate available order quantity
      const availableQty = order.qty - order.filledQty;
  
      if (availableQty <= 0) {
        continue;
      }
  
      // 2. Prevent self-matching
      if (order.userId.toString() === input.userId) {
        throw new Error(
          "Self-matching orders are not allowed"
        );
      }
  
      // 3. Calculate matching quantity
      const matchedQty = Math.min(
        remainingQty,
        availableQty
      );
  
      // 4. Record planned match
      matches.push({
        makerOrderId: order._id,
        makerUserId: order.userId,
        price: order.price,
        quantity: matchedQty,
      });
  
      // 5. Reduce remaining quantity
      remainingQty -= matchedQty;
    }
  
    return {
      matches,
      filledQty: input.quantity - remainingQty,
      remainingQty,
    };
  };

  const getOrderStatus = (
    qty: number,
    filledQty: number
  ): "OPEN" | "PARTIAL" | "FILLED" => {
    if (filledQty === 0) {
      return "OPEN";
    }
  
    if (filledQty === qty) {
      return "FILLED";
    }
  
    return "PARTIAL";
  };


export const updateOrderFill = async (
    orderId: mongoose.Types.ObjectId,
    side: "BUY" | "SELL",
    matchedQty: number,
    session: mongoose.ClientSession
  ) => {
    const OrderModel = side === "BUY" ? Bid : Ask;
  
    if (
      !Number.isSafeInteger(matchedQty) ||
      matchedQty <= 0
    ) {
      throw new Error("Invalid matched quantity");
    }
  
    // 1. Find active order
    const order = await OrderModel.findOne({
      _id: orderId,
      status: { $in: ["OPEN", "PARTIAL"] },
    }).session(session);
  
    if (!order) {
      throw new Error("Active order not found");
    }
  
    // 2. Calculate new filled quantity
    const newFilledQty = order.filledQty + matchedQty;
  
    if (newFilledQty > order.qty) {
      throw new Error("Filled quantity exceeds order quantity");
    }
  
    // 3. Calculate new status
    const status = getOrderStatus(
      order.qty,
      newFilledQty
    );
  
    // 4. Update order
    const updatedOrder = await OrderModel.findOneAndUpdate(
      {
        _id: orderId,
        filledQty: order.filledQty,
        status: { $in: ["OPEN", "PARTIAL"] },
      },
      {
        $inc: {
          filledQty: matchedQty,
        },
        $set: {
          status,
        },
      },
      {
        returnDocument: "after",
        session,
      }
    );
  
    if (!updatedOrder) {
      throw new Error("Failed to update order");
    }
  
    return updatedOrder;
  };

  
  interface CreateFillsInput {
    orderbookId: mongoose.Types.ObjectId;
    buyerId: string;
    sellerId: string;
    price: number;
    quantity: number;
    takerSide: "BUY" | "SELL";
  }


export const createTradeFills = async (
    input: CreateFillsInput,
    session: mongoose.ClientSession
  ) => {
    const {
      orderbookId,
      buyerId,
      sellerId,
      price,
      quantity,
      takerSide,
    } = input;
  
    const fills = await Fill.create(
      [
        {
          orderbookId,
          userId: buyerId,
          price,
          qty: quantity,
          type: "BUY",
          isMaker: takerSide === "SELL",
        },
        {
          orderbookId,
          userId: sellerId,
          price,
          qty: quantity,
          type: "SELL",
          isMaker: takerSide === "BUY",
        },
      ],
      {
        session,
        ordered: true,
      }
    );
  
    return fills;
  };
  
  