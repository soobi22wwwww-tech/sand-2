"use client";

import "./queries.css";
import React, { useState, useEffect, useCallback } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";

type View = "landing" | "signin" | "chat" | "upgrade";
type Product = { id: string; name: string; price?: string };
type Message = {
  _id?: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: number;
};

const VIEWS: View[] = ["landing", "signin", "chat", "upgrade"];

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
            <p key={i} className="whitespace-pre-wrap text-zinc-200 leading-relaxed">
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
            className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 backdrop-blur-sm shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2 text-xs text-zinc-500 bg-zinc-900/50">
              <span className="font-mono tracking-tight">{lang}</span>
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className={`rounded bg-zinc-800 px-2.5 py-1 text-zinc-300 text-xs hover:bg-zinc-700 transition-colors ${
                  copiedIdx === i ? "!bg-emerald-600 !text-white" : ""
                }`}
              >
                {copiedIdx === i ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto p-3 text-xs font-mono text-emerald-300">
              <code>{code}</code>
            </pre>
            <div className="flex items-center justify-end border-t border-zinc-800 px-3 py-2 text-xs bg-zinc-900/50">
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className={`rounded bg-zinc-800 px-2.5 py-1 text-zinc-300 text-xs hover:bg-zinc-700 transition-colors ${
                  copiedIdx === i ? "!bg-emerald-600 !text-white" : ""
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
  const [isPro, setIsPro] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Array<Message>>(new Array());
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setIsPro(Boolean(data.sub?.isPro));
      setMessages(data.messages ?? new Array());
      setError(null);
    } catch {
      setError("Network error while loading data.");
    }
  }, new Array());

  useEffect(() => {
    if (isLoaded) loadData();
  }, [isLoaded, isSignedIn, loadData]);

  const lastMessage = messages[messages.length - 1];
  const isStale = lastMessage?.createdAt
    ? Date.now() - lastMessage.createdAt > 180_000
    : false;

  const isWaitingForReply = Boolean(
    isPro && lastMessage?.role === "user" && !isStale
  );

  useEffect(() => {
    if (!isWaitingForReply) return;
    const timer = setInterval(loadData, 2000);
    return () => clearInterval(timer);
  }, [isWaitingForReply, loadData]);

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
        body: JSON.stringify({ prompt: text }),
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
  const navLink = (v: View) => (
    <button
      key={v}
      onClick={() => navigate(v)}
      className={`px-3 py-2 rounded-lg text-sm font-medium transition-all duration-300 ${
        view === v
          ? "bg-blue-600 text-white shadow-lg shadow-blue-600/40"
          : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
      }`}
    >
      {v.charAt(0).toUpperCase() + v.slice(1)}
    </button>
  );

  const authControls = (
    <div className="flex items-center gap-3">
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/40">
            Sign In
          </button>
        </SignInButton>
      ) : (
        <div className="flex items-center gap-2 text-sm text-zinc-300">
          <span className="truncate max-w-30">
            {user?.primaryEmailAddress?.emailAddress ?? "You"}
          </span>
          <UserButton />
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-blue-500 selection:text-white">
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(59,130,246,0.15)_0%,rgba(6,18,54,0)_100%)]" />
        <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-blue-600/20 rounded-full blur-[100px] animate-pulse" />
        <div
          className="absolute bottom-[-10%] right-[-10%] w-80 h-80 bg-emerald-500/20 rounded-full blur-[100px] animate-pulse"
          style={{ animationDelay: "2s" }}
        />
        <div
          className="absolute top-[20%] left-[60%] w-64 h-64 bg-purple-600/20 rounded-full blur-[80px] animate-pulse"
          style={{ animationDelay: "4s" }}
        />
      </div>

      <nav className="border-b border-zinc-800/50 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate("landing")}
              className="flex items-center gap-3 font-bold text-xl tracking-tight text-white"
            >
              <div className="w-8 h-8 rounded-lg bg-linear-to-br from-blue-500 to-emerald-500 flex items-center justify-center text-white text-sm font-bold shadow-lg shadow-blue-500/40">
                G
              </div>
              Gemini<span className="text-blue-400">Studio</span>
            </button>
            <div className="hidden md:flex gap-3">{VIEWS.map(navLink)}</div>
            <div className="flex items-center gap-3">{isLoaded ? authControls : null}</div>
          </div>
        </div>
      </nav>

      {/* Landing */}
      {view === "landing" && (
        <section className="min-h-screen flex flex-col items-center justify-center px-6 text-center relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800/50 bg-zinc-900/60 px-4 py-1.5 text-xs font-semibold text-blue-400 mb-10 backdrop-blur-sm animate-pulse">
            <span className="relative flex h-2 w-2 rounded-full bg-blue-500 animate-ping" />
            AI Coding Assistant
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 leading-[1.1] text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-emerald-400 to-purple-500 drop-shadow-lg">
            Build with{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-blue-600">
              Gemini
            </span>
          </h1>
          <p className="text-lg md:text-xl text-zinc-400 mb-12 max-w-xl mx-auto leading-relaxed">
            Your AI coding assistant. Write, debug, and explain code with Gemini. Sign in to unlock
            Pro features and save your conversations.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => navigate("signin")}
              className="rounded-xl bg-blue-600 px-10 py-4 font-semibold text-white shadow-xl shadow-blue-600/40 hover:bg-blue-500 hover:shadow-blue-600/60 transition-all transform hover:-translate-y-1"
            >
              Sign In
            </button>
            <button
              onClick={() => navigate("chat")}
              className="rounded-xl border border-zinc-700 bg-zinc-900/80 px-10 py-4 font-semibold text-zinc-100 hover:bg-zinc-800 hover:border-zinc-600 transition-all transform hover:-translate-y-1"
            >
              Chat with AI
            </button>
          </div>
          {!isSignedIn && (
            <p className="mt-10 text-xs text-zinc-500 uppercase tracking-widest">
              Sign in to save your conversations and go Pro
            </p>
          )}
        </section>
      )}

      {/* Sign in */}
      {view === "signin" && (
        <section className="min-h-screen flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-zinc-800 p-8 rounded-2xl bg-zinc-900/80 backdrop-blur-2xl shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-500/40">
                G
              </div>
              <h2 className="text-2xl font-bold text-white">Sign in to Gemini Studio</h2>
            </div>
            <p className="text-zinc-400 mb-8">
              Access your AI assistant, saved conversations, and Pro features.
            </p>
            {!isSignedIn ? (
              <SignInButton mode="modal">
                <button className="w-full rounded-xl bg-blue-600 py-4 font-semibold text-white shadow-xl shadow-blue-600/40 hover:bg-blue-500 transition-all transform hover:-translate-y-0.5">
                  Sign in with Clerk
                </button>
              </SignInButton>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shadow-lg shadow-emerald-500/10">
                  <span className="text-emerald-400 font-semibold">You are signed in:</span>
                  <span className="truncate font-mono text-sm">
                    {user?.primaryEmailAddress?.emailAddress ?? user?.firstName ?? "You"}
                  </span>
                </div>
                <UserButton />
                {isPro && (
                  <button
                    onClick={() => navigate("chat")}
                    className="w-full rounded-xl bg-emerald-600 py-4 font-semibold text-white shadow-xl shadow-emerald-600/40 hover:bg-emerald-500 transition-all transform hover:-translate-y-0.5"
                  >
                    Go to AI Chat
                  </button>
                )}
                {!isPro && isPro !== null && (
                  <button
                    onClick={() => navigate("upgrade")}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-800 py-4 font-semibold text-zinc-100 hover:bg-zinc-700 transition-all transform hover:-translate-y-0.5"
                  >
                    Upgrade to Pro
                  </button>
                )}
                <button
                  onClick={() => navigate("landing")}
                  className="mt-4 w-full rounded-xl border border-zinc-800 bg-transparent py-4 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
                >
                  Back to Home
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Upgrade */}
      {view === "upgrade" && (
        <section className="min-h-screen flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-zinc-800 p-8 rounded-2xl bg-zinc-900/80 backdrop-blur-2xl shadow-2xl text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-8 text-emerald-400 font-bold text-2xl shadow-lg shadow-emerald-500/30">
              ★
            </div>
            <h2 className="text-2xl font-bold text-white mb-4">Upgrade to Pro</h2>
            <p className="text-zinc-400 mb-6">
              Unlock Gemini AI code generation and save your conversations.
            </p>
            {error && <p className="text-sm text-red-400 mb-6">{error}</p>}
            {products === null ? (
              <p className="text-zinc-400 mb-6">Loading plans...</p>
            ) : proProduct ? (
              <button
                disabled={checkingOut}
                onClick={() => handleCheckout(proProduct.id)}
                className="w-full rounded-xl bg-emerald-600 py-5 font-semibold text-white shadow-xl shadow-emerald-600/30 hover:bg-emerald-500 disabled:opacity-70 disabled:cursor-not-allowed transition-all"
              >
                {checkingOut ? "Opening Checkout..." : `Get ${proProduct.name} - Pro`}
              </button>
            ) : (
              <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
            )}
            <button
              onClick={() => navigate("landing")}
              className="mt-6 w-full rounded-xl border border-zinc-800 bg-transparent py-4 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
            >
              Back to Home
            </button>
          </div>
        </section>
      )}
      {/* Chat */}
      {view === "chat" && (
        <section className="min-h-screen flex flex-col relative z-10">
          {!isSignedIn ? (
            <div className="flex flex-col items-center justify-center h-full px-6 text-center">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-10 shadow-2xl backdrop-blur-md">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-white mb-2">Chat with your AI agent</h2>
                  <p className="text-zinc-400">
                    Sign in to start generating code with Gemini.
                  </p>
                </div>
                <button
                  onClick={() => navigate("signin")}
                  className="rounded-xl bg-blue-600 px-8 py-3 font-semibold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-500 transition-all"
                >
                  Go to Sign In
                </button>
              </div>
            </div>
          ) : !isPro ? (
            <div className="flex flex-col items-center justify-center h-full px-6 text-center">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-10 shadow-2xl backdrop-blur-md">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-white mb-2">Upgrade to Pro</h2>
                  <p className="text-zinc-400 mb-6">Unlock Gemini AI code generation.</p>
                </div>
                {error && <p className="text-sm text-red-400 mb-6">{error}</p>}
                {products === null ? (
                  <p className="text-zinc-400 mb-6">Loading plans...</p>
                ) : proProduct ? (
                  <button
                    disabled={checkingOut}
                    onClick={() => handleCheckout(proProduct.id)}
                    className="w-full rounded-xl bg-emerald-600 py-4 font-semibold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 disabled:opacity-70 transition-all"
                  >
                    {checkingOut ? "Opening Checkout..." : `Upgrade to ${proProduct.name}`}
                  </button>
                ) : (
                  <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
                )}
                <button
                  onClick={() => navigate("landing")}
                  className="mt-4 w-full rounded-xl border border-zinc-800 bg-transparent py-4 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
                >
                  Back to Home
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col max-w-4xl w-full mx-auto">
              <header className="border-b border-zinc-800/50 bg-zinc-950/80 backdrop-blur sticky top-0 z-10">
                <div className="flex items-center justify-between px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shadow-lg shadow-blue-600/40">
                      G
                    </div>
                    <h2 className="font-semibold text-white">AI Chat</h2>
                  </div>
                </div>
              </header>

              <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full pt-20 text-center">
                    <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4 text-emerald-400 text-xl shadow-lg shadow-emerald-500/10">
                      ✦
                    </div>
                    <p className="text-zinc-400 text-sm">
                      Ask me to write, debug, or explain any code!
                    </p>
                  </div>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={m._id ?? idx}
                      className={`max-w-[85%] rounded-xl p-4 text-sm whitespace-pre-wrap transition-all duration-200 ${
                        m.role === "user"
                          ? "ml-auto bg-blue-600/20 border border-blue-500/30 text-blue-100 shadow-lg shadow-blue-600/20"
                          : "mr-auto bg-zinc-900 border border-zinc-800 text-zinc-200 shadow-lg shadow-zinc-900/40"
                      }`}
                    >
                      <div className="text-xs font-semibold mb-2 opacity-60 uppercase tracking-tighter">
                        {m.role === "user" ? "You" : "Gemini AI"}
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
                  <div className="max-w-sm ml-auto rounded-xl p-4 text-xs text-amber-400 bg-zinc-900/80 border border-zinc-800 animate-pulse shadow-lg">
                    <span className="flex items-center gap-2">
                      Gemini AI is writing your code...
                      <span className="animate-pulse">•</span>
                    </span>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="border-t border-zinc-800 bg-zinc-950/90 backdrop-blur p-4 shadow-2xl"
              >
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask Gemini to build or debug code..."
                    className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50 transition-all"
                    disabled={sending || Boolean(isWaitingForReply)}
                  />
                  <button
                    type="submit"
                    disabled={sending || Boolean(isWaitingForReply) || !prompt.trim()}
                    className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform active:scale-95"
                  >
                    {sending || isWaitingForReply ? "Generating..." : "Send"}
                  </button>
                </div>
                {error && <p className="mt-3 text-red-400 text-sm">{error}</p>}
              </form>
            </div>
          )}

          <div className="fixed bottom-6 left-6 z-40">
            <button
              onClick={() => navigate("landing")}
              className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 backdrop-blur px-4 py-2.5 text-xs text-zinc-400 hover:text-white hover:border-zinc-700 shadow-lg transition-all"
            >
              ← Back to Home
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
