import mongoose from "mongoose";

mongoose.connect(process.env.MONGODB_URI as string);

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true },
    password: { type: String, required: true },
})

export const UserModel = mongoose.model("users", UserSchema);