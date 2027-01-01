import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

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

    await ctx.db.insert("messages", {
      userId: identity.subject,
      role: "user",
      content: prompt,
      createdAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.ai.generateCodeReply, {
      userId: identity.subject,
      prompt,
      agent,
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
