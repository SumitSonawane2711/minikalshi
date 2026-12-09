import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import {
  createTestUser,
  loginTestAdmin,
} from "../helper/auth";
import { createOpenMarket } from "../helper/market";

let adminToken: string;

beforeAll(async () => {
  const admin = await loginTestAdmin();
  adminToken = admin.accessToken;
}, 15000);

const setupCancellation = async () => {
  const user = await createTestUser();
  const token = user.accessToken;

  const market = await createOpenMarket(
    token,
    adminToken
  );

  const onramp = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(token)
  );

  expect(onramp.status).toBe(200);

  return {
    token,
    marketId: market.id as string,
  };
};

const placeTestOrder = async (
    token: string,
    marketId: string,
    side: "BUY" | "SELL",
    price = 60,
    quantity = 10
  ) => {
    const response = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side,
        price,
        quantity,
      },
      authHeaders(token)
    );
  
    expect(response.status).toBe(201);
  
    return response.data.data;
  };
  
  const cancelTestOrder = async (
    token: string,
    orderId: string,
    side: "BUY" | "SELL"
  ) => {
    return api.post(
      `/api/orders/${orderId}/cancel`,
      { side },
      authHeaders(token)
    );
  };
  
  const createFundedUser = async () => {
    const user = await createTestUser();
  
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(user.accessToken)
    );
  
    expect(response.status).toBe(200);
  
    return user.accessToken;
  };
  
  const splitTestContracts = async (
    token: string,
    marketId: string,
    quantity = 10
  ) => {
    const response = await api.post(
      `/api/markets/${marketId}/split`,
      { quantity },
      authHeaders(token)
    );
  
    expect(response.status).toBe(200);
  };

describe("POST /api/orders/:orderId/cancel", () => {
  test("should cancel an OPEN BUY order and refund locked funds", async () => {
    const { token, marketId } = await setupCancellation();

    // 1. Place BUY order
    const buy = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "BUY",
        price: 60,
        quantity: 10,
      },
      authHeaders(token)
    );

    expect(buy.status).toBe(201);
    expect(buy.data.data.status).toBe("OPEN");

    const orderId = buy.data.data.orderId;

    // 2. Verify wallet before cancellation
    const walletBefore = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(walletBefore.status).toBe(200);
    expect(walletBefore.data.wallet.balance).toBe(9400);
    expect(walletBefore.data.wallet.lockedBalance).toBe(600);

    // 3. Cancel BUY order
    const cancel = await api.post(
      `/api/orders/${orderId}/cancel`,
      { side: "BUY" },
      authHeaders(token)
    );

    expect(cancel.status).toBe(200);

    const order = cancel.data.data;

    // 4. Verify cancellation response
    expect(order.orderId).toBe(orderId);
    expect(order.marketId).toBe(marketId);
    expect(order.side).toBe("BUY");
    expect(order.stockType).toBe("YES");
    expect(order.status).toBe("CANCELLED");
    expect(order.quantity).toBe(10);
    expect(order.filledQty).toBe(0);
    expect(order.cancelledQty).toBe(10);
    expect(order.refundAmount).toBe(600);
    expect(order.releasedContracts).toBe(0);

    // 5. Verify wallet after cancellation
    const walletAfter = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(walletAfter.status).toBe(200);
    expect(walletAfter.data.wallet.balance).toBe(10000);
    expect(walletAfter.data.wallet.lockedBalance).toBe(0);

    // 6. Verify order removed from active orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );

    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
    expect(orderbook.data.data.bestBid).toBeNull();
    expect(orderbook.data.data.bestAsk).toBeNull();
  }, 30000);
});

