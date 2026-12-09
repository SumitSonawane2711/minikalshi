import mongoose from "mongoose";
import { Market } from "../models/markets";
import { Orderbook } from "../models/orderbook";
import { User } from "../models/users";
import { StockBalance } from "../models/stockBalance";
import { Bid } from "../models/bids";
import { Ask } from "../models/asks";
import {
    calculateMatches,
    updateOrderFill,
    createTradeFills,
  } from "./matching.service";
  
  import { settleTrade } from "./settlement.service";

interface PlaceOrderInput {
  marketId: string;
  stockType: "YES" | "NO";
  side: "BUY" | "SELL";
  price: number;
  quantity: number;
}

const validateOrderInput = (input: PlaceOrderInput) => {
    const { marketId, stockType, side, price, quantity } = input;
  
    if (
      typeof marketId !== "string" ||
      !mongoose.isValidObjectId(marketId)
    ) {
      throw new Error("Invalid market ID");
    }
  
    if (stockType !== "YES" && stockType !== "NO") {
      throw new Error("Invalid stock type");
    }
  
    if (side !== "BUY" && side !== "SELL") {
      throw new Error("Invalid order side");
    }
  
    if (
      !Number.isSafeInteger(price) ||
      price < 1 ||
      price > 99
    ) {
      throw new Error("Invalid price");
    }
  
    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error("Invalid quantity");
    }
  
    if (!Number.isSafeInteger(price * quantity)) {
      throw new Error("Invalid order amount");
    }
  };


  const lockBuyFunds = async (
    userId: string,
    amount: number,
    session: mongoose.ClientSession
  ) => {
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        rsBalance: { $gte: amount },
      },
      {
        $inc: {
          rsBalance: -amount,
          lockedRsBalance: amount,
        },
      },
      {
        returnDocument: "after",
        session,
      }
    );
  
    if (!user) {
      throw new Error("Insufficient wallet balance");
    }
  
    return user;
  };

  const lockSellContracts = async (
    userId: string,
    marketId: string,
    stockType: "YES" | "NO",
    quantity: number,
    session: mongoose.ClientSession
  ) => {
    const balance = await StockBalance.findOneAndUpdate(
      {
        userId,
        marketId,
        type: stockType,
        $expr: {
          $gte: [
            { $subtract: ["$qty", "$lockedBalance"] },
            quantity,
          ],
        },
      },
      {
        $inc: {
          lockedBalance: quantity,
        },
      },
      {
        returnDocument: "after",
        session,
      }
    );
  
    if (!balance) {
      throw new Error("Insufficient available contracts");
    }
  
    return balance;
  };

  const validateAndLockMarket = async (
    marketId: string,
    session: mongoose.ClientSession
  ) => {
    const market = await Market.findOneAndUpdate(
      {
        _id: marketId,
        status: "OPEN",
        tradingEndsAt: { $gt: new Date() },
      },
      {
        $currentDate: {
          updatedAt: true,
        },
      },
      {
        returnDocument: "after",
        session,
        timestamps: false,
      }
    );
  
    if (!market) {
      throw new Error("Market is not open for trading");
    }
  
    return market;
  };

  const getOrderbook = async (
    marketId: string,
    stockType: "YES" | "NO",
    session: mongoose.ClientSession
  ) => {
    const orderbook = await Orderbook.findOne({
      marketId,
      type: stockType,
    }).session(session);
  
    if (!orderbook) {
      throw new Error("Orderbook not found");
    }
  
    return orderbook;
  };

  const createOrder = async (
    userId: string,
    orderbookId: mongoose.Types.ObjectId,
    input: PlaceOrderInput,
    session: mongoose.ClientSession
  ) => {
    const orderData = {
      userId: new mongoose.Types.ObjectId(userId),
      orderbookId,
      stockType: input.stockType,
      price: input.price,
      qty: input.quantity,
      filledQty: 0,
      status: "OPEN" as const,
    };
  
    const OrderModel = input.side === "BUY" ? Bid : Ask;
  
    const order = new OrderModel(orderData);
  
    await order.save({ session });
  
    return order;
  };



  export const placeOrder = async (
    userId: string,
    input: PlaceOrderInput
  ) => {
    // 1. Validate input
    validateOrderInput(input);
  
    const {
      marketId,
      stockType,
      side,
      price,
      quantity,
    } = input;
  
    const amount = price * quantity;
  
    return mongoose.connection.transaction(async (session) => {
      // 2. Validate and lock market
      await lockMarket(marketId, session, true);

      // 3. Find orderbook
      const orderbook = await getOrderbook(
        marketId,
        stockType,
        session
      );
  
      // 4. Lock funds or contracts
      if (side === "BUY") {
        await lockBuyFunds(userId, amount, session);
      } else {
        await lockSellContracts(
          userId,
          marketId,
          stockType,
          quantity,
          session
        );
      }
  
      // 5. Create incoming order
      const order = await createOrder(
        userId,
        orderbook._id,
        input,
        session
      );
  
      // 6. Calculate matching orders
      const matchingResult = await calculateMatches(
        {
          userId,
          orderbookId: orderbook._id,
          side,
          price,
          quantity,
        },
        session
      );
  
      let totalTradeAmount = 0;
      let totalRefundAmount = 0;
  
      const makerSide = side === "BUY" ? "SELL" : "BUY";
  
      // 7. Execute each match
      for (const match of matchingResult.matches) {
        const buyerId =
          side === "BUY"
            ? userId
            : match.makerUserId.toString();
  
        const sellerId =
          side === "SELL"
            ? userId
            : match.makerUserId.toString();
  
        const buyPrice =
          side === "BUY" ? price : match.price;
  
        // 8. Settle wallet and stock balances
        const settlement = await settleTrade(
          {
            buyerId,
            sellerId,
            marketId,
            stockType,
            buyPrice,
            executionPrice: match.price,
            quantity: match.quantity,
          },
          session
        );
  
        totalTradeAmount += settlement.tradeAmount;
        totalRefundAmount += settlement.refundAmount;
  
        // 9. Update maker order
        await updateOrderFill(
          match.makerOrderId,
          makerSide,
          match.quantity,
          session
        );
  
        // 10. Record buyer and seller fills
        await createTradeFills(
          {
            orderbookId: orderbook._id,
            buyerId,
            sellerId,
            price: match.price,
            quantity: match.quantity,
            takerSide: side,
          },
          session
        );
      }
  
      // 11. Update incoming order
      let finalOrder = order;
  
      if (matchingResult.filledQty > 0) {
        finalOrder = await updateOrderFill(
          order._id,
          side,
          matchingResult.filledQty,
          session
        );
      }
  
      // 12. Return final order details
      return {
        orderId: finalOrder._id,
        orderbookId: orderbook._id,
        marketId,
        stockType,
        side,
        price,
        quantity,
        filledQty: matchingResult.filledQty,
        remainingQty: matchingResult.remainingQty,
        status: finalOrder.status,
        totalTradeAmount,
        totalRefundAmount,
      };
    });
  };
  
  const lockMarket = async (
    marketId: string,
    session: mongoose.ClientSession,
    requireOpen: boolean
  ) => {
    const filter = {
      _id: marketId,
      ...(requireOpen
        ? {
            status: "OPEN" as const,
            tradingEndsAt: { $gt: new Date() },
          }
        : {}),
    };
  
    const query = Market.findOneAndUpdate(
      filter,
      [
        {
          $set: {
            updatedAt: {
              $max: [
                "$$NOW",
                { $add: ["$updatedAt", 1] },
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        session,
        timestamps: false,
        updatePipeline: true,
      }
    );
    
    
    const market = await query;
  

    if (!market) {
      throw new Error("Market is not available");
    }
  
    return market;
  };


export const cancelOrder = async (
    userId: string,
    orderId: string,
    side: "BUY" | "SELL"
  ) => {
    if (!mongoose.isValidObjectId(orderId)) {
      throw new Error("Invalid order ID");
    }
  
    if (side !== "BUY" && side !== "SELL") {
      throw new Error("Invalid order side");
    }
  
    const OrderModel = side === "BUY" ? Bid : Ask;
  
    return mongoose.connection.transaction(async (session) => {
      // 1. Find user's order
      const order = await OrderModel.findOne({
        _id: orderId,
        userId,
      }).session(session);
  
      if (!order) {
        throw new Error("Order not found");
      }
  
      // 2. Find associated orderbook
      const orderbook = await Orderbook.findById(
        order.orderbookId
      ).session(session);
  
      if (!orderbook) {
        throw new Error("Orderbook not found");
      }
  
      const marketId = orderbook.marketId.toString();
  
      // 3. Acquire market lock
      await lockMarket(marketId, session, false);
  
      // 4. Validate order status
      if (
        order.status !== "OPEN" &&
        order.status !== "PARTIAL"
      ) {
        throw new Error("Order cannot be cancelled");
      }
  
      const remainingQty = order.qty - order.filledQty;
  
      if (remainingQty <= 0) {
        throw new Error("Order cannot be cancelled");
      }
  
      let refundAmount = 0;
  
      // 5. Release locked balance
      if (side === "BUY") {
        refundAmount = remainingQty * order.price;
  
        const user = await User.findOneAndUpdate(
          {
            _id: userId,
            lockedRsBalance: { $gte: refundAmount },
          },
          {
            $inc: {
              rsBalance: refundAmount,
              lockedRsBalance: -refundAmount,
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );
  
        if (!user) {
          throw new Error("Insufficient locked funds");
        }
      } else {
        const stock = await StockBalance.findOneAndUpdate(
          {
            userId,
            marketId,
            type: order.stockType,
            lockedBalance: { $gte: remainingQty },
          },
          {
            $inc: {
              lockedBalance: -remainingQty,
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );
  
        if (!stock) {
          throw new Error("Insufficient locked contracts");
        }
      }
  
      // 6. Update order status
      const cancelledOrder =
        await OrderModel.findOneAndUpdate(
          {
            _id: orderId,
            userId,
            filledQty: order.filledQty,
            status: { $in: ["OPEN", "PARTIAL"] },
          },
          {
            $set: {
              status: "CANCELLED",
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );
  
      if (!cancelledOrder) {
        throw new Error("Failed to cancel order");
      }
  
      // 7. Return cancellation details
      return {
        orderId: cancelledOrder._id,
        marketId,
        side,
        stockType: order.stockType,
        quantity: order.qty,
        filledQty: order.filledQty,
        cancelledQty: remainingQty,
        refundAmount,
        releasedContracts:
          side === "SELL" ? remainingQty : 0,
        status: cancelledOrder.status,
      };
    });
  };
  

  export const cancelMarketOrders = async (
    marketId: string,
    session: mongoose.ClientSession
  ) => {
    const orderbooks = await Orderbook.find({
      marketId,
    }).session(session);
  
    const orderbookIds = orderbooks.map(
      (orderbook) => orderbook._id
    );
  
    const filter = {
      orderbookId: { $in: orderbookIds },
      status: { $in: ["OPEN", "PARTIAL"] as const },
    };
  
    const bids = await Bid.find(filter).session(session);
    const asks = await Ask.find(filter).session(session);
  
    let releasedFunds = 0;
    let releasedContracts = 0;
  
    // Cancellation operations will go here

    for (const bid of bids) {
        const remainingQty = bid.qty - bid.filledQty;
        const refundAmount = remainingQty * bid.price;
      
        if (
          remainingQty <= 0 ||
          !Number.isSafeInteger(refundAmount) ||
          refundAmount <= 0
        ) {
          throw new Error("Invalid bid balance");
        }
      
        const user = await User.findOneAndUpdate(
          {
            _id: bid.userId,
            lockedRsBalance: { $gte: refundAmount },
            rsBalance: {
              $lte: Number.MAX_SAFE_INTEGER - refundAmount,
            },
          },
          {
            $inc: {
              rsBalance: refundAmount,
              lockedRsBalance: -refundAmount,
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );
      
        if (!user) {
          throw new Error("Failed to release bid funds");
        }
      
        bid.status = "CANCELLED";
      
        await bid.save({ session });
      
        releasedFunds += refundAmount;
      }

      for (const ask of asks) {
        const remainingQty = ask.qty - ask.filledQty;
      
        if (
          !Number.isSafeInteger(remainingQty) ||
          remainingQty <= 0
        ) {
          throw new Error("Invalid ask balance");
        }
      
        const stock = await StockBalance.findOneAndUpdate(
          {
            userId: ask.userId,
            marketId,
            type: ask.stockType,
            lockedBalance: { $gte: remainingQty },
          },
          {
            $inc: {
              lockedBalance: -remainingQty,
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );
      
        if (!stock) {
          throw new Error("Failed to release ask contracts");
        }
      
        ask.status = "CANCELLED";
      
        await ask.save({ session });
      
        releasedContracts += remainingQty;
      }

      return {
        cancelledBids: bids.length,
        cancelledAsks: asks.length,
        releasedFunds,
        releasedContracts,
      };
  };