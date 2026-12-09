
import mongoose from "mongoose";
import { Market } from "../models/markets";
import { User } from "../models/users";
import { StockBalance } from "../models/stockBalance";
import { TransactionLog } from "../models/tx_log";
import { Orderbook } from "../models/orderbook";
import { Bid } from "../models/bids";
import { Ask } from "../models/asks";

const PRICE_PER_PAIR = 100; // 100 paise = ₹1
const MAX_SPLIT_QUANTITY = 10000;

export const splitContracts = async (
  userId: string,
  marketId: string,
  quantity: unknown
) => {
  // 1. Validate market ID
  if (!mongoose.isValidObjectId(marketId)) {
    throw new Error("Invalid market ID");
  }

  // 2. Validate quantity
  if (
    typeof quantity !== "number" ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    quantity > MAX_SPLIT_QUANTITY
  ) {
    throw new Error("Invalid quantity");
  }

  const cost = quantity * PRICE_PER_PAIR;

  // 3. Execute operations in one transaction
  return mongoose.connection.transaction(async (session) => {
    // 4. Check market and increase issued pairs
    const market = await Market.findOneAndUpdate(
      {
        _id: marketId,
        status: "OPEN",
        tradingEndsAt: { $gt: new Date() },
      },
      {
        $inc: { totalIssued: quantity },
      },
      {
        returnDocument: "after",
        session,
      }
    );

    if (!market) {
      throw new Error("Market is not open for trading");
    }

    // 5. Deduct wallet balance
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        rsBalance: { $gte: cost },
      },
      {
        $inc: { rsBalance: -cost },
      },
      {
        returnDocument: "after",
        session,
      }
    );

    if (!user) {
      throw new Error("Insufficient balance");
    }

    // 6. Create/update YES and NO balances
    const balances = [];

    for (const type of ["YES", "NO"] as const) {
      const balance = await StockBalance.findOneAndUpdate(
        {
          userId,
          marketId,
          type,
        },
        {
          $inc: { qty: quantity },
          $setOnInsert: {
            userId,
            marketId,
            type,
            lockedBalance: 0,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          session,
        }
      );

      if (!balance) {
        throw new Error("Failed to update stock balance");
      }

      balances.push(balance);
    }

        // 7. Record split transaction
        await TransactionLog.create(
          [
            {
              userId,
              marketId,
              type: "SPLIT",
              amount: cost,
              qty: quantity,
            },
          ],
          { session }
        );
    
        // 8. Return result
    return {
      marketId,
      quantity,
      cost,
      walletBalance: user.rsBalance,
      yesQuantity: balances[0]!.qty,
      noQuantity: balances[1]!.qty,
      totalIssued: market.totalIssued,
    };
  });
};


export const mergeContracts = async (
  userId: string,
  marketId: string,
  quantity: unknown
) => {
  // 1. Validate market ID
  if (!mongoose.isValidObjectId(marketId)) {
    throw new Error("Invalid market ID");
  }

  // 2. Validate quantity
  if (
    typeof quantity !== "number" ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    quantity > MAX_SPLIT_QUANTITY
  ) {
    throw new Error("Invalid quantity");
  }

  const amount = quantity * PRICE_PER_PAIR;

  // 3. Start transaction
  return mongoose.connection.transaction(async (session) => {
    // 4. Validate market and reduce issued pairs
    const market = await Market.findOneAndUpdate(
      {
        _id: marketId,
        status: "OPEN",
        tradingEndsAt: { $gt: new Date() },
        totalIssued: { $gte: quantity },
      },
      {
        $inc: { totalIssued: -quantity },
      },
      {
        returnDocument: "after",
        session,
      }
    );

    if (!market) {
      throw new Error("Market unavailable for merge");
    }

    // 5. Deduct available YES and NO contracts
    const balances = [];

    for (const type of ["YES", "NO"] as const) {
      const balance = await StockBalance.findOneAndUpdate(
        {
          userId,
          marketId,
          type,
          $expr: {
            $gte: [
              { $subtract: ["$qty", "$lockedBalance"] },
              quantity,
            ],
          },
        },
        {
          $inc: { qty: -quantity },
        },
        {
          returnDocument: "after",
          session,
        }
      );

      if (!balance) {
        throw new Error(`Insufficient available ${type} contracts`);
      }

      balances.push(balance);
    }

    // 6. Credit wallet balance
    const user = await User.findByIdAndUpdate(
      userId,
      {
        $inc: { rsBalance: amount },
      },
      {
        returnDocument: "after",
        session,
      }
    );

    if (!user) {
      throw new Error("User not found");
    }

    // 7. Record merge transaction
    await TransactionLog.create(
      [
        {
          userId,
          marketId,
          type: "MERGE",
          amount,
          qty: quantity,
        },
      ],
      { session }
    );

    // 8. Return result
    return {
      marketId,
      quantity,
      amount,
      walletBalance: user.rsBalance,
      yesQuantity: balances[0]!.qty,
      noQuantity: balances[1]!.qty,
      totalIssued: market.totalIssued,
    };
  });
};



