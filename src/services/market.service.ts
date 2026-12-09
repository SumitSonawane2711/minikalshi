
import mongoose from "mongoose";
import { Market, type IMarket } from "../models/markets";
import { Orderbook } from "../models/orderbook";
import { cancelMarketOrders } from "./order.service";

interface CreateMarketInput {
  title: string;
  tradingEndsAt: string;
}

export const createMarket = async (
  userId: string,
  input: CreateMarketInput
) => {
  const title = input.title?.trim();
  const tradingEndsAt = new Date(input.tradingEndsAt);

  if (!title || title.length < 10 || title.length > 200) {
    throw new Error("Title must be between 10 and 200 characters");
  }

  if (
    Number.isNaN(tradingEndsAt.getTime()) ||
    tradingEndsAt <= new Date()
  ) {
    throw new Error("Trading end date must be in the future");
  }

  return Market.create({
    title,
    creatorId: new mongoose.Types.ObjectId(userId),
    tradingEndsAt,
    status: "PENDING",
    totalIssued: 0,
    resolution: null,
  });
};


type MarketStatus = IMarket["status"];

interface GetMarketsInput {
  page?: string;
  limit?: string;
  status?: string;
}

export const getMarkets = async (input: GetMarketsInput) => {
  const page = Number(input.page ?? 1);
  const limit = Number(input.limit ?? 10);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new Error("Invalid pagination parameters");
  }

  const allowedStatuses: IMarket["status"][] = [
    "OPEN",
    "CLOSED",
    "RESOLVED",
  ];
  const status = input.status ?? "OPEN";

  if (!allowedStatuses.includes(status as IMarket["status"])) {
    throw new Error("Invalid market status");
  }

  const filter: { status: IMarket["status"] } = {
  status: status as IMarket["status"],
};

  const skip = (page - 1) * limit;

  const [markets, total] = await Promise.all([
    Market.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  
    Market.countDocuments(filter),
  ]);

  return {
    markets,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};


export const getMarketById = async (marketId: string) => {
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    const market = await Market.findOne({
      _id: marketId,
      status: { $in: ["OPEN", "CLOSED", "RESOLVED"] },
    }).lean();
  
    if (!market) {
      return null;
    }
  
    return market;
  };


  export const getMyMarkets = async (userId: string) => {
    const markets = await Market.find({
      creatorId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ createdAt: -1 })
      .lean();
  
    return markets;
  };
  



  export const approveMarket = async (marketId: string) => {
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    return mongoose.connection.transaction(async (session) => {
      // 1. Approve market
      const market = await Market.findOneAndUpdate(
        {
          _id: marketId,
          status: "PENDING",
          tradingEndsAt: { $gt: new Date() },
        },
        {
          $set: { status: "OPEN" },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        }
      );
  
      if (!market) {
        return null;
      }
  
      // 2. Initialize YES and NO orderbooks
      await Orderbook.create(
        [
          {
            marketId: market._id,
            type: "YES",
          },
          {
            marketId: market._id,
            type: "NO",
          },
        ],
        {
          session,
          ordered: true,
        }
      );
  
      // 3. Return approved market
      return market;
    });
  };  


export const rejectMarket = async (marketId: string) => {
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    return Market.findOneAndUpdate(
      {
        _id: marketId,
        status: "PENDING",
      },
      {
        $set: { status: "REJECTED" },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );
  };
  



  export const closeMarket = async (
    marketId: string
  ) => {
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    return mongoose.connection.transaction(async (session) => {
      // 1. Close market
      const market = await Market.findOneAndUpdate(
        {
          _id: marketId,
          status: "OPEN",
        },
        {
          $set: {
            status: "CLOSED",
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        }
      );
  
      if (!market) {
        return null;
      }
  
      // 2. Cancel all active orders
      await cancelMarketOrders(
        marketId,
        session
      );
  
      // 3. Return closed market
      return market;
    });
  };
  
  

  
  export const resolveMarket = async (
    marketId: string,
    resolution: "YES" | "NO"
  ) => {
    if (!mongoose.isValidObjectId(marketId)) {
      throw new Error("Invalid market ID");
    }
  
    if (resolution !== "YES" && resolution !== "NO") {
      throw new Error("Resolution must be YES or NO");
    }
  
    return Market.findOneAndUpdate(
      {
        _id: marketId,
        status: "CLOSED",
      },
      {
        $set: {
          status: "RESOLVED",
          resolution,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );
  };
  
  

