import mongoose, { Model, model, models } from "mongoose";

export interface IUser {
  email: string;
  password: string;
  role: "USER" | "ADMIN";
  rsBalance: number;
  lockedRsBalance: number;
}

const userSchema = new mongoose.Schema<IUser>(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        password: {
            type: String,
            required: true,
            select: false,
          },
          role: {
            type: String,
            enum: ["USER", "ADMIN"],
            default: "USER",
          },
          rsBalance: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger,
          },
          lockedRsBalance: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isSafeInteger,
          },

 },
 { timestamps: true, versionKey: false }

)

export const User = models.User as Model<IUser> || model("User", userSchema)