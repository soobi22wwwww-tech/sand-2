"use client";

import React, { useState, useEffect } from "react";

const DEMO_SNIPPETS = [
  {
    agent: "OpenCode • Qwen 2.5 Coder 32B",
    badgeColor: "from-cyan-400 to-fuchsia-500",
    prompt: "Build a photorealistic 3D supernova with GLSL bloom...",
    code: `const supernovaShader = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uShockwave: { value: 1.4 } },
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fragmentShader: \`
    varying vec3 vNormal;
    void main() {
      float glow = pow(0.75 - dot(vNormal, vec3(0,0,1)), 3.0);
      gl_FragColor = vec4(vec3(0.2, 0.85, 1.0) * glow * 2.4, 1.0);
    }
  \`
});`,
  },
  {
    agent: "Google • Gemini 3.8 Flash",
    badgeColor: "from-amber-300 to-emerald-400",
    prompt: "Create a real-time Convex + WebRTC video call room...",
    code: `export const joinRoom = mutation({
  args: { roomId: v.string(), peerId: v.string() },
  handler: async (ctx, { roomId, peerId }) => {
    await ctx.db.insert("participants", {
      roomId, peerId, audioEnabled: true, videoEnabled: true
    });
    return { status: "connected", latencyMs: 18 };
  }
});`,
  },
];

export function HeroPreview() {
  const [idx, setIdx] = useState(0);
  const [typedChars, setTypedChars] = useState(0);

  const current = DEMO_SNIPPETS[idx];

  useEffect(() => {
    setTypedChars(0);
    const interval = setInterval(() => {
      setTypedChars((prev) => {
        if (prev >= current.code.length) {
          clearInterval(interval);
          setTimeout(() => setIdx((i) => (i + 1) % DEMO_SNIPPETS.length), 2400);
          return prev;
        }
        return prev + 4;
      });
    }, 24);
    return () => clearInterval(interval);
  }, [idx, current.code.length]);

  const progress = Math.min(100, Math.round((typedChars / current.code.length) * 100));

  return (
    <div className="relative w-full max-w-xl mx-auto">
      <div className="absolute -inset-1 rounded-3xl bg-linear-to-r from-cyan-400 via-fuchsia-500 to-amber-400 opacity-60 blur-xl animate-pulse" />

      <div className="relative rounded-3xl border border-white/20 bg-slate-900/90 backdrop-blur-2xl shadow-2xl overflow-hidden text-left">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-950/80">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-500" />
            <span className="w-3 h-3 rounded-full bg-amber-400" />
            <span className="w-3 h-3 rounded-full bg-emerald-400" />
            <span className="ml-2 text-xs font-mono text-slate-400">live-agent-preview.tsx</span>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold text-slate-950 bg-gradient-to-r ${current.badgeColor} shadow-md`}
          >
            ⚡ {current.agent}
          </span>
        </div>

        <div className="px-4 py-3 bg-linear-to-r from-cyan-500/15 via-violet-500/15 to-fuchsia-500/15 border-b border-white/10 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-cyan-200 truncate">
            <span className="text-fuchsia-400 font-bold mr-2">PROMPT:</span>
            {current.prompt}
          </p>
          <span className="text-[11px] font-mono text-emerald-400 shrink-0">{progress}%</span>
        </div>

        <div className="p-4 min-h-[235px] bg-slate-950/60 font-mono text-xs leading-relaxed text-emerald-300 overflow-hidden">
          <pre className="whitespace-pre-wrap">
            <code>
              {current.code.slice(0, typedChars)}
              <span className="inline-block w-2 h-4 ml-0.5 bg-cyan-400 animate-ping align-middle" />
            </code>
          </pre>
        </div>

        <div className="px-4 py-3 border-t border-white/10 bg-linear-to-r from-slate-900 via-indigo-950/80 to-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <span className="text-xs font-semibold text-white">
              {progress === 100 ? "Build Ready • 60 FPS Shader Compiled" : "Streaming Production Code..."}
            </span>
          </div>
          <div className="flex gap-1.5">
            {DEMO_SNIPPETS.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIdx(i)}
                className={`h-2 rounded-full transition-all ${
                  i === idx ? "w-6 bg-cyan-400" : "w-2 bg-slate-600 hover:bg-slate-400"
                }`}
                aria-label={`Preview ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
