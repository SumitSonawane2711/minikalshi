import mongoose from "mongoose";
import { Market } from "../models/markets";
import { Orderbook } from "../models/orderbook";
import { Bid } from "../models/bids";
import { Ask } from "../models/asks";

interface PriceLevel {
  price: number;
  quantity: number;
}

const getPriceLevels = async (
    orderbookId: mongoose.Types.ObjectId,
    side: "BUY" | "SELL"
  ): Promise<PriceLevel[]> => {
    const OrderModel = side === "BUY" ? Bid : Ask;
  
    return OrderModel.aggregate([
      {
        $match: {
          orderbookId,
          status: { $in: ["OPEN", "PARTIAL"] },
        },
      },
      {
        $project: {
          price: 1,
          remainingQty: {
            $subtract: ["$qty", "$filledQty"],
          },
        },
      },
      {
        $match: {
          remainingQty: { $gt: 0 },
        },
      },
      {
        $group: {
          _id: "$price",
          quantity: {
            $sum: "$remainingQty",
          },
        },
      },
      {
        $project: {
          _id: 0,
          price: "$_id",
          quantity: 1,
        },
      },
      {
        $sort: {
          price: side === "BUY" ? -1 : 1,
        },
      },
    ]);
  };


export const getOrderbook = async (
    marketId: string,
    stockType: "YES" | "NO"
  ) => {
    // 1. Validate input
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    if (stockType !== "YES" && stockType !== "NO") {
      throw new Error("Invalid stock type");
    }
  
    // 2. Find public market
    const market = await Market.findOne({
      _id: marketId,
      status: {
        $in: ["OPEN", "CLOSED", "RESOLVED"],
      },
    });
  
    if (!market) {
      throw new Error("Market not found");
    }
  
    // 3. Find associated orderbook
    const orderbook = await Orderbook.findOne({
      marketId,
      type: stockType,
    });
  
    if (!orderbook) {
      throw new Error("Orderbook not found");
    }
  
    // 4. Fetch aggregated price levels
    const [bids, asks] = await Promise.all([
      getPriceLevels(orderbook._id, "BUY"),
      getPriceLevels(orderbook._id, "SELL"),
    ]);
  
    // 5. Calculate best prices
    const bestBid = bids[0]?.price ?? null;
    const bestAsk = asks[0]?.price ?? null;
  
    const spread =
      bestBid !== null && bestAsk !== null
        ? bestAsk - bestBid
        : null;
  
    // 6. Return orderbook
    return {
      marketId,
      orderbookId: orderbook._id,
      stockType,
      bids,
      asks,
      bestBid,
      bestAsk,
      spread,
    };
  };
  