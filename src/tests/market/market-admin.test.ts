
import { beforeAll, describe, expect, test } from "bun:test";
import { api, authHeaders } from "../helper/api";
import {
  createTestUser,
  loginTestAdmin,
} from "../helper/auth";
import { createClosedMarket, createOpenMarket, createTestMarket } from "../helper/market";

let adminToken: string;
let userToken: string;

beforeAll(async () => {
  const admin = await loginTestAdmin();
  const user = await createTestUser();

  adminToken = admin.accessToken;
  userToken = user.accessToken;
});

describe("PATCH /api/markets/:marketId/approve", () => {
  test("should allow admin to approve a PENDING market", async () => {
    const market = await createTestMarket(userToken);

    const response = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(adminToken)
    );

    expect(response.status).toBe(200);

    const detail = await api.get(
      `/api/markets/${market.id}`
    );

    expect(detail.status).toBe(200);
    expect(detail.data.market.status).toBe("OPEN");
  });

  test("should reject approval by a normal user", async () => {
    const market = await createTestMarket(userToken);

    const response = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(userToken)
    );

    expect(response.status).toBe(403);
  });

  test("should reject an unauthenticated request", async () => {
    const market = await createTestMarket(userToken);

    const response = await api.patch(
      `/api/markets/${market.id}/approve`
    );

    expect(response.status).toBe(401);
  });

  test("should reject an invalid market ID", async () => {
    const response = await api.patch(
      "/api/markets/invalid-id/approve",
      {},
      authHeaders(adminToken)
    );

    expect(response.status).toBe(400);
  });

  test("should reject approval of an already OPEN market", async () => {
    const market = await createTestMarket(userToken);

    const firstApproval = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(adminToken)
    );

    expect(firstApproval.status).toBe(200);

    const secondApproval = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(adminToken)
    );

    expect(secondApproval.status).toBe(409);
  });

  test("should initialize YES and NO orderbooks", async () => {
    const market = await createTestMarket(userToken);

    const approval = await api.patch(
      `/api/markets/${market.id}/approve`,
      {},
      authHeaders(adminToken)
    );

    expect(approval.status).toBe(200);

    for (const stockType of ["YES", "NO"]) {
      const response = await api.get(
        `/api/markets/${market.id}/orderbook`,
        {
          params: { stockType },
        }
      );

      expect(response.status).toBe(200);
      expect(response.data.data.stockType).toBe(stockType);
      expect(response.data.data.bids).toEqual([]);
      expect(response.data.data.asks).toEqual([]);
    }
  },15000);
});



describe("PATCH /api/markets/:marketId/reject", () => {
    test("should allow admin to reject a PENDING market", async () => {
      const market = await createTestMarket(userToken);
  
      const response = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(200);
  
      const myMarkets = await api.get(
        "/api/markets/my",
        authHeaders(userToken)
      );
  
      expect(myMarkets.status).toBe(200);
  
      const rejectedMarket = myMarkets.data.markets.find(
        (item: { _id: string }) => item._id === market.id
      );
  
      expect(rejectedMarket).toBeDefined();
      expect(rejectedMarket.status).toBe("REJECTED");
    }, 15000);
  
    test("should reject a request from a normal user", async () => {
      const market = await createTestMarket(userToken);
  
      const response = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(userToken)
      );
  
      expect(response.status).toBe(403);
    }, 15000);
  
    test("should reject an unauthenticated request", async () => {
      const market = await createTestMarket(userToken);
  
      const response = await api.patch(
        `/api/markets/${market.id}/reject`
      );
  
      expect(response.status).toBe(401);
    }, 15000);
  
    test("should reject an invalid market ID", async () => {
      const response = await api.patch(
        "/api/markets/invalid-id/reject",
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should not reject an already REJECTED market", async () => {
      const market = await createTestMarket(userToken);
  
      const firstRejection = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(adminToken)
      );
  
      expect(firstRejection.status).toBe(200);
  
      const secondRejection = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(adminToken)
      );
  
      expect(secondRejection.status).toBe(409);
    }, 15000);
  
    test("should not reject an OPEN market", async () => {
      const market = await createTestMarket(userToken);
  
      const approval = await api.patch(
        `/api/markets/${market.id}/approve`,
        {},
        authHeaders(adminToken)
      );
  
      expect(approval.status).toBe(200);
  
      const response = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(409);
    }, 15000);
  
    test("should not expose a REJECTED market publicly", async () => {
      const market = await createTestMarket(userToken);
  
      const rejection = await api.patch(
        `/api/markets/${market.id}/reject`,
        {},
        authHeaders(adminToken)
      );
  
      expect(rejection.status).toBe(200);
  
      const response = await api.get(
        `/api/markets/${market.id}`
      );
  
      expect(response.status).toBe(404);
    }, 15000);
  });



