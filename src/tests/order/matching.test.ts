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

const setupMatching = async () => {
  const buyer = await createTestUser();
  const seller = await createTestUser();

  const market = await createOpenMarket(
    seller.accessToken,
    adminToken
  );

  const marketId = market.id as string;

  // Fund both wallets
  for (const user of [buyer, seller]) {
    const response = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(user.accessToken)
    );

    expect(response.status).toBe(200);
  }

  // Create seller contracts
  const split = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity: 10 },
    authHeaders(seller.accessToken)
  );

  expect(split.status).toBe(200);

  return {
    buyerToken: buyer.accessToken,
    sellerToken: seller.accessToken,
    marketId,
  };
};

describe("Order Matching Engine", () => {

  test("should fully match a BUY order at maker price", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupMatching();

    // 1. Place resting SELL order
    const sell = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "SELL",
        price: 50,
        quantity: 10,
      },
      authHeaders(sellerToken)
    );

    expect(sell.status).toBe(201);
    expect(sell.data.data.status).toBe("OPEN");

    // 2. Place incoming BUY order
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

    const order = buy.data.data;

    // 3. Verify matching result
    expect(order.status).toBe("FILLED");
    expect(order.filledQty).toBe(10);
    expect(order.remainingQty).toBe(0);
    expect(order.totalTradeAmount).toBe(500);
    expect(order.totalRefundAmount).toBe(100);

    // 4. Verify buyer wallet
    const buyerWallet = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );

    expect(buyerWallet.status).toBe(200);
    expect(buyerWallet.data.wallet.balance).toBe(9500);
    expect(buyerWallet.data.wallet.lockedBalance).toBe(0);

    // 5. Verify seller wallet
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );

    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9500);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

    // 6. Verify buyer portfolio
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
    expect(buyerPosition.YES.quantity).toBe(10);
    expect(buyerPosition.YES.lockedQuantity).toBe(0);
    expect(buyerPosition.YES.availableQuantity).toBe(10);
    expect(buyerPosition.NO.quantity).toBe(0);

    // 7. Verify seller portfolio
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
    expect(sellerPosition.YES.quantity).toBe(0);
    expect(sellerPosition.YES.lockedQuantity).toBe(0);
    expect(sellerPosition.NO.quantity).toBe(10);

    // 8. Verify empty orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );

    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);

  test("should fully match a SELL order at maker price", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupMatching();
  
    // 1. Place resting BUY order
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
    expect(buy.data.data.status).toBe("OPEN");
  
    // 2. Place incoming SELL order
    const sell = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "SELL",
        price: 50,
        quantity: 10,
      },
      authHeaders(sellerToken)
    );
  
    expect(sell.status).toBe(201);
  
    const order = sell.data.data;
  
    // 3. Verify matching result
    expect(order.status).toBe("FILLED");
    expect(order.filledQty).toBe(10);
    expect(order.remainingQty).toBe(0);
    expect(order.totalTradeAmount).toBe(600);
    expect(order.totalRefundAmount).toBe(0);
  
    // 4. Verify buyer wallet
    const buyerWallet = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(buyerWallet.status).toBe(200);
    expect(buyerWallet.data.wallet.balance).toBe(9400);
    expect(buyerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 5. Verify seller wallet
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );
  
    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9600);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 6. Verify buyer portfolio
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
    expect(buyerPosition.YES.quantity).toBe(10);
    expect(buyerPosition.YES.lockedQuantity).toBe(0);
    expect(buyerPosition.YES.availableQuantity).toBe(10);
    expect(buyerPosition.NO.quantity).toBe(0);
  
    // 7. Verify seller portfolio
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
    expect(sellerPosition.YES.quantity).toBe(0);
    expect(sellerPosition.YES.lockedQuantity).toBe(0);
    expect(sellerPosition.NO.quantity).toBe(10);
  
    // 8. Verify empty orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }, 30000);


  test("should partially match a BUY order and retain remaining locked balance", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupMatching();
  
    // 1. Place resting SELL order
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
  
    // 2. Place incoming BUY order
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
  
    const order = buy.data.data;
  
    // 3. Verify partial matching
    expect(order.status).toBe("PARTIAL");
    expect(order.quantity).toBe(10);
    expect(order.filledQty).toBe(4);
    expect(order.remainingQty).toBe(6);
    expect(order.totalTradeAmount).toBe(200);
    expect(order.totalRefundAmount).toBe(40);
  
    // 4. Verify buyer wallet
    const buyerWallet = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(buyerWallet.status).toBe(200);
    expect(buyerWallet.data.wallet.balance).toBe(9440);
    expect(buyerWallet.data.wallet.lockedBalance).toBe(360);
  
    // 5. Verify seller wallet
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );
  
    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9200);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 6. Verify buyer portfolio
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
  
    // 7. Verify seller portfolio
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
    expect(sellerPosition.YES.availableQuantity).toBe(6);
    expect(sellerPosition.NO.quantity).toBe(10);
  
    // 8. Verify remaining orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
  
    expect(orderbook.data.data.bids).toEqual([
      {
        price: 60,
        quantity: 6,
      },
    ]);
  
    expect(orderbook.data.data.asks).toEqual([]);
    expect(orderbook.data.data.bestBid).toBe(60);
    expect(orderbook.data.data.bestAsk).toBeNull();
    expect(orderbook.data.data.spread).toBeNull();
  }, 30000);


  test("should match a BUY order against multiple SELL orders", async () => {
    const {
      buyerToken,
      sellerToken,
      marketId,
    } = await setupMatching();
  
    // 1. Place multiple resting SELL orders
    const sellOrders = [
      { price: 50, quantity: 3 },
      { price: 55, quantity: 4 },
      { price: 60, quantity: 3 },
    ];
  
    for (const order of sellOrders) {
      const response = await api.post(
        "/api/orders",
        {
          marketId,
          stockType: "YES",
          side: "SELL",
          ...order,
        },
        authHeaders(sellerToken)
      );
  
      expect(response.status).toBe(201);
      expect(response.data.data.status).toBe("OPEN");
    }
  
    // 2. Place incoming BUY order
    const buy = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "BUY",
        price: 65,
        quantity: 8,
      },
      authHeaders(buyerToken)
    );
  
    expect(buy.status).toBe(201);
  
    const order = buy.data.data;
  
    // 3. Verify matching result
    expect(order.status).toBe("FILLED");
    expect(order.filledQty).toBe(8);
    expect(order.remainingQty).toBe(0);
    expect(order.totalTradeAmount).toBe(430);
    expect(order.totalRefundAmount).toBe(90);
  
    // 4. Verify buyer wallet
    const buyerWallet = await api.get(
      "/api/wallet",
      authHeaders(buyerToken)
    );
  
    expect(buyerWallet.status).toBe(200);
    expect(buyerWallet.data.wallet.balance).toBe(9570);
    expect(buyerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 5. Verify seller wallet
    const sellerWallet = await api.get(
      "/api/wallet",
      authHeaders(sellerToken)
    );
  
    expect(sellerWallet.status).toBe(200);
    expect(sellerWallet.data.wallet.balance).toBe(9430);
    expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
    // 6. Verify buyer portfolio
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
    expect(buyerPosition.YES.quantity).toBe(8);
    expect(buyerPosition.YES.lockedQuantity).toBe(0);
  
    // 7. Verify seller portfolio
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
    expect(sellerPosition.YES.quantity).toBe(2);
    expect(sellerPosition.YES.lockedQuantity).toBe(2);
    expect(sellerPosition.YES.availableQuantity).toBe(0);
    expect(sellerPosition.NO.quantity).toBe(10);
  
    // 8. Verify remaining orderbook
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=YES`
    );
  
    expect(orderbook.status).toBe(200);
  
    expect(orderbook.data.data.bids).toEqual([]);
  
    expect(orderbook.data.data.asks).toEqual([
      {
        price: 60,
        quantity: 2,
      },
    ]);
  
    expect(orderbook.data.data.bestBid).toBeNull();
    expect(orderbook.data.data.bestAsk).toBe(60);
    expect(orderbook.data.data.spread).toBeNull();
  }, 30000);
});

test("should prioritize the lowest SELL price regardless of placement time", async () => {
  const {
    buyerToken,
    sellerToken,
    marketId,
  } = await setupMatching();

  // 1. Place expensive orders first
  const sellOrders = [
    { price: 70, quantity: 3 },
    { price: 60, quantity: 3 },
    { price: 50, quantity: 4 },
  ];

  for (const order of sellOrders) {
    const response = await api.post(
      "/api/orders",
      {
        marketId,
        stockType: "YES",
        side: "SELL",
        ...order,
      },
      authHeaders(sellerToken)
    );

    expect(response.status).toBe(201);
    expect(response.data.data.status).toBe("OPEN");
  }

  // 2. Place incoming BUY order
  const buy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "BUY",
      price: 75,
      quantity: 5,
    },
    authHeaders(buyerToken)
  );

  expect(buy.status).toBe(201);

  const order = buy.data.data;

  // 3. Verify best price execution
  expect(order.status).toBe("FILLED");
  expect(order.filledQty).toBe(5);
  expect(order.remainingQty).toBe(0);
  expect(order.totalTradeAmount).toBe(260);
  expect(order.totalRefundAmount).toBe(115);

  // 4. Verify buyer wallet
  const buyerWallet = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(buyerWallet.status).toBe(200);
  expect(buyerWallet.data.wallet.balance).toBe(9740);
  expect(buyerWallet.data.wallet.lockedBalance).toBe(0);

  // 5. Verify seller wallet
  const sellerWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(sellerWallet.status).toBe(200);
  expect(sellerWallet.data.wallet.balance).toBe(9260);
  expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

  // 6. Verify remaining orderbook
  const orderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(orderbook.status).toBe(200);

  expect(orderbook.data.data.bids).toEqual([]);

  expect(orderbook.data.data.asks).toEqual([
    { price: 60, quantity: 2 },
    { price: 70, quantity: 3 },
  ]);

  expect(orderbook.data.data.bestAsk).toBe(60);
  expect(orderbook.data.data.bestBid).toBeNull();
  expect(orderbook.data.data.spread).toBeNull();
}, 30000);

test("should prioritize older orders when prices are equal", async () => {
  const {
    buyerToken,
    sellerToken: sellerAToken,
    marketId,
  } = await setupMatching();

  // 1. Create second seller
  const sellerB = await createTestUser();
  const sellerBToken = sellerB.accessToken;

  const onramp = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(sellerBToken)
  );

  expect(onramp.status).toBe(200);

  const split = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity: 10 },
    authHeaders(sellerBToken)
  );

  expect(split.status).toBe(200);

  // 2. Seller A places the first order
  const sellA = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "SELL",
      price: 50,
      quantity: 5,
    },
    authHeaders(sellerAToken)
  );

  expect(sellA.status).toBe(201);
  expect(sellA.data.data.status).toBe("OPEN");

  // 3. Seller B places the second order
  const sellB = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "SELL",
      price: 50,
      quantity: 5,
    },
    authHeaders(sellerBToken)
  );

  expect(sellB.status).toBe(201);
  expect(sellB.data.data.status).toBe("OPEN");

  // 4. Buyer places incoming order
  const buy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "BUY",
      price: 60,
      quantity: 7,
    },
    authHeaders(buyerToken)
  );

  expect(buy.status).toBe(201);

  const order = buy.data.data;

  expect(order.status).toBe("FILLED");
  expect(order.filledQty).toBe(7);
  expect(order.remainingQty).toBe(0);
  expect(order.totalTradeAmount).toBe(350);
  expect(order.totalRefundAmount).toBe(70);

  // 5. Verify buyer wallet
  const buyerWallet = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(buyerWallet.status).toBe(200);
  expect(buyerWallet.data.wallet.balance).toBe(9650);
  expect(buyerWallet.data.wallet.lockedBalance).toBe(0);

  // 6. Verify Seller A wallet
  const sellerAWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerAToken)
  );

  expect(sellerAWallet.status).toBe(200);
  expect(sellerAWallet.data.wallet.balance).toBe(9250);

  // 7. Verify Seller B wallet
  const sellerBWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerBToken)
  );

  expect(sellerBWallet.status).toBe(200);
  expect(sellerBWallet.data.wallet.balance).toBe(9100);

  // 8. Verify Seller A portfolio
  const portfolioA = await api.get(
    "/api/portfolio",
    authHeaders(sellerAToken)
  );

  expect(portfolioA.status).toBe(200);

  const positionA = portfolioA.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketId
  );

  expect(positionA).toBeDefined();
  expect(positionA.YES.quantity).toBe(5);
  expect(positionA.YES.lockedQuantity).toBe(0);
  expect(positionA.YES.availableQuantity).toBe(5);

  // 9. Verify Seller B portfolio
  const portfolioB = await api.get(
    "/api/portfolio",
    authHeaders(sellerBToken)
  );

  expect(portfolioB.status).toBe(200);

  const positionB = portfolioB.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketId
  );

  expect(positionB).toBeDefined();
  expect(positionB.YES.quantity).toBe(8);
  expect(positionB.YES.lockedQuantity).toBe(3);
  expect(positionB.YES.availableQuantity).toBe(5);

  // 10. Verify remaining orderbook
  const orderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(orderbook.status).toBe(200);
  expect(orderbook.data.data.bids).toEqual([]);

  expect(orderbook.data.data.asks).toEqual([
    { price: 50, quantity: 3 },
  ]);

  expect(orderbook.data.data.bestAsk).toBe(50);
}, 30000);


test("should keep non-crossing orders open without executing trades", async () => {
  const {
    buyerToken,
    sellerToken,
    marketId,
  } = await setupMatching();

  // 1. Place resting SELL order
  const sell = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "SELL",
      price: 60,
      quantity: 5,
    },
    authHeaders(sellerToken)
  );

  expect(sell.status).toBe(201);
  expect(sell.data.data.status).toBe("OPEN");
  expect(sell.data.data.filledQty).toBe(0);

  // 2. Place non-crossing BUY order
  const buy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "BUY",
      price: 50,
      quantity: 5,
    },
    authHeaders(buyerToken)
  );

  expect(buy.status).toBe(201);

  const order = buy.data.data;

  // 3. Verify no matching occurred
  expect(order.status).toBe("OPEN");
  expect(order.filledQty).toBe(0);
  expect(order.remainingQty).toBe(5);
  expect(order.totalTradeAmount).toBe(0);
  expect(order.totalRefundAmount).toBe(0);

  // 4. Verify buyer wallet
  const buyerWallet = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(buyerWallet.status).toBe(200);
  expect(buyerWallet.data.wallet.balance).toBe(9750);
  expect(buyerWallet.data.wallet.lockedBalance).toBe(250);

  // 5. Verify seller wallet
  const sellerWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(sellerWallet.status).toBe(200);
  expect(sellerWallet.data.wallet.balance).toBe(9000);
  expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

  // 6. Verify buyer portfolio
  const buyerPortfolio = await api.get(
    "/api/portfolio",
    authHeaders(buyerToken)
  );

  expect(buyerPortfolio.status).toBe(200);
  expect(buyerPortfolio.data.data).toEqual([]);

  // 7. Verify seller portfolio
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
  expect(sellerPosition.YES.quantity).toBe(10);
  expect(sellerPosition.YES.lockedQuantity).toBe(5);
  expect(sellerPosition.YES.availableQuantity).toBe(5);
  expect(sellerPosition.NO.quantity).toBe(10);

  // 8. Verify both orders remain in the orderbook
  const orderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(orderbook.status).toBe(200);

  expect(orderbook.data.data.bids).toEqual([
    { price: 50, quantity: 5 },
  ]);

  expect(orderbook.data.data.asks).toEqual([
    { price: 60, quantity: 5 },
  ]);

  expect(orderbook.data.data.bestBid).toBe(50);
  expect(orderbook.data.data.bestAsk).toBe(60);
  expect(orderbook.data.data.spread).toBe(10);
}, 30000);

test("should not match orders across YES and NO orderbooks", async () => {
  const {
    buyerToken,
    sellerToken,
    marketId,
  } = await setupMatching();

  // 1. Place resting NO SELL order
  const sell = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "NO",
      side: "SELL",
      price: 50,
      quantity: 5,
    },
    authHeaders(sellerToken)
  );

  expect(sell.status).toBe(201);
  expect(sell.data.data.status).toBe("OPEN");
  expect(sell.data.data.filledQty).toBe(0);

  // 2. Place incoming YES BUY order
  const buy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "BUY",
      price: 60,
      quantity: 5,
    },
    authHeaders(buyerToken)
  );

  expect(buy.status).toBe(201);

  const order = buy.data.data;

  // 3. Verify no matching occurred
  expect(order.status).toBe("OPEN");
  expect(order.filledQty).toBe(0);
  expect(order.remainingQty).toBe(5);
  expect(order.totalTradeAmount).toBe(0);
  expect(order.totalRefundAmount).toBe(0);

  // 4. Verify separate orderbook IDs
  expect(order.orderbookId).not.toBe(
    sell.data.data.orderbookId
  );

  // 5. Verify buyer wallet
  const buyerWallet = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(buyerWallet.status).toBe(200);
  expect(buyerWallet.data.wallet.balance).toBe(9700);
  expect(buyerWallet.data.wallet.lockedBalance).toBe(300);

  // 6. Verify seller wallet
  const sellerWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(sellerWallet.status).toBe(200);
  expect(sellerWallet.data.wallet.balance).toBe(9000);
  expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

  // 7. Verify buyer portfolio
  const buyerPortfolio = await api.get(
    "/api/portfolio",
    authHeaders(buyerToken)
  );

  expect(buyerPortfolio.status).toBe(200);
  expect(buyerPortfolio.data.data).toEqual([]);

  // 8. Verify seller portfolio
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

  expect(sellerPosition.YES.quantity).toBe(10);
  expect(sellerPosition.YES.lockedQuantity).toBe(0);
  expect(sellerPosition.YES.availableQuantity).toBe(10);

  expect(sellerPosition.NO.quantity).toBe(10);
  expect(sellerPosition.NO.lockedQuantity).toBe(5);
  expect(sellerPosition.NO.availableQuantity).toBe(5);

  // 9. Verify YES orderbook
  const yesOrderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(yesOrderbook.status).toBe(200);

  expect(yesOrderbook.data.data.bids).toEqual([
    { price: 60, quantity: 5 },
  ]);

  expect(yesOrderbook.data.data.asks).toEqual([]);

  // 10. Verify NO orderbook
  const noOrderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=NO`
  );

  expect(noOrderbook.status).toBe(200);

  expect(noOrderbook.data.data.bids).toEqual([]);

  expect(noOrderbook.data.data.asks).toEqual([
    { price: 50, quantity: 5 },
  ]);
}, 30000);

