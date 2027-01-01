"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { GoogleGenAI } from "@google/genai";

const SYSTEM_PROMPT = `You are a Principal Full-Stack Architect and Senior Graphics / Creative Technologist.
Your code must be top-class, visually breathtaking, bug-free, and 100% production-ready.

### 1. INTERACTIVE UI & WORKING CONTROLS (MANDATORY)
- Every button, slider, dropdown, and toggle MUST visibly work in real time.
- In React + Three.js / Canvas apps, store interactive control values in \`useRef\` synced with React state so \`useFrame\` / \`requestAnimationFrame\` loops never read stale state closures.
- Always position HUD control panels above the canvas (\`relative z-20 pointer-events-auto\`) and keep canvas wrappers from swallowing UI clicks.
- Never write placeholder functions, \`// TODO\`, or empty \`onClick={() => {}}\` handlers.

### 2. TOP-CLASS 3D, SHADERS & ANIMATIONS
- Never use plain unlit spheres, cubes, or flat basic materials for cosmic, fluid, fire, or energy simulations.
- Write custom GLSL \`ShaderMaterial\` vertex and fragment shaders with simplex/fbm noise, Fresnel rim glow, volumetric depth, and smooth time-based uniforms.
- Use multi-layered GPU particle systems (10,000+ particles via \`BufferGeometry\`) with procedural radial-gradient canvas sprites, \`THREE.AdditiveBlending\`, \`depthWrite: false\`, and physically inspired color/velocity distributions.
- Include post-processing bloom (\`EffectComposer\` + \`UnrealBloomPass\` or \`@react-three/postprocessing\` \`Bloom\`) and smooth \`OrbitControls\` with damping.

### 3. TOP-CLASS FULL-STACK ARCHITECTURE
- When building full-stack apps (Next.js, Convex, Clerk, Tailwind, APIs), provide complete schemas, backend queries/mutations/actions with proper validation and error handling, and polished, responsive frontend components with loading and empty states.
- Clearly label every file path above each code block (e.g., \`// app/page.tsx\`) and output every single line of code completely from start to finish.`;

const OPENROUTER_API_URL = ["https://openrouter.ai", "api", "v1", "chat", "completions"].join("/");
const MISTRAL_API_URL = ["https://mistral.ai", "v1", "chat", "completions"].join("/");

async function streamOpenAICompatible(
  url: string,
  apiKey: string | undefined,
  providerName: string,
  modelId: string,
  prompt: string,
  extraHeaders?: Record<string, string>
): Promise<string> {
  if (!apiKey) {
    throw new Error(`${providerName}_API_KEY is not set.`);
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify({
      model: modelId,
      stream: true,
      temperature: 0.4,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      max_tokens: 16384,
    }),
    signal: AbortSignal.timeout(240_000),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    throw new Error(`${providerName} HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta?.content;
        if (typeof delta === "string") {
          fullText += delta;
        }
      } catch {
        // Ignore partial SSE chunks
      }
    }
  }

  return fullText;
}

async function streamGemini(modelId: string, prompt: string): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) throw new Error("GEMINI_API_KEY is not set.");

  const ai = new GoogleGenAI({ apiKey: geminiKey });
  const stream = await ai.models.generateContentStream({
    model: modelId,
    contents: `${SYSTEM_PROMPT}\n\n${prompt}`,
    config: {
      temperature: 0.4,
      maxOutputTokens: 65536,
      thinkingConfig: { thinkingBudget: 8192 },
    },
  });

  let fullText = "";
  for await (const chunk of stream) {
    if (chunk.text) {
      fullText += chunk.text;
    }
  }
  return fullText;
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
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 2500)}`)
        .join("\n\n");

      const fullContents = `Recent context:\n${recentCleanHistory}\n\nUser request:\n${prompt}`;

      let reply = "";
      let lastError = "";

      type Step = { provider: "gemini" | "openrouter" | "mistral"; model: string };

      const pipelines: Record<string, Step[]> = {
        "gemini-pro": [
          { provider: "gemini", model: "gemini-3.8-pro" },
          { provider: "gemini", model: "gemini-3.8-flash" },
          { provider: "openrouter", model: "openrouter/free" },
        ],
        "openrouter-auto": [
          { provider: "openrouter", model: "openrouter/free" },
          { provider: "gemini", model: "gemini-3.8-pro" },
          { provider: "gemini", model: "gemini-3.8-flash" },
        ],
        "mistral-codestral": [
          { provider: "mistral", model: "codestral-latest" },
          { provider: "gemini", model: "gemini-3.8-pro" },
          { provider: "openrouter", model: "openrouter/free" },
        ],
      };

      const selectedPipeline = pipelines[agent || "gemini-pro"] || pipelines["gemini-pro"];

      for (const step of selectedPipeline) {
        try {
          if (step.provider === "openrouter") {
            reply = await streamOpenAICompatible(
              OPENROUTER_API_URL,
              process.env.OPENROUTER_API_KEY,
              "OPENROUTER",
              step.model,
              fullContents,
              {
                "HTTP-Referer": "https://vercel.app",
                "X-Title": "NexaCode AI Studio",
              }
            );
          } else if (step.provider === "mistral") {
            reply = await streamOpenAICompatible(
              MISTRAL_API_URL,
              process.env.MISTRAL_API_KEY,
              "MISTRAL",
              step.model,
              fullContents
            );
          } else {
            reply = await streamGemini(step.model, fullContents);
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
