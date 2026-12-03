
import type { Request, Response, NextFunction } from "express";
import { User } from "../models/users";

export const requireAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.authUserId;

    if (!userId) {
      res.status(401).json({ message: "Unauthorized" });
      return;
    }

    const user = await User.findById(userId).select("role");

    if (!user || user.role !== "ADMIN") {
      res.status(403).json({ message: "Admin access required" });
      return;
    }

    next();
  } catch (error) {
    console.error("Role verification failed:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
