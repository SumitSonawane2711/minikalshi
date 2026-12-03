
import { Schema, model, models, type Model, Types } from "mongoose";

export interface IAuthSession {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
}

const authSessionSchema = new Schema<IAuthSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "auth_sessions",
  },
);

// Expired sessions are eventually removed by MongoDB.
authSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

export const AuthSession: Model<IAuthSession> =
  (models.AuthSession as Model<IAuthSession> | undefined) ??
  model<IAuthSession>("AuthSession", authSessionSchema);
