"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { GoogleGenAI } from "@google/genai";

const SYSTEM_PROMPT = `You are a world-class creative technologist, graphics programmer, and full-stack AI engineer.
When building 3D scenes, Three.js / React Three Fiber simulations, or interactive apps:
1. WORKING UI & BUTTONS (CRITICAL):
   - Every button, slider, and toggle MUST actually work and visibly affect the simulation or app state in real time.
   - Store interactive controls in refs (useRef) synced with React state so useFrame() loops never suffer from stale closures.
   - Always give HUD overlays higher z-index (z-20) and pointer-events-auto so the 3D Canvas never blocks button clicks.
   - Never leave stubbed or empty onClick handlers.
2. PHOTOREALISTIC 3D & ANIMATIONS:
   - Never use plain unlit spheres or basic primitives for cosmic/energy effects.
   - Build custom GLSL vertex/fragment shaders (ShaderMaterial) for volumetric cores, plasma turbulence, shockwaves, and Fresnel glow.
   - Use multi-layered GPU particle systems with custom soft-glow canvas textures, THREE.AdditiveBlending, depthWrite: false, and dynamic velocity/color gradients.
   - Include post-processing bloom (EffectComposer + UnrealBloomPass or @react-three/postprocessing Bloom) and smooth OrbitControls with damping.
3. COMPLETE CODE:
   - Always output complete, runnable, self-contained, production-ready code from start to finish without placeholders, omissions, or truncation.`;

const OPENROUTER_API_URL = ["https://openrouter.ai", "api", "v1", "chat", "completions"].join("/");

async function callOpenRouter(modelId: string, prompt: string): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set in Convex Environment Variables.");
  }

  const res = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://vercel.app",
      "X-Title": "NexaCode AI Studio",
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      max_tokens: 16384,
    }),
    // Fail fast (40s) if free OpenRouter queue is slow so Gemini takes over immediately
    signal: AbortSignal.timeout(40_000),
  });

  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`OpenRouter returned non-JSON (HTTP ${res.status})`);
  }

  if (!res.ok) {
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `OpenRouter HTTP ${res.status}`);
  }

  const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
  return choices?.[0]?.message?.content || "";
}

export const generateCodeReply = internalAction({
  args: {
    userId: v.string(),
    prompt: v.string(),
    agent: v.optional(v.string()),
  },
  handler: async (ctx, { userId, prompt, agent }) => {
    try {
      const history = await ctx.runQuery(internal.messages.getRecentHistory, {
        userId,
      });

      const recentCleanHistory = history
        .filter((m) => !m.content.startsWith("⚠️"))
        .slice(-4)
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 2000)}`)
        .join("\n\n");

      const fullContents = `Recent context:\n${recentCleanHistory}\n\nUser: ${prompt}`;

      let reply = "";
      let lastError = "";

      type Step = { provider: "gemini" | "openrouter"; model: string };

      const pipelines: Record<string, Step[]> = {
        "opencode-qwen": [
          { provider: "openrouter", model: "qwen/qwen-2.5-coder-32b-instruct:free" },
          { provider: "gemini", model: "gemini-3.8-flash" },
          { provider: "gemini", model: "gemini-3.6-flash" },
        ],
        "opencode-llama": [
          { provider: "openrouter", model: "meta-llama/llama-3.3-70b-instruct:free" },
          { provider: "gemini", model: "gemini-3.8-flash" },
          { provider: "gemini", model: "gemini-3.6-flash" },
        ],
        "gemini-pro": [
          { provider: "gemini", model: "gemini-3.8-flash" },
          { provider: "gemini", model: "gemini-3.6-flash" },
          { provider: "openrouter", model: "qwen/qwen-2.5-coder-32b-instruct:free" },
        ],
      };

      const selectedPipeline = pipelines[agent || "gemini-pro"] || pipelines["gemini-pro"];

      for (const step of selectedPipeline) {
        try {
          if (step.provider === "openrouter") {
            reply = await callOpenRouter(step.model, fullContents);
          } else {
            const geminiKey = process.env.GEMINI_API_KEY;
            if (!geminiKey) throw new Error("GEMINI_API_KEY is not set.");
            const ai = new GoogleGenAI({ apiKey: geminiKey });
            const response = await ai.models.generateContent({
              model: step.model,
              contents: `${SYSTEM_PROMPT}\n\n${fullContents}`,
              config: {
                maxOutputTokens: 32768,
                thinkingConfig: { thinkingBudget: 2048 },
                abortSignal: AbortSignal.timeout(95_000),
              },
            });
            reply = response.text || "";
          }

          if (reply && reply.trim().length > 20) break;
        } catch (err: unknown) {
          lastError = err instanceof Error ? err.message : String(err);
          console.error(`${step.provider}/${step.model} failed:`, lastError);
          await new Promise((r) => setTimeout(r, 800));
        }
      }

      if (!reply) {
        reply = `⚠️ AI servers are temporarily busy (${lastError}). Please click Send again.`;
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
