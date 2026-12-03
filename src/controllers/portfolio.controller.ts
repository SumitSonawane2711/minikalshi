import type { Request, Response } from "express";
import { getUserPortfolio } from "../services/portfolio.service";

export const getPortfolioController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.authUserId;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const portfolio = await getUserPortfolio(userId);

    return res.status(200).json({
      message: "Portfolio fetched successfully",
      data: portfolio,
    });
  } catch (error) {
    console.error("Failed to fetch portfolio:", error);

    return res.status(500).json({
      message: "Failed to fetch portfolio",
    });
  }
};