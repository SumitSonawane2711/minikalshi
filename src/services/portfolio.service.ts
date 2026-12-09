import type { Types } from "mongoose";
import type { IMarket } from "../models/markets";
import { StockBalance } from "../models/stockBalance";

interface Holding {
  quantity: number;
  lockedQuantity: number;
  availableQuantity: number;
}

interface MarketPortfolio {
  marketId: string;
  title: string;
  status: string;
  resolution: "YES" | "NO" | null;
  tradingEndsAt: Date;
  YES: Holding;
  NO: Holding;
}

type PopulatedMarket = Pick<
  IMarket,
  "title" | "status" | "resolution" | "tradingEndsAt"
> & {
  _id: Types.ObjectId;
};

const emptyHolding = (): Holding => ({
  quantity: 0,
  lockedQuantity: 0,
  availableQuantity: 0,
});


export const getUserPortfolio = async (
    userId: string
  ) => {
    // 1. Fetch user holdings
    const balances = await StockBalance.find({
      userId,
      qty: { $gt: 0 },
    })
      .populate<{ marketId: PopulatedMarket | null }>({
        path: "marketId",
        select: "title status resolution tradingEndsAt",
      })
      .lean();
  
    const portfolio = new Map<string, MarketPortfolio>();
  
    // 2. Group holdings by market
    for (const balance of balances) {
      const market = balance.marketId;
  
      if (!market) {
        continue;
      }
  
      const marketId = market._id.toString();
  
      // 3. Initialize market portfolio
      if (!portfolio.has(marketId)) {
        portfolio.set(marketId, {
          marketId,
          title: market.title,
          status: market.status,
          resolution: market.resolution,
          tradingEndsAt: market.tradingEndsAt,
          YES: emptyHolding(),
          NO: emptyHolding(),
        });
      }
  
      // 4. Calculate holdings
      const holding: Holding = {
        quantity: balance.qty,
        lockedQuantity: balance.lockedBalance,
        availableQuantity:
          balance.qty - balance.lockedBalance,
      };
  
      const position = portfolio.get(marketId)!;
  
      // 5. Assign YES or NO holdings
      if (balance.type === "YES") {
        position.YES = holding;
      } else {
        position.NO = holding;
      }
    }
  
    // 6. Convert Map into array
    return Array.from(portfolio.values());
  };
  