describe("PATCH /api/markets/:marketId/close", () => {
    test("should allow admin to close an OPEN market", async () => {
      const market = await createOpenMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(200);
  
      const detail = await api.get(
        `/api/markets/${market.id}`
      );
  
      expect(detail.status).toBe(200);
      expect(detail.data.market.status).toBe("CLOSED");
    }, 15000);
  
    test("should reject a close request from a normal user", async () => {
      const market = await createOpenMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/close`,
        {},
        authHeaders(userToken)
      );
  
      expect(response.status).toBe(403);
    }, 15000);
  
    test("should reject an unauthenticated request", async () => {
      const market = await createOpenMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/close`
      );
  
      expect(response.status).toBe(401);
    }, 15000);
  
    test("should reject an invalid market ID", async () => {
      const response = await api.patch(
        "/api/markets/invalid-id/close",
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should not close a PENDING market", async () => {
      const market = await createTestMarket(userToken);
  
      const response = await api.patch(
        `/api/markets/${market.id}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(409);
    }, 15000);
  
    test("should not close an already CLOSED market", async () => {
      const market = await createOpenMarket(
        userToken,
        adminToken
      );
  
      const firstClose = await api.patch(
        `/api/markets/${market.id}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(firstClose.status).toBe(200);
  
      const secondClose = await api.patch(
        `/api/markets/${market.id}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(secondClose.status).toBe(409);
    }, 15000);
  });
  


  describe("PATCH /api/markets/:marketId/resolve", () => {
    test("should resolve a CLOSED market with YES", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(200);
  
      const detail = await api.get(
        `/api/markets/${market.id}`
      );
  
      expect(detail.status).toBe(200);
      expect(detail.data.market.status).toBe("RESOLVED");
      expect(detail.data.market.resolution).toBe("YES");
    }, 15000);
  
    test("should resolve a CLOSED market with NO", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "NO" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(200);
  
      const detail = await api.get(
        `/api/markets/${market.id}`
      );
  
      expect(detail.status).toBe(200);
      expect(detail.data.market.status).toBe("RESOLVED");
      expect(detail.data.market.resolution).toBe("NO");
    }, 15000);
  
    test("should reject resolution by a normal user", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" },
        authHeaders(userToken)
      );
  
      expect(response.status).toBe(403);
    }, 15000);
  
    test("should reject an unauthenticated request", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" }
      );
  
      expect(response.status).toBe(401);
    }, 15000);
  
    test("should reject an invalid market ID", async () => {
      const response = await api.patch(
        "/api/markets/invalid-id/resolve",
        { resolution: "YES" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(400);
    });
  
    test("should reject an invalid resolution", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "INVALID" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(400);
    }, 15000);
  
    test("should reject a missing resolution", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        {},
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(400);
    }, 15000);
  
    test("should not resolve a PENDING market", async () => {
      const market = await createTestMarket(userToken);
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(409);
    }, 15000);
  
    test("should not resolve an OPEN market", async () => {
      const market = await createOpenMarket(
        userToken,
        adminToken
      );
  
      const response = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" },
        authHeaders(adminToken)
      );
  
      expect(response.status).toBe(409);
    }, 15000);
  
    test("should not change an already RESOLVED market", async () => {
      const market = await createClosedMarket(
        userToken,
        adminToken
      );
  
      const firstResolution = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "YES" },
        authHeaders(adminToken)
      );
  
      expect(firstResolution.status).toBe(200);
  
      const secondResolution = await api.patch(
        `/api/markets/${market.id}/resolve`,
        { resolution: "NO" },
        authHeaders(adminToken)
      );
  
      expect(secondResolution.status).toBe(409);
  
      const detail = await api.get(
        `/api/markets/${market.id}`
      );
  
      expect(detail.status).toBe(200);
      expect(detail.data.market.status).toBe("RESOLVED");
      expect(detail.data.market.resolution).toBe("YES");
    }, 15000);
  });
    


  describe("Market Close - Order Settlement", () => {
    test("should cancel open orders and release locked balances when closing a market", async () => {
      const buyer = await createTestUser();
      const seller = await createTestUser();
  
      const buyerToken = buyer.accessToken;
      const sellerToken = seller.accessToken;
  
      const market = await createOpenMarket(
        sellerToken,
        adminToken
      );
  
      const marketId = market.id;
  
      // 1. Fund both users
      for (const token of [buyerToken, sellerToken]) {
        const onramp = await api.post(
          "/api/wallet/onramp",
          { amount: 10000 },
          authHeaders(token)
        );
  
        expect(onramp.status).toBe(200);
      }
  
      // 2. Split seller contracts
      const split = await api.post(
        `/api/markets/${marketId}/split`,
        { quantity: 10 },
        authHeaders(sellerToken)
      );
  
      expect(split.status).toBe(200);
  
      // 3. Place non-crossing BUY order
      const buy = await api.post(
        "/api/orders",
        {
          marketId,
          stockType: "YES",
          side: "BUY",
          price: 40,
          quantity: 10,
        },
        authHeaders(buyerToken)
      );
  
      expect(buy.status).toBe(201);
      expect(buy.data.data.status).toBe("OPEN");
  
      // 4. Place non-crossing SELL order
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
  
      // 5. Verify locked wallet funds
      const walletBefore = await api.get(
        "/api/wallet",
        authHeaders(buyerToken)
      );
  
      expect(walletBefore.status).toBe(200);
      expect(walletBefore.data.wallet.balance).toBe(9600);
      expect(walletBefore.data.wallet.lockedBalance).toBe(400);
  
      // 6. Verify locked contracts
      const portfolioBefore = await api.get(
        "/api/portfolio",
        authHeaders(sellerToken)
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
  
      // 7. Admin closes market
      const close = await api.patch(
        `/api/markets/${marketId}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(close.status).toBe(200);
  
      // 8. Verify market status
      const marketDetails = await api.get(
        `/api/markets/${marketId}`
      );
  
      expect(marketDetails.status).toBe(200);
      expect(marketDetails.data.market.status).toBe("CLOSED");
  
      // 9. Verify buyer refund
      const buyerWallet = await api.get(
        "/api/wallet",
        authHeaders(buyerToken)
      );
  
      expect(buyerWallet.status).toBe(200);
      expect(buyerWallet.data.wallet.balance).toBe(10000);
      expect(buyerWallet.data.wallet.lockedBalance).toBe(0);
  
      // 10. Verify seller contracts are unlocked
      const portfolioAfter = await api.get(
        "/api/portfolio",
        authHeaders(sellerToken)
      );
  
      expect(portfolioAfter.status).toBe(200);
  
      const positionAfter = portfolioAfter.data.data.find(
        (item: { marketId: string }) =>
          item.marketId === marketId
      );
  
      expect(positionAfter).toBeDefined();
      expect(positionAfter.status).toBe("CLOSED");
  
      expect(positionAfter.YES).toEqual({
        quantity: 10,
        lockedQuantity: 0,
        availableQuantity: 10,
      });
  
      expect(positionAfter.NO).toEqual({
        quantity: 10,
        lockedQuantity: 0,
        availableQuantity: 10,
      });
  
      // 11. Verify seller wallet remains unchanged
      const sellerWallet = await api.get(
        "/api/wallet",
        authHeaders(sellerToken)
      );
  
      expect(sellerWallet.status).toBe(200);
      expect(sellerWallet.data.wallet.balance).toBe(9000);
      expect(sellerWallet.data.wallet.lockedBalance).toBe(0);
  
      // 12. Verify both orderbooks are empty
      for (const stockType of ["YES", "NO"]) {
        const orderbook = await api.get(
          `/api/markets/${marketId}/orderbook?stockType=${stockType}`
        );
  
        expect(orderbook.status).toBe(200);
        expect(orderbook.data.data.bids).toEqual([]);
        expect(orderbook.data.data.asks).toEqual([]);
      }
  
      // 13. Verify BUY order cannot be cancelled again
      const cancelBuy = await api.post(
        `/api/orders/${buy.data.data.orderId}/cancel`,
        { side: "BUY" },
        authHeaders(buyerToken)
      );
  
      expect(cancelBuy.status).toBe(409);
  
      // 14. Verify SELL order cannot be cancelled again
      const cancelSell = await api.post(
        `/api/orders/${sell.data.data.orderId}/cancel`,
        { side: "SELL" },
        authHeaders(sellerToken)
      );
  
      expect(cancelSell.status).toBe(409);
  
      // 15. Verify duplicate close is rejected
      const closeAgain = await api.patch(
        `/api/markets/${marketId}/close`,
        {},
        authHeaders(adminToken)
      );
  
      expect(closeAgain.status).toBe(409);
  
      // 16. Verify no duplicate refund
      const finalWallet = await api.get(
        "/api/wallet",
        authHeaders(buyerToken)
      );
  
      expect(finalWallet.status).toBe(200);
      expect(finalWallet.data.wallet.balance).toBe(10000);
      expect(finalWallet.data.wallet.lockedBalance).toBe(0);
    }, 60000);


test("should cancel partial orders without reversing executed trades", async () => {
  const buyer = await createTestUser();
  const seller = await createTestUser();

  const buyerToken = buyer.accessToken;
  const sellerToken = seller.accessToken;

  const market = await createOpenMarket(
    sellerToken,
    adminToken
  );

  const marketId = market.id;

  // Fund both users
  for (const token of [buyerToken, sellerToken]) {
    const onramp = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(token)
    );

    expect(onramp.status).toBe(200);
  }

  // Split seller contracts
  const split = await api.post(
    `/api/markets/${marketId}/split`,
    { quantity: 10 },
    authHeaders(sellerToken)
  );

  expect(split.status).toBe(200);

  // Create partial YES BUY order
  const yesSell = await api.post(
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

  expect(yesSell.status).toBe(201);
  expect(yesSell.data.data.status).toBe("OPEN");

  const yesBuy = await api.post(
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

  expect(yesBuy.status).toBe(201);
  expect(yesBuy.data.data.status).toBe("PARTIAL");
  expect(yesBuy.data.data.filledQty).toBe(4);
  expect(yesBuy.data.data.remainingQty).toBe(6);

  // Create partial NO SELL order
  const noBuy = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "NO",
      side: "BUY",
      price: 60,
      quantity: 4,
    },
    authHeaders(buyerToken)
  );

  expect(noBuy.status).toBe(201);
  expect(noBuy.data.data.status).toBe("OPEN");

  const noSell = await api.post(
    "/api/orders",
    {
      marketId,
      stockType: "NO",
      side: "SELL",
      price: 50,
      quantity: 10,
    },
    authHeaders(sellerToken)
  );

  expect(noSell.status).toBe(201);
  expect(noSell.data.data.status).toBe("PARTIAL");
  expect(noSell.data.data.filledQty).toBe(4);
  expect(noSell.data.data.remainingQty).toBe(6);

  // Verify buyer wallet before closing
  const walletBefore = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(walletBefore.status).toBe(200);
  expect(walletBefore.data.wallet.balance).toBe(9200);
  expect(walletBefore.data.wallet.lockedBalance).toBe(360);

  // Verify seller locked contracts
  const portfolioBefore = await api.get(
    "/api/portfolio",
    authHeaders(sellerToken)
  );

  expect(portfolioBefore.status).toBe(200);

  const positionBefore = portfolioBefore.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketId
  );

  expect(positionBefore).toBeDefined();
  expect(positionBefore.NO.quantity).toBe(6);
  expect(positionBefore.NO.lockedQuantity).toBe(6);
  expect(positionBefore.NO.availableQuantity).toBe(0);

  // Close market
  const close = await api.patch(
    `/api/markets/${marketId}/close`,
    {},
    authHeaders(adminToken)
  );

  expect(close.status).toBe(200);

  // Verify remaining BUY funds are refunded
  const buyerWallet = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(buyerWallet.status).toBe(200);
  expect(buyerWallet.data.wallet.balance).toBe(9560);
  expect(buyerWallet.data.wallet.lockedBalance).toBe(0);

  // Verify executed SELL payments are retained
  const sellerWallet = await api.get(
    "/api/wallet",
    authHeaders(sellerToken)
  );

  expect(sellerWallet.status).toBe(200);
  expect(sellerWallet.data.wallet.balance).toBe(9440);
  expect(sellerWallet.data.wallet.lockedBalance).toBe(0);

  // Verify contract ownership and released locks
  for (const { token, quantity } of [
    { token: buyerToken, quantity: 4 },
    { token: sellerToken, quantity: 6 },
  ]) {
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
    expect(position.status).toBe("CLOSED");

    for (const type of ["YES", "NO"] as const) {
      expect(position[type]).toEqual({
        quantity,
        lockedQuantity: 0,
        availableQuantity: quantity,
      });
    }
  }

  // Verify executed fills are retained
  for (const token of [buyerToken, sellerToken]) {
    const fills = await api.get(
      "/api/fills",
      authHeaders(token)
    );

    expect(fills.status).toBe(200);
    expect(fills.data.data.fills).toHaveLength(2);

    expect(
      fills.data.data.fills.reduce(
        (total: number, fill: { qty: number }) =>
          total + fill.qty,
        0
      )
    ).toBe(8);
  }

  // Verify both orderbooks are empty
  for (const stockType of ["YES", "NO"]) {
    const orderbook = await api.get(
      `/api/markets/${marketId}/orderbook?stockType=${stockType}`
    );

    expect(orderbook.status).toBe(200);
    expect(orderbook.data.data.bids).toEqual([]);
    expect(orderbook.data.data.asks).toEqual([]);
  }

  // Verify partial orders cannot be cancelled again
  const cancelBuy = await api.post(
    `/api/orders/${yesBuy.data.data.orderId}/cancel`,
    { side: "BUY" },
    authHeaders(buyerToken)
  );

  expect(cancelBuy.status).toBe(409);

  const cancelSell = await api.post(
    `/api/orders/${noSell.data.data.orderId}/cancel`,
    { side: "SELL" },
    authHeaders(sellerToken)
  );

  expect(cancelSell.status).toBe(409);
}, 60000);


test("should not affect orders and locked balances of other markets", async () => {
  const buyer = await createTestUser();
  const seller = await createTestUser();

  const buyerToken = buyer.accessToken;
  const sellerToken = seller.accessToken;

  // Fund both users
  for (const token of [buyerToken, sellerToken]) {
    const onramp = await api.post(
      "/api/wallet/onramp",
      { amount: 10000 },
      authHeaders(token)
    );

    expect(onramp.status).toBe(200);
  }

  // Create two independent markets
  const marketA = await createOpenMarket(
    sellerToken,
    adminToken
  );

  const marketB = await createOpenMarket(
    sellerToken,
    adminToken
  );

  // Split contracts in both markets
  for (const market of [marketA, marketB]) {
    const split = await api.post(
      `/api/markets/${market.id}/split`,
      { quantity: 10 },
      authHeaders(sellerToken)
    );

    expect(split.status).toBe(200);
  }

  // Create active orders in both markets
  const orders = [
    {
      token: buyerToken,
      marketId: marketA.id,
      side: "BUY",
      price: 40,
      quantity: 5,
    },
    {
      token: sellerToken,
      marketId: marketA.id,
      side: "SELL",
      price: 60,
      quantity: 5,
    },
    {
      token: buyerToken,
      marketId: marketB.id,
      side: "BUY",
      price: 50,
      quantity: 8,
    },
    {
      token: sellerToken,
      marketId: marketB.id,
      side: "SELL",
      price: 70,
      quantity: 4,
    },
  ];

  for (const { token, ...order } of orders) {
    const response = await api.post(
      "/api/orders",
      {
        ...order,
        stockType: "YES",
      },
      authHeaders(token)
    );

    expect(response.status).toBe(201);
    expect(response.data.data.status).toBe("OPEN");
  }

  // Verify combined locked funds
  const walletBefore = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(walletBefore.status).toBe(200);
  expect(walletBefore.data.wallet.balance).toBe(9400);
  expect(walletBefore.data.wallet.lockedBalance).toBe(600);

  // Close only Market A
  const close = await api.patch(
    `/api/markets/${marketA.id}/close`,
    {},
    authHeaders(adminToken)
  );

  expect(close.status).toBe(200);

  // Verify only Market A funds are refunded
  const walletAfter = await api.get(
    "/api/wallet",
    authHeaders(buyerToken)
  );

  expect(walletAfter.status).toBe(200);
  expect(walletAfter.data.wallet.balance).toBe(9600);
  expect(walletAfter.data.wallet.lockedBalance).toBe(400);

  // Verify seller positions
  const portfolio = await api.get(
    "/api/portfolio",
    authHeaders(sellerToken)
  );

  expect(portfolio.status).toBe(200);

  const positionA = portfolio.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketA.id
  );

  const positionB = portfolio.data.data.find(
    (item: { marketId: string }) =>
      item.marketId === marketB.id
  );

  expect(positionA).toBeDefined();
  expect(positionB).toBeDefined();

  expect(positionA.status).toBe("CLOSED");
  expect(positionA.YES).toEqual({
    quantity: 10,
    lockedQuantity: 0,
    availableQuantity: 10,
  });

  expect(positionB.status).toBe("OPEN");
  expect(positionB.YES).toEqual({
    quantity: 10,
    lockedQuantity: 4,
    availableQuantity: 6,
  });

  // Verify Market A orderbook is empty
  const orderbookA = await api.get(
    `/api/markets/${marketA.id}/orderbook?stockType=YES`
  );

  expect(orderbookA.status).toBe(200);
  expect(orderbookA.data.data.bids).toEqual([]);
  expect(orderbookA.data.data.asks).toEqual([]);

  // Verify Market B orders remain active
  const orderbookB = await api.get(
    `/api/markets/${marketB.id}/orderbook?stockType=YES`
  );

  expect(orderbookB.status).toBe(200);

  expect(orderbookB.data.data.bids).toEqual([
    { price: 50, quantity: 8 },
  ]);

  expect(orderbookB.data.data.asks).toEqual([
    { price: 70, quantity: 4 },
  ]);

  // Verify Market B remains open
  const marketDetails = await api.get(
    `/api/markets/${marketB.id}`
  );

  expect(marketDetails.status).toBe(200);
  expect(marketDetails.data.market.status).toBe("OPEN");
}, 60000);

  });
  