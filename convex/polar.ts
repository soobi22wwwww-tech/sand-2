import { Polar } from "@convex-dev/polar";
import { v } from "convex/values";
import { api, components } from "./_generated/api";
import { mutation, query } from "./_generated/server";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const polar = new Polar(components.polar, {
  getUserInfo: async (ctx) => {
    const user: { email: string; userId: string } = await ctx.runQuery(
      api.polar.getCurrentUserInfo
    );
    return user;
  },
});

export const {
  changeCurrentSubscription,
  cancelCurrentSubscription,
  getConfiguredProducts,
  listAllProducts,
  generateCheckoutLink,
  generateCustomerPortalUrl,
} = polar.api();

export const getCurrentUserInfo = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("User not authenticated");
    }
    return {
      userId: identity.subject,
      email: identity.email ?? "",
    };
  },
});

export const saveSubscriptionFromPolar = mutation({
  args: {
    sub: v.optional(v.any()),
    isNew: v.optional(v.boolean()),
    userId: v.optional(v.string()),
    subscriptionId: v.optional(v.string()),
    productId: v.optional(v.string()),
    status: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId =
      args.userId ||
      args.sub?.metadata?.userId ||
      args.sub?.customer?.metadata?.userId;

    if (!userId || typeof userId !== "string") return null;

    const orderId = String(args.sub?.id ?? args.subscriptionId ?? "");
    const isPaidEvent =
      args.sub?.paid === true ||
      args.sub?.status === "paid" ||
      args.sub?.status === "active" ||
      args.status === "paid" ||
      args.status === "active";

    if (!isPaidEvent) return null;

    const existing = await ctx.db
      .query("proPasses")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    // Prevent duplicate webhook redeliveries from adding extra months
    if (existing && orderId && existing.lastOrderId === orderId) {
      return null;
    }

    const baseTime =
      existing && existing.expiresAt > Date.now() ? existing.expiresAt : Date.now();
    const newExpiresAt = baseTime + THIRTY_DAYS_MS;

    if (existing) {
      await ctx.db.patch(existing._id, {
        expiresAt: newExpiresAt,
        lastOrderId: orderId || existing.lastOrderId,
      });
    } else {
      await ctx.db.insert("proPasses", {
        userId,
        expiresAt: newExpiresAt,
        lastOrderId: orderId || undefined,
      });
    }

    return null;
  },
});

export const getSubscriptionStatus = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return { isPro: false, expiresAt: null, status: "unauthenticated" };
    }

    const pass = await ctx.db
      .query("proPasses")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();

    if (!pass) {
      return { isPro: false, expiresAt: null, status: "none" };
    }

    const isPro = pass.expiresAt > Date.now();
    return {
      isPro,
      expiresAt: pass.expiresAt,
      status: isPro ? "active" : "expired",
    };
  },
});
