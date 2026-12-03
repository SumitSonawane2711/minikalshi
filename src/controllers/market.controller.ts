import type { Request, Response } from "express";
import { approveMarket, closeMarket, createMarket, getMarketById, getMarkets, getMyMarkets, rejectMarket, resolveMarket } from "../services/market.service";

export const createMarketController = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.authUserId!;

    const market = await createMarket(userId, req.body);

    return res.status(201).json({
      message: "Market created successfully",
      market: {
        id: market.id,
        title: market.title,
        status: market.status,
        totalIssued: market.totalIssued,
        resolution: market.resolution,
      },
    });
  } catch (error) {
    if (error instanceof Error &&
        (error.message.startsWith("Title must") ||
         error.message.startsWith("Trading end date"))) {
      return res.status(400).json({ message: error.message });
    }

    console.error("Create market failed:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};



export const getMarketsController = async (
  req: Request,
  res: Response
) => {
  try {
    const result = await getMarkets({
      page: req.query.page as string | undefined,
      limit: req.query.limit as string | undefined,
      status: req.query.status as string | undefined,
    });

    return res.status(200).json({
      message: "Markets fetched successfully",
      ...result,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "Invalid pagination parameters" ||
        error.message === "Invalid market status")
    ) {
      return res.status(400).json({
        message: error.message,
      });
    }

    console.error("Fetch markets failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};



export const getMarketByIdController = async (
    req: Request,
    res: Response
  ) => {
    try {
      const marketId = req.params.marketId;
  
      if (typeof marketId !== "string") {
        return res.status(400).json({
          message: "Invalid market ID",
        });
      }
  
      const market = await getMarketById(marketId);
  
      if (!market) {
        return res.status(404).json({
          message: "Market not found",
        });
      }
  
      return res.status(200).json({
        message: "Market fetched successfully",
        market,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Invalid market ID"
      ) {
        return res.status(400).json({
          message: error.message,
        });
      }
  
      console.error("Fetch market failed:", error);
  
      return res.status(500).json({
        message: "Internal server error",
      });
    }
  };
  


export const getMyMarketsController = async (
    req: Request,
    res: Response
  ) => {
    try {
      const userId = req.authUserId!;
  
      const markets = await getMyMarkets(userId);
  
      return res.status(200).json({
        message: "My markets fetched successfully",
        markets,
      });
    } catch (error) {
      console.error("Fetch my markets failed:", error);
  
      return res.status(500).json({
        message: "Internal server error",
      });
    }
  };



export const approveMarketController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;

    if (typeof marketId !== "string") {
      return res.status(400).json({
        message: "Invalid market ID",
      });
    }

    const market = await approveMarket(marketId);

    if (!market) {
      return res.status(409).json({
        message: "Market is not pending, does not exist, or trading has ended",
      });
    }

    return res.status(200).json({
      message: "Market approved successfully",
      market,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Invalid market ID"
    ) {
      return res.status(400).json({ message: error.message });
    }

    console.error("Approve market failed:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};



export const rejectMarketController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;

    if (typeof marketId !== "string") {
      return res.status(400).json({ message: "Invalid market ID" });
    }

    const market = await rejectMarket(marketId);

    if (!market) {
      return res.status(409).json({
        message: "Market not found or cannot be rejected",
      });
    }

    return res.status(200).json({
      message: "Market rejected successfully",
      market,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid market ID") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Reject market failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const closeMarketController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;

    if (typeof marketId !== "string") {
      return res.status(400).json({ message: "Invalid market ID" });
    }

    const market = await closeMarket(marketId);

    if (!market) {
      return res.status(409).json({
        message: "Market not found or is not OPEN",
      });
    }

    return res.status(200).json({
      message: "Market closed successfully",
      market,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid market ID") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Close market failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const resolveMarketController = async (
  req: Request,
  res: Response
) => {
  try {
    const marketId = req.params.marketId;
    const { resolution } = req.body ?? {};

    if (typeof marketId !== "string") {
      return res.status(400).json({ message: "Invalid market ID" });
    }

    if (resolution !== "YES" && resolution !== "NO") {
      return res.status(400).json({
        message: "Resolution must be YES or NO",
      });
    }

    const market = await resolveMarket(marketId, resolution);

    if (!market) {
      return res.status(409).json({
        message: "Market not found or is not CLOSED",
      });
    }

    return res.status(200).json({
      message: "Market resolved successfully",
      market,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Invalid market ID"
    ) {
      return res.status(400).json({ message: error.message });
    }

    console.error("Resolve market failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

  