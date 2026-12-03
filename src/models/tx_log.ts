
import { Schema, model, models } from "mongoose";

const transactionLogSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    marketId: {
      type: Schema.Types.ObjectId,
      ref: "Market",
      default: null,
    },
    type: {
      type: String,
      enum: [
        "ONRAMP",
        "OFFRAMP",
        "SPLIT",
        "MERGE",
        "CLAIM",
      ],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    qty: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value: number | null) =>
          value === null || Number.isSafeInteger(value),
        message: "Quantity must be a positive integer",
      },
    },
  },
  { timestamps: true, versionKey: false },
);

transactionLogSchema.index({
  userId: 1,
  createdAt: -1,
});

transactionLogSchema.index({
  marketId: 1,
  createdAt: -1,
});

export const TransactionLog =
  models.TransactionLog ||
  model("TransactionLog", transactionLogSchema, "tx_logs");
