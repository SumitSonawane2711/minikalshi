import mongoose from "mongoose";
import { User } from "../models/users";
import { StockBalance } from "../models/stockBalance";

interface SettlementInput {
  buyerId: string;
  sellerId: string;
  marketId: string;
  stockType: "YES" | "NO";
  buyPrice: number;
  executionPrice: number;
  quantity: number;
}

export const settleTrade = async (
    input: SettlementInput,
    session: mongoose.ClientSession
  ) => {
    const {
      buyerId,
      sellerId,
      marketId,
      stockType,
      buyPrice,
      executionPrice,
      quantity,
    } = input;
  
    const reservedAmount = buyPrice * quantity;
    const tradeAmount = executionPrice * quantity;
    const refundAmount = reservedAmount - tradeAmount;
  
    if (
      !Number.isSafeInteger(reservedAmount) ||
      !Number.isSafeInteger(tradeAmount) ||
      tradeAmount <= 0 ||
      refundAmount < 0
    ) {
      throw new Error("Invalid settlement amount");
    }
  
    if (buyerId === sellerId) {
      throw new Error("Self-matching orders are not allowed");
    }
  
    // Settlement operations will go here

    const buyer = await User.findOneAndUpdate(
        {
          _id: buyerId,
          lockedRsBalance: { $gte: reservedAmount },
        },
        {
          $inc: {
            lockedRsBalance: -reservedAmount,
            rsBalance: refundAmount,
          },
        },
        {
          returnDocument: "after",
          session,
        }
      );
      
      if (!buyer) {
        throw new Error("Insufficient locked funds");
      }

      const sellerStock = await StockBalance.findOneAndUpdate(
        {
          userId: sellerId,
          marketId,
          type: stockType,
          qty: { $gte: quantity },
          lockedBalance: { $gte: quantity },
        },
        {
          $inc: {
            qty: -quantity,
            lockedBalance: -quantity,
          },
        },
        {
          returnDocument: "after",
          session,
        }
      );
      
      if (!sellerStock) {
        throw new Error("Insufficient locked contracts");
      }

      const seller = await User.findByIdAndUpdate(
        sellerId,
        {
          $inc: {
            rsBalance: tradeAmount,
          },
        },
        {
          returnDocument: "after",
          session,
        }
      );
      
      if (!seller) {
        throw new Error("Seller not found");
      }

      const buyerStock = await StockBalance.findOneAndUpdate(
        {
          userId: buyerId,
          marketId,
          type: stockType,
        },
        {
          $inc: {
            qty: quantity,
          },
          $setOnInsert: {
            userId: buyerId,
            marketId,
            type: stockType,
            lockedBalance: 0,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          session,
        }
      );
      
      if (!buyerStock) {
        throw new Error("Failed to credit buyer contracts");
      }

      return {
        quantity,
        executionPrice,
        tradeAmount,
        reservedAmount,
        refundAmount,
      };
  };