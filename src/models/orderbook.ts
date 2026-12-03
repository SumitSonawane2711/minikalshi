
import mongoose, { Schema, model, models } from "mongoose";

const orderbookSchema = new mongoose.Schema(
  {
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
  },
  { timestamps: true, versionKey: false },
);

 // MongoDB indexes
orderbookSchema.index(
  { marketId: 1, type: 1 },
  { unique: true },
);

export const Orderbook =
  models.Orderbook || model("Orderbook", orderbookSchema);
