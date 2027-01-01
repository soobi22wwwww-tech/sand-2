import { Polar } from "@convex-dev/polar";
import { api, components } from "./_generated/api";
import { query } from "./_generated/server";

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

    const isPro = sub.status === "active" || sub.status === "trialing";
    const expiresAt = sub.currentPeriodEnd
      ? new Date(sub.currentPeriodEnd).getTime()
      : null;

    return {
      isPro,
      expiresAt,
      status: sub.status,
    };
  },
});
