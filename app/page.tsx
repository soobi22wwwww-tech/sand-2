"use client";

import "./queries.css";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { HeroPreview } from "./components/HeroPreview";

type View = "landing" | "signin" | "chat" | "upgrade";
type Product = { id: string; name: string; price?: string };
type Message = {
  _id?: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: number;
};

const VIEWS: View[] = ["landing", "signin", "chat", "upgrade"];

const AGENTS = [
  { id: "openrouter-auto", label: "🚀 OpenRouter • Smart Free Coder", proOnly: false },
  { id: "gemini-pro", label: "✨ Google • Gemini 3.8 Pro", proOnly: true },
  { id: "mistral-codestral", label: "⚡ Mistral • Codestral", proOnly: true },
];

function MessageContent({ content }: { content: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyCode = async (idx: number, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const segments = content.split("```");

  return (
    <div className="space-y-3">
      {segments.map((part, i) => {
        if (i % 2 === 0) {
          return part.trim() ? (
            <p key={i} className="whitespace-pre-wrap text-slate-100 leading-relaxed">
              {part}
            </p>
          ) : null;
        }

        const nl = part.indexOf("\n");
        const lang = nl !== -1 ? part.slice(0, nl).trim() || "code" : "code";
        const code = nl !== -1 ? part.slice(nl + 1).trim() : part.trim();

        return (
          <div
            key={i}
            className="overflow-hidden rounded-2xl border border-cyan-400/30 bg-slate-950/90 backdrop-blur-sm shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-xs text-cyan-300 bg-slate-900/80">
              <span className="font-mono font-semibold tracking-tight">{lang}</span>
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  copiedIdx === i
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                }`}
              >
                {copiedIdx === i ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto p-4 text-xs font-mono text-emerald-300">
              <code>{code}</code>
            </pre>
            <div className="flex items-center justify-end border-t border-white/10 px-3.5 py-2 text-xs bg-slate-900/80">
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  copiedIdx === i
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                }`}
              >
                {copiedIdx === i ? "Copied ✓" : "Copy Code"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function StudioPage() {
  const { isSignedIn, isLoaded, user } = useUser();
  const [view, setView] = useState<View>("landing");
  const [products, setProducts] = useState<Array<Product> | null>(null);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [messages, setMessages] = useState<Array<Message>>(new Array());
  const [agent, setAgent] = useState<string>("openrouter-auto");
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
  }, new Array());

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view") as View;
    if (VIEWS.includes(v)) setView(v);
  }, new Array());

  const navigate = (next: View) => {
    setView(next);
    window.history.pushState({}, "", `/?view=${next}`);
    setError(null);
  };

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/convex-proxy");
      const data = await res.json();
      if (data.error) return setError(data.error);
      setProducts(data.products ?? new Array());

      const sub = data.sub;
      const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
      const periodEnd = sub?.expiresAt
        ? Number(sub.expiresAt)
        : sub?.currentPeriodEnd
        ? new Date(sub.currentPeriodEnd).getTime()
        : sub?.currentPeriodStart
        ? new Date(sub.currentPeriodStart).getTime() + THIRTY_DAYS_MS
        : sub?._creationTime
        ? sub._creationTime + THIRTY_DAYS_MS
        : 0;

      const activePro = Boolean(sub?.isPro && periodEnd > Date.now());
      setIsPro(activePro);
      setExpiresAt(periodEnd > 0 ? periodEnd : null);

      // Automatically switch back to free agent if 30-day Pro plan expired
      if (!activePro) {
        setAgent((curr) => (curr === "openrouter-auto" ? curr : "openrouter-auto"));
      } else {
        setAgent((curr) => (curr === "openrouter-auto" ? "gemini-pro" : curr));
      }

      setMessages(data.messages ?? new Array());
      setError(null);
    } catch {
      setError("Network error while loading data.");
    }
  }, new Array());

  useEffect(() => {
    if (isLoaded) loadData();
  }, [isLoaded, isSignedIn, loadData]);

  // Auto-turn off PRO badge the instant 30 days expires even while tab is open
  useEffect(() => {
    if (!isPro || !expiresAt) return;
    const msLeft = expiresAt - Date.now();
    if (msLeft <= 0) {
      setIsPro(false);
      setAgent("openrouter-auto");
      return;
    }
    const timer = setTimeout(() => {
      setIsPro(false);
      setAgent("openrouter-auto");
    }, Math.min(msLeft, 2_147_483_647));
    return () => clearTimeout(timer);
  }, [isPro, expiresAt]);

  const lastMessage = messages[messages.length - 1];
  const isStale = lastMessage?.createdAt
    ? Date.now() - lastMessage.createdAt > 600_000
    : false;

  const isWaitingForReply = Boolean(
    lastMessage?.role === "user" && !isStale
  );

  useEffect(() => {
    if (view === "chat") {
      const timer = setTimeout(() => scrollToBottom(true), 80);
      return () => clearTimeout(timer);
    }
  }, [view, messages.length, isWaitingForReply, scrollToBottom]);

  useEffect(() => {
    if (!isWaitingForReply) return;
    const timer = setInterval(loadData, 2000);
    return () => clearInterval(timer);
  }, [isWaitingForReply, loadData]);

  const handleAgentChange = (nextAgent: string) => {
    const selected = AGENTS.find((a) => a.id === nextAgent);
    if (selected?.proOnly && !isPro) {
      setError("Gemini 3.8 Pro and Mistral Codestral require an active 30-day Pro plan.");
      navigate("upgrade");
      return;
    }
    setError(null);
    setAgent(nextAgent);
  };

  const handleCheckout = async (productId: string) => {
    setCheckingOut(true);
    setError(null);
    try {
      const res = await fetch("/api/convex-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "checkout", productId }),
      });
      const data = await res.json();
      if (!res.ok || data.error || !data.url) {
        setError(data.error || "Could not start checkout.");
      } else {
        window.location.href = data.url;
      }
    } catch {
      setError("Failed to connect to checkout.");
    } finally {
      setCheckingOut(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending || isWaitingForReply) return;

    const selected = AGENTS.find((a) => a.id === agent);
    if (selected?.proOnly && !isPro) {
      setError("Your 30-day Pro plan has ended. Upgrade to unlock Gemini 3.8 Pro & Mistral Codestral.");
      return;
    }

    const text = prompt.trim();
    setPrompt("");
    setSending(true);
    setError(null);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: text, createdAt: Date.now() },
    ]);

    try {
      const res = await fetch("/api/convex-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text, agent }),
      });
      const data = await res.json();
      if (!res.ok || data.error) setError(data.error || "Something went wrong.");
      else await loadData();
    } catch {
      setError("Failed to reach AI server.");
    } finally {
      setSending(false);
    }
  };

  const proProduct = products?.at(0);
  const daysLeft =
    isPro && expiresAt
      ? Math.max(1, Math.ceil((expiresAt - Date.now()) / (1000 * 60 * 60 * 24)))
      : 0;

  const navLink = (v: View) => (
    <button
      key={v}
      onClick={() => navigate(v)}
      className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200 ${
        view === v
          ? "bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 shadow-lg shadow-cyan-500/30"
          : "text-slate-300 hover:text-white hover:bg-white/10"
      }`}
    >
      {v.charAt(0).toUpperCase() + v.slice(1)}
    </button>
  );

  const authControls = (
    <div className="flex items-center gap-3">
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-5 py-2 text-sm font-bold text-slate-950 hover:opacity-90 transition-all shadow-lg shadow-fuchsia-500/30">
            Sign In
          </button>
        </SignInButton>
      ) : (
        <div className="flex items-center gap-2.5 text-sm text-slate-200">
          {isPro && (
            <span className="rounded-full bg-emerald-400/20 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              PRO • {daysLeft}d left
            </span>
          )}
          <span className="truncate max-w-32 font-medium">
            {user?.primaryEmailAddress?.emailAddress ?? "You"}
          </span>
          <UserButton />
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070B19] text-white selection:bg-cyan-400 selection:text-slate-950">
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.22)_0%,transparent_50%),radial-gradient(circle_at_80%_30%,rgba(217,70,239,0.22)_0%,transparent_50%),radial-gradient(circle_at_50%_85%,rgba(16,185,129,0.18)_0%,transparent_55%)]" />
      </div>

      <nav className="border-b border-white/10 bg-[#070B19]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate("landing")}
              className="flex items-center gap-3 font-extrabold text-xl tracking-tight text-white"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-fuchsia-500 to-amber-400 flex items-center justify-center text-slate-950 text-base font-black shadow-lg shadow-cyan-400/30">
                N
              </div>
              Nexa<span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-fuchsia-400">Studio</span>
            </button>
            <div className="hidden md:flex gap-2">{VIEWS.map(navLink)}</div>
            <div className="flex items-center gap-3">{isLoaded ? authControls : null}</div>
          </div>
        </div>
      </nav>

      {/* Landing */}
      {view === "landing" && (
        <section className="min-h-[calc(100vh-4rem)] max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="text-left space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-4 py-1.5 text-xs font-bold text-cyan-300 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              Powered by Google Gemini • OpenRouter • Mistral
            </div>

            <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Generate{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-fuchsia-400 to-amber-300">
                Next-Gen Code
              </span>{" "}
              at Lightspeed.
            </h1>

            <p className="text-lg text-slate-300 max-w-xl leading-relaxed">
              Start free with OpenRouter Smart Coder, or unlock Gemini 3.8 Pro and Mistral
              Codestral with a 30-day Pro pass for photorealistic 3D simulations and full-stack apps.
            </p>

            <div className="flex flex-wrap gap-4 pt-2">
              <button
                onClick={() => navigate("chat")}
                className="rounded-2xl bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400 px-8 py-4 font-extrabold text-slate-950 shadow-xl shadow-fuchsia-500/30 hover:opacity-95 transition-all"
              >
                Launch AI Studio →
              </button>
              {!isSignedIn && (
                <button
                  onClick={() => navigate("signin")}
                  className="rounded-2xl border border-white/20 bg-white/5 px-8 py-4 font-bold text-white hover:bg-white/10 transition-all"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          <div>
            <HeroPreview />
          </div>
        </section>
      )}

      {/* Sign in */}
      {view === "signin" && (
        <section className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-white/15 p-8 rounded-3xl bg-slate-900/85 backdrop-blur-2xl shadow-2xl">
            <h2 className="text-2xl font-extrabold text-white mb-3">Sign in to NexaStudio</h2>
            <p className="text-slate-300 mb-8">
              Access free and Pro AI coding agents with saved chat history.
            </p>
            {!isSignedIn ? (
              <SignInButton mode="modal">
                <button className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 py-4 font-extrabold text-slate-950 shadow-xl hover:opacity-95 transition-all">
                  Sign in with Clerk
                </button>
              </SignInButton>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-400/15 border border-emerald-400/30 text-emerald-300">
                  <span className="font-bold">Signed in:</span>
                  <span className="truncate font-mono text-sm">
                    {user?.primaryEmailAddress?.emailAddress ?? "You"}
                  </span>
                </div>
                <UserButton />
                <button
                  onClick={() => navigate("chat")}
                  className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-4 font-extrabold text-slate-950 shadow-xl transition-all"
                >
                  Go to AI Chat
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Upgrade */}
      {view === "upgrade" && (
        <section className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-white/15 p-8 rounded-3xl bg-slate-900/85 backdrop-blur-2xl shadow-2xl text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center mx-auto mb-6 text-slate-950 font-black text-2xl shadow-lg">
              {isPro ? "✓" : "⚡"}
            </div>
            <h2 className="text-2xl font-extrabold text-white mb-3">
              {isPro ? `Pro Plan Active (${daysLeft} days left)` : "Unlock Pro Agents (30 Days)"}
            </h2>
            <p className="text-slate-300 mb-6">
              {isPro
                ? "Gemini 3.8 Pro and Mistral Codestral are unlocked for your current 30-day period."
                : "Get 30 days of access to Google Gemini 3.8 Pro and Mistral Codestral. Automatically reverts to the free tier when the month ends."}
            </p>
            {error && <p className="text-sm text-rose-400 mb-6">{error}</p>}
            {isPro ? (
              <button
                onClick={() => navigate("chat")}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-4 font-extrabold text-slate-950 shadow-xl hover:opacity-95 transition-all"
              >
                Open AI Studio →
              </button>
            ) : products === null ? (
              <p className="text-slate-300 mb-6">Loading plans...</p>
            ) : proProduct ? (
              <button
                disabled={checkingOut}
                onClick={() => handleCheckout(proProduct.id)}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-4 font-extrabold text-slate-950 shadow-xl hover:opacity-95 disabled:opacity-60 transition-all"
              >
                {checkingOut ? "Opening Checkout..." : `Get ${proProduct.name} (30 Days)`}
              </button>
            ) : (
              <p className="text-sm text-amber-300 mb-6">No Polar products found.</p>
            )}
          </div>
        </section>
      )}

      {/* Chat */}
      {view === "chat" && (
        <section className="min-h-[calc(100vh-4rem)] flex flex-col relative">
          {!isSignedIn ? (
            <div className="flex flex-col items-center justify-center my-auto px-6 py-20 text-center">
              <div className="rounded-3xl border border-white/15 bg-slate-900/85 p-10 shadow-2xl max-w-md w-full">
                <h2 className="text-2xl font-extrabold text-white mb-2">Sign in to Chat</h2>
                <p className="text-slate-300 mb-6">
                  Use OpenRouter Free Coder or unlock Gemini 3.8 Pro & Mistral Codestral.
                </p>
                <button
                  onClick={() => navigate("signin")}
                  className="rounded-2xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-8 py-3 font-extrabold text-slate-950"
                >
                  Go to Sign In
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto">
              <header className="border-b border-white/10 bg-[#070B19]/85 backdrop-blur-xl sticky top-16 z-20 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <h2 className="font-bold text-white">Multi-Agent Workspace</h2>
                  {!isPro && (
                    <button
                      type="button"
                      onClick={() => navigate("upgrade")}
                      className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400/30"
                    >
                      Unlock Pro Agents ⚡
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={agent}
                    onChange={(e) => handleAgentChange(e.target.value)}
                    disabled={sending || Boolean(isWaitingForReply)}
                    className="rounded-xl border border-cyan-400/40 bg-slate-900 px-3.5 py-2 text-xs font-bold text-cyan-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  >
                    {AGENTS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.proOnly && !isPro ? `${a.label} (🔒 PRO)` : a.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => loadData()}
                    className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    title="Sync latest messages"
                  >
                    ↻ Sync
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToBottom(true)}
                    className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    title="Jump to latest message"
                  >
                    ↓ Latest
                  </button>
                </div>
              </header>

              <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center pt-20 text-center">
                    <p className="text-slate-300 text-sm">
                      {isPro
                        ? "All Pro agents unlocked! Pick Gemini 3.8 Pro, Mistral Codestral, or OpenRouter above."
                        : "You are on the Free tier (OpenRouter Smart Coder). Upgrade to Pro to unlock Gemini 3.8 Pro & Mistral Codestral!"}
                    </p>
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={m._id ?? idx}
                      className={`max-w-[88%] rounded-2xl p-5 text-sm whitespace-pre-wrap shadow-xl ${
                        m.role === "user"
                          ? "ml-auto bg-gradient-to-r from-cyan-500/25 to-fuchsia-500/25 border border-cyan-400/40 text-white"
                          : "mr-auto bg-slate-900/90 border border-white/15 text-slate-100"
                      }`}
                    >
                      <div className="text-xs font-extrabold mb-2 tracking-wider uppercase text-cyan-300">
                        {m.role === "user" ? "You" : "AI Architect"}
                      </div>
                      {m.role === "assistant" ? (
                        <MessageContent content={m.content} />
                      ) : (
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      )}
                    </div>
                  ))
                )}

                {isWaitingForReply && (
                  <div className="max-w-sm ml-auto rounded-2xl p-4 text-xs font-bold text-amber-300 bg-slate-900/90 border border-amber-400/40 animate-pulse shadow-lg">
                    ⚡ Agent is writing your code...
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="border-t border-white/10 bg-[#070B19]/90 backdrop-blur-xl p-4 sticky bottom-0 z-20"
              >
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={
                      isPro
                        ? "Ask Gemini 3.8 Pro, Mistral Codestral, or OpenRouter to build code..."
                        : "Ask OpenRouter Free Coder (or Upgrade to unlock Gemini 3.8 Pro & Mistral)..."
                    }
                    className="flex-1 rounded-2xl border border-white/20 bg-slate-900/90 px-4 py-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50"
                    disabled={sending || Boolean(isWaitingForReply)}
                  />
                  <button
                    type="submit"
                    disabled={sending || Boolean(isWaitingForReply) || !prompt.trim()}
                    className="rounded-2xl bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400 px-7 py-3.5 font-extrabold text-slate-950 shadow-lg shadow-cyan-400/25 hover:opacity-95 disabled:opacity-50 transition-all"
                  >
                    {sending || isWaitingForReply ? "Generating..." : "Send"}
                  </button>
                </div>
                {error && <p className="mt-3 text-rose-400 text-sm">{error}</p>}
              </form>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
