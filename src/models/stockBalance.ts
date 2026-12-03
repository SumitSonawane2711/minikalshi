
import mongoose, { Schema, model, models } from "mongoose";

export interface IStockBalance {
  userId: mongoose.Types.ObjectId;
  marketId: mongoose.Types.ObjectId;
  type: "YES" | "NO";
  qty: number;
  lockedBalance: number;
}

const stockBalanceSchema = new Schema<IStockBalance>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    marketId: {
      type: Schema.Types.ObjectId,
      ref: "Market",
      required: true,
    },
    type: {
      type: String,
      enum: ["YES", "NO"],
      required: true,
    },
    qty: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    lockedBalance: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
  },
  { timestamps: true, versionKey: false }
);

stockBalanceSchema.index(
  { userId: 1, marketId: 1, type: 1 },
  { unique: true }
);

stockBalanceSchema.pre("validate", function () {
  if (this.lockedBalance > this.qty) {
    this.invalidate(
      "lockedBalance",
      "Locked quantity cannot exceed total quantity"
    );
  }
});

export const StockBalance =
  (models.StockBalance as mongoose.Model<IStockBalance>) ||
  model<IStockBalance>("StockBalance", stockBalanceSchema);
