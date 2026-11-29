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

    const fullContents = `You are an expert full-stack AI coding assistant. Provide clean, concise, production-ready code.\n\nConversation so far:\n${formattedHistory}\n\nUser: ${prompt}`;

    let reply = "Sorry, I could not generate a response.";
    const models = ["gemini-3.8-flash", "gemini-3-flash-preview", "gemini-2.5-pro", "gemini-2.0-flash"];

    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: fullContents,
        });
        if (response.text) {
          reply = response.text;
          break;
        }
      } catch (err) {
        if (model === models[models.length - 1]) throw err;
      }
    }

    await ctx.runMutation(internal.messages.saveAssistantMessage, {
      userId: identity.subject,
      content: reply,
    });

    return reply;
  },
});
