import { Types } from "mongoose";

export interface IOrder {
  orderbookId: Types.ObjectId;
  userId: Types.ObjectId;
  stockType: "YES" | "NO";
  price: number;
  qty: number;
  filledQty: number;
  status: "OPEN" | "PARTIAL" | "FILLED" | "CANCELLED";
  createdAt: Date;
  updatedAt: Date;
}