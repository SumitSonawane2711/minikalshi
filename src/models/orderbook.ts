
import mongoose, { Schema, model, models } from "mongoose";

export interface IOrderbook {
  marketId: mongoose.Types.ObjectId;
  type: "YES" | "NO";
}

const orderbookSchema = new mongoose.Schema<IOrderbook>(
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
  (models.Orderbook as mongoose.Model<IOrderbook>) ||
  model<IOrderbook>("Orderbook", orderbookSchema);
