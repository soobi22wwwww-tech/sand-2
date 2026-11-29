import { v } from "convex/values";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";

export const listMessages = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    return await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .order("asc")
      .collect();
  },
});

export const sendUserMessage = mutation({
  args: { content: v.string() },
  handler: async (ctx, { content }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");

    await ctx.db.insert("messages", {
      userId: identity.subject,
      role: "user",
      content,
      createdAt: Date.now(),
    });
  },
});

export const getRecentHistory = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const all = await ctx.db
      .query("messages")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("asc")
      .collect();
    return all.slice(-10);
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