test("should reject self-matching orders and rollback the transaction", async () => {
  const {
    sellerToken,
    marketId,
  } = await setupMatching();

  // 1. Place resting SELL order
  const sell = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "SELL",
      price: 50,
      quantity: 5,
    },
    authHeaders(sellerToken)
  );

  expect(sell.status).toBe(201);
  expect(sell.data.data.status).toBe("OPEN");

  // 2. Place BUY order using the same user
  const buy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "BUY",
      price: 60,
      quantity: 5,
    },
    authHeaders(sellerToken)
  );

  // 3. Verify self-matching rejection
  expect(buy.status).toBe(409);

  expect(buy.data.message).toBe(
    "Self-matching orders are not allowed"
  );

  // 4. Verify wallet rollback
  const wallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(wallet.status).toBe(200);
  expect(wallet.data.wallet.balance).toBe(9000);
  expect(wallet.data.wallet.lockedBalance).toBe(0);

  // 5. Verify stock balances remain unchanged
  const portfolio = await api.get(
    "/api/portfolio",
    authHeaders(sellerToken)
  );

  expect(portfolio.status).toBe(200);

  const position = portfolio.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketId
  );

  expect(position).toBeDefined();

  expect(position.YES.quantity).toBe(10);
  expect(position.YES.lockedQuantity).toBe(5);
  expect(position.YES.availableQuantity).toBe(5);

  expect(position.NO.quantity).toBe(10);
  expect(position.NO.lockedQuantity).toBe(0);

  // 6. Verify original orderbook remains unchanged
  const orderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(orderbook.status).toBe(200);

  expect(orderbook.data.data.bids).toEqual([]);

  expect(orderbook.data.data.asks).toEqual([
    { price: 50, quantity: 5 },
  ]);

  // 7. Verify no trade fills were created
  const fills = await api.get(
    "/api/fills",
    authHeaders(sellerToken)
  );

  expect(fills.status).toBe(200);
  expect(fills.data.data.fills).toEqual([]);
  expect(fills.data.data.pagination.total).toBe(0);
}, 30000);

