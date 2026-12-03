import mongoose, { model, models, Schema } from "mongoose";



export interface IMarket {
  title: string;
  creatorId: mongoose.Types.ObjectId;
  tradingEndsAt: Date;
  status: "PENDING" | "OPEN" | "CLOSED" | "RESOLVED" | "REJECTED";
  totalIssued: number;
  resolution: "YES" | "NO" | null;
}

const marketSchema = new mongoose.Schema<IMarket>({
   
    creatorId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      title: {
        type: String,
        required: true,
        trim: true,
      },
      totalIssued: {
        type: Number,
        default: 0,
        min: 0,
        validate: Number.isSafeInteger,
      },
      status: {
        type: String,
        enum: [
          "PENDING",
          "OPEN",
          "CLOSED",
          "RESOLVED",
          "REJECTED",
        ],
        default: "PENDING",
      },
      tradingEndsAt: {
        type: Date,
        required: true,
      },
      resolution: {
        type: String,
        enum: ["YES", "NO"],
        default: null,
      },
    },
    { timestamps: true, versionKey: false },
  );

  // MongoDB indexes

  marketSchema.index({ status: 1, tradingEndsAt: 1 });
marketSchema.index({ creatorId: 1 });


export const Market =
  (models.Market as mongoose.Model<IMarket>) ||
  model<IMarket>("Market", marketSchema);