"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { GoogleGenAI } from "@google/genai";

export const generateCodeReply = internalAction({
  args: { userId: v.string(), prompt: v.string() },
  handler: async (ctx, { userId, prompt }) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not set in Convex Environment Variables.");
      }

      const history = await ctx.runQuery(internal.messages.getRecentHistory, {
        userId,
      });

      const ai = new GoogleGenAI({ apiKey });

      const recentCleanHistory = history
        .filter((m) => !m.content.startsWith("⚠️"))
        .slice(-4)
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 2000)}`)
        .join("\n\n");

      const fullContents = `You are an expert full-stack AI coding assistant. Always output complete, runnable, production-ready code from start to finish without truncating or leaving files unfinished.\n\nRecent context:\n${recentCleanHistory}\n\nUser: ${prompt}`;

      let reply = "";
      let lastError = "";

      const models = [
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-3.5-flash-lite",
      ];

      for (const model of models) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: fullContents,
            config: {
              maxOutputTokens: 32768,
              thinkingConfig: { thinkingBudget: 1024 },
              abortSignal: AbortSignal.timeout(120_000),
            },
          });

          if (response.text) {
            reply = response.text;
            break;
          }
        } catch (err: unknown) {
          lastError = err instanceof Error ? err.message : String(err);
          console.error(`Model ${model} failed:`, lastError);
          await new Promise((r) => setTimeout(r, 1500));
        }
      }

      if (!reply) {
        reply = `⚠️ Google's Gemini servers are currently busy (${lastError}). Please click Send again in a few seconds.`;
      }

      await ctx.runMutation(internal.messages.saveAssistantMessage, {
        userId,
        content: reply,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await ctx.runMutation(internal.messages.saveAssistantMessage, {
        userId,
        content: `⚠️ Error generating code: ${msg}`,
      });
    }
  },
});