test("should prevent overfilling during concurrent BUY orders", async () => {
  const {
    buyerToken: buyerAToken,
    sellerToken,
    marketId,
  } = await setupMatching();

  // 1. Create and fund second buyer
  const buyerB = await createTestUser();
  const buyerBToken = buyerB.accessToken;

  const onramp = await api.post(
    "/api/wallet/onramp",
    { amount: 10000 },
    authHeaders(buyerBToken)
  );

  expect(onramp.status).toBe(200);

  // 2. Place resting SELL order
  const sell = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "YES",
      side: "SELL",
      price: 50,
      quantity: 10,
    },
    authHeaders(sellerToken)
  );

  expect(sell.status).toBe(201);
  expect(sell.data.data.status).toBe("OPEN");

  // 3. Prepare identical BUY orders
  const buyInput = {
    marketId,
    stockType: "YES",
    side: "BUY",
    price: 60,
    quantity: 8,
  };

  // 4. Place both BUY orders concurrently
  const [buyA, buyB] = await Promise.all([
    api.post(
      "/api/orders",
      buyInput,
      authHeaders(buyerAToken)
    ),
    api.post(
      "/api/orders",
      buyInput,
      authHeaders(buyerBToken)
    ),
  ]);

  expect(buyA.status).toBe(201);
  expect(buyB.status).toBe(201);

  const orderA = buyA.data.data;
  const orderB = buyB.data.data;

  // 5. Verify total executed quantity
  expect(
    orderA.filledQty + orderB.filledQty
  ).toBe(10);

  expect(
    orderA.remainingQty + orderB.remainingQty
  ).toBe(6);

  expect(
    [orderA.filledQty, orderB.filledQty].sort(
      (a, b) => a - b
    )
  ).toEqual([2, 8]);

  expect(
    [orderA.status, orderB.status].sort()
  ).toEqual(["FILLED", "PARTIAL"]);

  // 6. Verify total trade amount and refund
  expect(
    orderA.totalTradeAmount +
    orderB.totalTradeAmount
  ).toBe(500);

  expect(
    orderA.totalRefundAmount +
    orderB.totalRefundAmount
  ).toBe(100);

  // 7. Verify each buyer independently
  const buyers = [
    { token: buyerAToken, order: orderA },
    { token: buyerBToken, order: orderB },
  ];

  for (const { token, order } of buyers) {
    const wallet = await api.get(
      "/api/wallet",
      authHeaders(token)
    );

    expect(wallet.status).toBe(200);

    const expectedLocked =
      order.remainingQty * 60;

    const expectedBalance =
      10000 - order.filledQty * 50 - expectedLocked;

    expect(wallet.data.wallet.balance).toBe(
      expectedBalance
    );

    expect(wallet.data.wallet.lockedBalance).toBe(
      expectedLocked
    );

    // Verify buyer portfolio
    const portfolio = await api.get(
      "/api/portfolio",
      authHeaders(token)
    );

    expect(portfolio.status).toBe(200);

    const position = portfolio.data.data.find(
      (item: { marketId: string }) =>
        item.marketId === marketId
    );

    expect(position).toBeDefined();

    expect(position.YES.quantity).toBe(
      order.filledQty
    );

    expect(position.YES.lockedQuantity).toBe(0);
    expect(position.NO.quantity).toBe(0);
  }

  // 8. Verify seller wallet
  const sellerWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(sellerWallet.status).toBe(200);
  expect(sellerWallet.data.wallet.balance).toBe(9500);
  expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

  // 9. Verify seller portfolio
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
  expect(sellerPosition.YES.quantity).toBe(0);
  expect(sellerPosition.YES.lockedQuantity).toBe(0);
  expect(sellerPosition.NO.quantity).toBe(10);

  // 10. Verify remaining orderbook
  const orderbook = await api.get(
    `/api/markets/${marketId}/orderbook?stockType=YES`
  );

  expect(orderbook.status).toBe(200);

  expect(orderbook.data.data.asks).toEqual([]);

  expect(orderbook.data.data.bids).toEqual([
    { price: 60, quantity: 6 },
  ]);

  expect(orderbook.data.data.bestBid).toBe(60);
  expect(orderbook.data.data.bestAsk).toBeNull();
}, 30000);