import { Fill } from "../models/fills";

export const getUserFills = async (
  userId: string,
  page: number = 1,
  limit: number = 20
) => {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error("Invalid page");
  }

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new Error("Invalid limit");
  }

  const skip = (page - 1) * limit;

  if (!Number.isSafeInteger(skip)) {
    throw new Error("Invalid page");
  }

  const filter = { userId };

  const [fills, total] = await Promise.all([
    Fill.find(filter)
      .populate({
        path: "orderbookId",
        select: "marketId type",
        populate: {
          path: "marketId",
          select: "title status",
        },
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Fill.countDocuments(filter),
  ]);

  return {
    fills,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: skip + fills.length < total,
    },
  };
};