export const claimContracts = async (
  userId: string,
  marketId: string
) => {
  if (!mongoose.isValidObjectId(marketId)) {
    throw new Error("Invalid market ID");
  }

  return mongoose.connection.transaction(async (session) => {
    // 1. Find resolved market
    const market = await Market.findOne({
      _id: marketId,
      status: "RESOLVED",
    }).session(session);

    if (!market) {
      throw new Error("Market is not resolved");
    }

    const winningType = market.resolution;

    if (winningType !== "YES" && winningType !== "NO") {
      throw new Error("Invalid market resolution");
    }

    // 2. Ensure all active orders are cancelled
    const orderbooks = await Orderbook.find({
      marketId,
    }).session(session);

    const orderbookIds = orderbooks.map(
      (orderbook) => orderbook._id
    );

    const activeOrderFilter = {
      orderbookId: { $in: orderbookIds },
      status: { $in: ["OPEN", "PARTIAL"] } as const,
    };

    const activeBid = await Bid.exists(
      activeOrderFilter
    ).session(session);

    const activeAsk = await Ask.exists(
      activeOrderFilter
    ).session(session);

    if (activeBid || activeAsk) {
      throw new Error("Market has unsettled orders");
    }

    // 3. Find winning contracts
    const stock = await StockBalance.findOne({
      userId,
      marketId,
      type: winningType,
      qty: { $gt: 0 },
    }).session(session);

    if (!stock) {
      throw new Error("No winning contracts to claim");
    }

    if (stock.lockedBalance !== 0) {
      throw new Error("Winning contracts are locked");
    }

    // 4. Calculate payout
    const quantity = stock.qty;
    const amount = quantity * 100;

    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      throw new Error("Invalid claim amount");
    }

    // 5. Consume winning contracts
    const claimedStock =
      await StockBalance.findOneAndUpdate(
        {
          _id: stock._id,
          qty: quantity,
          lockedBalance: 0,
        },
        {
          $set: {
            qty: 0,
          },
        },
        {
          returnDocument: "after",
          session,
        }
      );

    if (!claimedStock) {
      throw new Error("Failed to claim contracts");
    }

    // 6. Credit user wallet
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        rsBalance: {
          $lte: Number.MAX_SAFE_INTEGER - amount,
        },
      },
      {
        $inc: {
          rsBalance: amount,
        },
      },
      {
        returnDocument: "after",
        session,
      }
    );

    if (!user) {
      throw new Error("Failed to credit wallet");
    }

    // 7. Create transaction log
    await TransactionLog.create(
      [
        {
          userId,
          marketId,
          type: "CLAIM",
          amount,
          qty: quantity,
        },
      ],
      { session }
    );

    // 8. Return claim details
    return {
      marketId,
      winningType,
      claimedQuantity: quantity,
      amount,
      walletBalance: user.rsBalance,
    };
  });
};
