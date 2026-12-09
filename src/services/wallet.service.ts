import mongoose from "mongoose";
import { User } from "../models/users";
import { TransactionLog } from "../models/tx_log";

const MAX_DEMO_TOPUP = 100_000_00;

export const addDemoBalance = async (
  userId: string,
  amount: unknown
) => {
  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > MAX_DEMO_TOPUP
  ) {
    throw new Error("Invalid amount");
  }

  return mongoose.connection.transaction(async (session) => {
    // Step 1: Add wallet balance
    const user = await User.findByIdAndUpdate(
      userId,
      { $inc: { rsBalance: amount } },
      { returnDocument: "after", session }
    );

    if (!user) {
      throw new Error("User not found");
    }

    // Step 2: Create transaction log
    await TransactionLog.create(
      [
        {
          userId,
          marketId: null,
          type: "ONRAMP",
          amount,
          qty: null,
        },
      ],
      { session }
    );

    return user;
  });
};


export const getWallet = async (userId: string) => {
  return User.findById(userId)
    .select("rsBalance lockedRsBalance")
    .lean();
};