test("should cancel an OPEN SELL order and release locked contracts", async () => {
    const { token, marketId } = await setupCancellation();
  
    // 1. Split contracts
    const split = await api.post(
      `/api/markets/${marketId}/split`,
      { quantity: 10 },
      authHeaders(token)
    );
  
    expect(split.status).toBe(200);
  
    // 2. Place SELL order
    const sell = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "SELL",
        price: 60,
        quantity: 5,
      },
      authHeaders(token)
    );
  
    expect(sell.status).toBe(201);
    expect(sell.data.data.status).toBe("OPEN");
  
    const orderId = sell.data.data.orderId;
  
    // 3. Verify portfolio before cancellation
    const portfolioBefore = await api.get(
      "/api/portfolio",
      authHeaders(token)
    );
  
    expect(portfolioBefore.status).toBe(200);
  
    const positionBefore = portfolioBefore.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(positionBefore).toBeDefined();
    expect(positionBefore.YES.quantity).toBe(10);
    expect(positionBefore.YES.lockedQuantity).toBe(5);
    expect(positionBefore.YES.availableQuantity).toBe(5);
  
    // 4. Cancel SELL order
    const cancel = await api.post(
      `/api/orders/${orderId}/cancel`,
      { side: "SELL" },
      authHeaders(token)
    );
  
    expect(cancel.status).toBe(200);
  
    const order = cancel.data.data;
  
    // 5. Verify cancellation response
    expect(order.orderId).toBe(orderId);
    expect(order.marketId).toBe(marketId);
    expect(order.side).toBe("SELL");
    expect(order.stockType).toBe("YES");
    expect(order.status).toBe("CANCELLED");
    expect(order.quantity).toBe(5);
    expect(order.filledQty).toBe(0);
    expect(order.cancelledQty).toBe(5);
    expect(order.refundAmount).toBe(0);
    expect(order.releasedContracts).toBe(5);
  
    // 6. Verify portfolio after cancellation
    const portfolioAfter = await api.get(
      "/api/portfolio",
      authHeaders(token)
    );
  
    expect(portfolioAfter.status).toBe(200);
  
    const positionAfter = portfolioAfter.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(positionAfter).toBeDefined();
    expect(positionAfter.YES.quantity).toBe(10);
    expect(positionAfter.YES.lockedQuantity).toBe(0);
    expect(positionAfter.YES.availableQuantity).toBe(10);
  
    expect(positionAfter.NO.quantity).toBe(10);
    expect(positionAfter.NO.lockedQuantity).toBe(0);
  
    // 7. Verify wallet remains unchanged
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  
    // 8. Verify active orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
    expect(orderbook.data.data.bestAsk).toBeNull();
  }, 30000);

