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
  handler: async (_ctx, _args) => {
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

    const sub = await polar.getCurrentSubscription(ctx, {
      userId: identity.subject,
    });

    if (!sub) {
      return { isPro: false, expiresAt: null, status: "none" };
    }

    const periodEnd = sub.currentPeriodEnd
      ? new Date(sub.currentPeriodEnd).getTime()
      : sub.currentPeriodStart
      ? new Date(sub.currentPeriodStart).getTime() + THIRTY_DAYS_MS
      : sub.createdAt
      ? new Date(sub.createdAt).getTime() + THIRTY_DAYS_MS
      : Date.now() + THIRTY_DAYS_MS;

    const isActiveStatus = sub.status === "active" || sub.status === "trialing";
    const isExpired =
      !isActiveStatus || (Boolean(sub.cancelAtPeriodEnd) && periodEnd <= Date.now());

    return {
      isPro: !isExpired,
      expiresAt: periodEnd,
      status: isExpired ? "expired" : sub.status,
    };
  },
});
