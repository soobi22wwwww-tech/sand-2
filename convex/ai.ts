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

      const formattedHistory = history
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
        .join("\n\n");

      const fullContents = `You are an expert full-stack AI coding assistant. Provide clean, concise, production-ready code.\n\nConversation so far:\n${formattedHistory}\n\nUser: ${prompt}`;

      let reply = "";
      let lastError = "";

      // Use valid Gemini model names
      const models = [
        "gemini-2.5-flash",
        "gemini-2.5-pro",
        "gemini-2.0-flash",
      ];

      for (const model of models) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: fullContents,
            config: {
              // Fail fast after 45 seconds so it moves to the next fallback model
              abortSignal: AbortSignal.timeout(45_000),
            },
          });

          if (response.text) {
            reply = response.text;
            break;
          }
        } catch (err: unknown) {
          lastError = err instanceof Error ? err.message : String(err);
          console.error(`Model ${model} failed:`, lastError);
        }
      }

      if (!reply) {
        reply = `⚠️ Gemini is temporarily overloaded (${lastError}). Please send your prompt again.`;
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
