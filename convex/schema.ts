import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  messages: defineTable({
    userId: v.string(),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),

  proPasses: defineTable({
    userId: v.string(),
    expiresAt: v.number(),
    lastOrderId: v.optional(v.string()),
  }).index("by_user", ["userId"]),
});
