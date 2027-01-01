import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { polar } from "./polar";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const PAID_AGENTS = new Set(["gemini-pro", "mistral-codestral"]);

export const listMessages = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .order("desc")
      .take(40);
    return messages.reverse();
  },
});

export const getRecentHistory = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(10);
    return messages.reverse();
  },
});

export const enqueuePrompt = mutation({
  args: {
    prompt: v.string(),
    agent: v.optional(v.string()),
  },
  handler: async (ctx, { prompt, agent }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const requestedAgent = agent || "openrouter-auto";

    if (PAID_AGENTS.has(requestedAgent)) {
      const sub = await polar.getCurrentSubscription(ctx, {
        userId: identity.subject,
      });

      if (!sub) {
        throw new Error(
          "Pro plan required to use Gemini 3.8 Pro and Mistral Codestral."
        );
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

      if (isExpired) {
        throw new Error(
          "Your Pro subscription has ended. Upgrade to Pro to unlock Gemini 3.8 Pro and Mistral Codestral."
        );
      }
    }

    await ctx.db.insert("messages", {
      userId: identity.subject,
      role: "user",
      content: prompt,
      createdAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.ai.generateCodeReply, {
      userId: identity.subject,
      prompt,
      agent: requestedAgent,
    });
  },
});

export const saveAssistantMessage = internalMutation({
  args: { userId: v.string(), content: v.string() },
  handler: async (ctx, { userId, content }) => {
    await ctx.db.insert("messages", {
      userId,
      role: "assistant",
      content,
      createdAt: Date.now(),
    });
  },
});
