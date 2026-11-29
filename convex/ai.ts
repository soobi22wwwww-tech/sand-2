"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { GoogleGenAI } from "@google/genai";

export const generateCodeReply = action({
  args: { prompt: v.string() },
  handler: async (ctx, { prompt }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in first.");

    const sub = await ctx.runQuery(api.polar.getSubscriptionStatus);
    if (!sub?.isPro) {
      throw new Error("Pro subscription required to use the AI Coding Assistant.");
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set in Convex Environment Variables.");
    }

    const history = await ctx.runQuery(internal.messages.getRecentHistory, {
      userId: identity.subject,
    });

    const ai = new GoogleGenAI({ apiKey });

    const formattedHistory = history
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
      .join("\n\n");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are an expert full-stack AI coding assistant. Provide clean, production-ready code with clear explanations.\n\nConversation so far:\n${formattedHistory}\n\nUser: ${prompt}`,
    });

    const reply = response.text ?? "Sorry, I could not generate a response.";

    await ctx.runMutation(internal.messages.saveAssistantMessage, {
      userId: identity.subject,
      content: reply,
    });

    return reply;
  },
});
