
import mongoose, { Schema, model, models } from "mongoose";

const bidSchema = new mongoose.Schema(
  {
    orderbookId: {
      type: Schema.Types.ObjectId,
      ref: "Orderbook",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    stockType: {
      type: String,
      enum: ["YES", "NO"],
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
      validate: Number.isSafeInteger,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    filledQty: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    status: {
      type: String,
      enum: ["OPEN", "PARTIAL", "FILLED", "CANCELLED"],
      default: "OPEN",
    },
  },
  { timestamps: true, versionKey: false },
);

bidSchema.index({
  orderbookId: 1,
  status: 1,
  price: -1,
  createdAt: 1,
  _id: 1,
});

bidSchema.index({ userId: 1, createdAt: -1 });

bidSchema.pre("validate", function () {
  if (this.filledQty > this.qty) {
    this.invalidate(
      "filledQty",
      "Filled quantity cannot exceed order quantity",
    );
  }
});

export const Bid =
  models.Bid || model("Bid", bidSchema);