test("should cancel a PARTIAL BUY order and refund only remaining locked funds", async () => {
    const {
      token: buyerToken,
      marketId,
    } = await setupCancellation();
  
    // 1. Create and fund seller
    const seller = await createTestUser();
    const sellerToken = seller.accessToken;
  
    const onramp = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(sellerToken)
    );
  
    expect(onramp.status).toBe(200);
  
    // 2. Split seller contracts
    const split = await api.post(
      `/api/markets/${marketId}/split`,
      { quantity: 10 },
      authHeaders(sellerToken)
    );
  
    expect(split.status).toBe(200);
  
    // 3. Place resting SELL order
    const sell = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "SELL",
        price: 50,
        quantity: 4,
      },
      authHeaders(sellerToken)
    );
  
    expect(sell.status).toBe(201);
    expect(sell.data.data.status).toBe("OPEN");
  
    // 4. Place incoming BUY order
    const buy = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "BUY",
        price: 60,
        quantity: 10,
      },
      authHeaders(buyerToken)
    );
  
    expect(buy.status).toBe(201);
    expect(buy.data.data.status).toBe("PARTIAL");
    expect(buy.data.data.filledQty).toBe(4);
    expect(buy.data.data.remainingQty).toBe(6);
  
    const orderId = buy.data.data.orderId;
  
    // 5. Verify wallet before cancellation
    const walletBefore = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(walletBefore.status).toBe(200);
    expect(walletBefore.data.wallet.balance).toBe(9440);
    expect(walletBefore.data.wallet.lockedBalance).toBe(360);
  
    // 6. Cancel partially filled BUY order
    const cancel = await api.post(
      `/api/orders/${orderId}/cancel`,
      { side: "BUY" },
      authHeaders(buyerToken)
    );
  
    expect(cancel.status).toBe(200);
  
    const order = cancel.data.data;
  
    // 7. Verify cancellation response
    expect(order.orderId).toBe(orderId);
    expect(order.marketId).toBe(marketId);
    expect(order.side).toBe("BUY");
    expect(order.stockType).toBe("YES");
    expect(order.status).toBe("CANCELLED");
    expect(order.quantity).toBe(10);
    expect(order.filledQty).toBe(4);
    expect(order.cancelledQty).toBe(6);
    expect(order.refundAmount).toBe(360);
    expect(order.releasedContracts).toBe(0);
  
    // 8. Verify buyer wallet after cancellation
    const walletAfter = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(walletAfter.status).toBe(200);
    expect(walletAfter.data.wallet.balance).toBe(9800);
    expect(walletAfter.data.wallet.lockedBalance).toBe(0);
  
    // 9. Verify purchased contracts are retained
    const buyerPortfolio = await api.get(
      "/api/portfolio",
      authHeaders(buyerToken)
    );
  
    expect(buyerPortfolio.status).toBe(200);
  
    const buyerPosition = buyerPortfolio.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(buyerPosition).toBeDefined();
    expect(buyerPosition.YES.quantity).toBe(4);
    expect(buyerPosition.YES.lockedQuantity).toBe(0);
    expect(buyerPosition.YES.availableQuantity).toBe(4);
  
    // 10. Verify seller wallet remains unchanged
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );
  
    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9200);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 11. Verify seller contracts
    const sellerPortfolio = await api.get(
      "/api/portfolio",
      authHeaders(sellerToken)
    );
  
    expect(sellerPortfolio.status).toBe(200);
  
    const sellerPosition = sellerPortfolio.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(sellerPosition).toBeDefined();
    expect(sellerPosition.YES.quantity).toBe(6);
    expect(sellerPosition.YES.lockedQuantity).toBe(0);
    expect(sellerPosition.NO.quantity).toBe(10);
  
    // 12. Verify executed trade is retained
    const fills = await api.get(
      "/api/fills",
      authHeaders(buyerToken)
    );
  
    expect(fills.status).toBe(200);
    expect(fills.data.data.fills).toHaveLength(1);
    expect(fills.data.data.fills[0].qty).toBe(4);
    expect(fills.data.data.fills[0].price).toBe(50);
    expect(fills.data.data.fills[0].type).toBe("BUY");
  
    // 13. Verify active orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);

  test("should cancel a PARTIAL SELL order and release remaining contracts", async () => {
    const {
      token: sellerToken,
      marketId,
    } = await setupCancellation();
  
    const buyerToken = await createFundedUser();
  
    await splitTestContracts(sellerToken, marketId);
  
    // Place resting BUY order
    const buy = await placeTestOrder(
      buyerToken,
      marketId,
      "BUY",
      60,
      4
    );
  
    expect(buy.status).toBe("OPEN");
  
    // Place incoming SELL order
    const sell = await placeTestOrder(
      sellerToken,
      marketId,
      "SELL",
      50,
      10
    );
  
    expect(sell.status).toBe("PARTIAL");
    expect(sell.filledQty).toBe(4);
    expect(sell.remainingQty).toBe(6);
    expect(sell.totalTradeAmount).toBe(240);
  
    // Verify portfolio before cancellation
    const before = await api.get(
      "/api/portfolio",
      authHeaders(sellerToken)
    );
  
    expect(before.status).toBe(200);
  
    const positionBefore = before.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(positionBefore).toBeDefined();
    expect(positionBefore.YES.quantity).toBe(6);
    expect(positionBefore.YES.lockedQuantity).toBe(6);
    expect(positionBefore.YES.availableQuantity).toBe(0);
  
    // Cancel remaining SELL quantity
    const cancel = await cancelTestOrder(
      sellerToken,
      sell.orderId,
      "SELL"
    );
  
    expect(cancel.status).toBe(200);
  
    const order = cancel.data.data;
  
    expect(order.orderId).toBe(sell.orderId);
    expect(order.status).toBe("CANCELLED");
    expect(order.quantity).toBe(10);
    expect(order.filledQty).toBe(4);
    expect(order.cancelledQty).toBe(6);
    expect(order.refundAmount).toBe(0);
    expect(order.releasedContracts).toBe(6);
  
    // Verify portfolio after cancellation
    const after = await api.get(
      "/api/portfolio",
      authHeaders(sellerToken)
    );
  
    expect(after.status).toBe(200);
  
    const positionAfter = after.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(positionAfter).toBeDefined();
    expect(positionAfter.YES.quantity).toBe(6);
    expect(positionAfter.YES.lockedQuantity).toBe(0);
    expect(positionAfter.YES.availableQuantity).toBe(6);
    expect(positionAfter.NO.quantity).toBe(10);
  
    // Verify seller wallet
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );
  
    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9240);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
    // Verify buyer wallet
    const buyerWallet = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(buyerWallet.status).toBe(200);
    expect(buyerWallet.data.wallet.balance).toBe(9760);
    expect(buyerWallet.data.wallet.lockedBalance).toBe(0);
  
    // Verify buyer retains purchased contracts
    const buyerPortfolio = await api.get(
      "/api/portfolio",
      authHeaders(buyerToken)
    );
  
    expect(buyerPortfolio.status).toBe(200);
  
    const buyerPosition = buyerPortfolio.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );
  
    expect(buyerPosition).toBeDefined();
    expect(buyerPosition.YES.quantity).toBe(4);
  
    // Verify seller fill is retained
    const fills = await api.get(
      "/api/fills",
      authHeaders(sellerToken)
    );
  
    expect(fills.status).toBe(200);
    expect(fills.data.data.fills).toHaveLength(1);
    expect(fills.data.data.fills[0].qty).toBe(4);
    expect(fills.data.data.fills[0].price).toBe(60);
    expect(fills.data.data.fills[0].type).toBe("SELL");
  
    // Verify empty orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);


  test("should reject cancellation of FILLED orders", async () => {
    const {
      token: buyerToken,
      marketId,
    } = await setupCancellation();
  
    const sellerToken = await createFundedUser();
  
    await splitTestContracts(sellerToken, marketId);
  
    const sell = await placeTestOrder(
      sellerToken,
      marketId,
      "SELL",
      50,
      10
    );
  
    const buy = await placeTestOrder(
      buyerToken,
      marketId,
      "BUY",
      60,
      10
    );
  
    expect(buy.status).toBe("FILLED");
  
    // Reject filled BUY cancellation
    const cancelBuy = await cancelTestOrder(
      buyerToken,
      buy.orderId,
      "BUY"
    );
  
    expect(cancelBuy.status).toBe(409);
    expect(cancelBuy.data.message).toBe(
      "Order cannot be cancelled"
    );
  
    // Reject filled SELL cancellation
    const cancelSell = await cancelTestOrder(
      sellerToken,
      sell.orderId,
      "SELL"
    );
  
    expect(cancelSell.status).toBe(409);
    expect(cancelSell.data.message).toBe(
      "Order cannot be cancelled"
    );
  
    // Verify both wallets remain unchanged
    for (const token of [buyerToken, sellerToken]) {
      const wallet = await api.get(
        "/api/wallet",
        authHeaders(token)
      );
  
      expect(wallet.status).toBe(200);
      expect(wallet.data.wallet.balance).toBe(9500);
      expect(wallet.data.wallet.lockedBalance).toBe(0);
    }
  
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);

  test("should reject cancellation of an already CANCELLED order", async () => {
    const { token, marketId } = await setupCancellation();
  
    const buy = await placeTestOrder(
      token,
      marketId,
      "BUY"
    );
  
    const firstCancel = await cancelTestOrder(
      token,
      buy.orderId,
      "BUY"
    );
  
    expect(firstCancel.status).toBe(200);
    expect(firstCancel.data.data.refundAmount).toBe(600);
  
    const secondCancel = await cancelTestOrder(
      token,
      buy.orderId,
      "BUY"
    );
  
    expect(secondCancel.status).toBe(409);
    expect(secondCancel.data.message).toBe(
      "Order cannot be cancelled"
    );
  
    // Verify no duplicate refund
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(10000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  }, 30000);


  test("should reject cancellation of another user's order", async () => {
    const {
      token: ownerToken,
      marketId,
    } = await setupCancellation();
  
    const anotherUser = await createTestUser();
  
    const buy = await placeTestOrder(
      ownerToken,
      marketId,
      "BUY"
    );
  
    // Attempt cancellation using another user
    const cancel = await cancelTestOrder(
      anotherUser.accessToken,
      buy.orderId,
      "BUY"
    );
  
    expect(cancel.status).toBe(404);
    expect(cancel.data.message).toBe("Order not found");
  
    // Verify owner's wallet remains unchanged
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(ownerToken)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9400);
    expect(wallet.data.wallet.lockedBalance).toBe(600);
  
    // Verify order remains active
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
  
    expect(orderbook.data.data.bids).toEqual([
      { price: 60, quantity: 10 },
    ]);
  }, 30000);


  test("should reject cancellation with an invalid order ID", async () => {
    const user = await createTestUser();
  
    const response = await api.post(
      "/api/orders/invalid-id/cancel",
      { side: "BUY" },
      authHeaders(user.accessToken)
    );
  
    expect(response.status).toBe(400);
    expect(response.data.message).toBe("Invalid order ID");
  }, 15000);


  test("should reject cancellation with an invalid order side", async () => {
    const { token, marketId } = await setupCancellation();
  
    const buy = await placeTestOrder(
      token,
      marketId,
      "BUY"
    );
  
    const invalidSides = [
      "INVALID",
      "buy",
      "sell",
      "",
      null,
      123,
      undefined,
    ];
  
    for (const side of invalidSides) {
      const response = await api.post(
        `/api/orders/${buy.orderId}/cancel`,
        { side },
        authHeaders(token)
      );
  
      expect(response.status).toBe(400);
      expect(response.data.message).toBe(
        "Invalid order side"
      );
    }
  
    // Verify funds remain locked
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9400);
    expect(wallet.data.wallet.lockedBalance).toBe(600);
  }, 30000);

  test("should return 404 for a nonexistent order", async () => {
    const user = await createTestUser();
  
    const nonexistentOrderId = "000000000000000000000000";
  
    const response = await cancelTestOrder(
      user.accessToken,
      nonexistentOrderId,
      "BUY"
    );
  
    expect(response.status).toBe(404);
    expect(response.data.message).toBe("Order not found");
  }, 15000);

  test("should reject unauthenticated cancellation requests", async () => {
    const { token, marketId } = await setupCancellation();
  
    const buy = await placeTestOrder(
      token,
      marketId,
      "BUY"
    );
  
    // Cancel without access token
    const response = await api.post(
      `/api/orders/${buy.orderId}/cancel`,
      { side: "BUY" }
    );
  
    expect(response.status).toBe(401);
  
    // Verify owner's funds remain locked
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(9400);
    expect(wallet.data.wallet.lockedBalance).toBe(600);
  }, 30000);

  test("should prevent duplicate refunds during concurrent cancellation", async () => {
    const { token, marketId } = await setupCancellation();
  
    const buy = await placeTestOrder(
      token,
      marketId,
      "BUY"
    );
  
    expect(buy.status).toBe("OPEN");
  
    // Send two concurrent cancellation requests
    const responses = await Promise.all([
      cancelTestOrder(token, buy.orderId, "BUY"),
      cancelTestOrder(token, buy.orderId, "BUY"),
    ]);
  
    // Only one cancellation should succeed
    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);
  
    expect(statuses).toEqual([200, 409]);
  
    const successful = responses.find(
      (response) => response.status === 200
    );
  
    const rejected = responses.find(
      (response) => response.status === 409
    );
  
    expect(successful).toBeDefined();
    expect(rejected).toBeDefined();
  
    expect(successful!.data.data.status).toBe("CANCELLED");
    expect(successful!.data.data.refundAmount).toBe(600);
    expect(successful!.data.data.cancelledQty).toBe(10);
  
    expect(rejected!.data.message).toBe(
      "Order cannot be cancelled"
    );
  
    // Verify refund happened only once
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );
  
    expect(wallet.status).toBe(200);
    expect(wallet.data.wallet.balance).toBe(10000);
    expect(wallet.data.wallet.lockedBalance).toBe(0);
  
    // Verify orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);