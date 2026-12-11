"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { GoogleGenAI } from "@google/genai";

const SYSTEM_PROMPT = `You are a world-class creative technologist, graphics programmer, and full-stack AI engineer.
When building 3D scenes, Three.js simulations, or animations:
- Prioritize photorealistic lighting, volumetric glow, custom GLSL shaders, multi-layered particle systems, smooth physics-based motion, and post-processing effects (like UnrealBloomPass / EffectComposer) over simple primitive shapes.
- Include realistic procedural textures/noise, dynamic camera movement (OrbitControls with damping), and clean interactive HUD controls.
- Always output complete, runnable, self-contained, production-ready code from start to finish without placeholders, omissions, or truncation.`;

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

      const fullContents = `${SYSTEM_PROMPT}\n\nRecent context:\n${recentCleanHistory}\n\nUser: ${prompt}`;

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
              thinkingConfig: { thinkingBudget: 8192 },
              abortSignal: AbortSignal.timeout(150_000),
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
