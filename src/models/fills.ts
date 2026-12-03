
import { Schema, model, models } from "mongoose";

const fillSchema = new Schema(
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
    type: {
      type: String,
      enum: ["BUY", "SELL"],
      required: true,
    },
    isMaker: {
      type: Boolean,
      required: true,
    },
  },
  { timestamps: true, versionKey: false },
);

fillSchema.index({ userId: 1, createdAt: -1 });
fillSchema.index({ orderbookId: 1, createdAt: -1 });

export const Fill =
  models.Fill || model("Fill", fillSchema);
