"use client";

import React, { useState, useEffect, useCallback } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";

type View = "landing" | "signin" | "chat" | "upgrade";
type Product = { id: string; name: string; price?: string };
type Message = { _id?: string; role: "user" | "assistant"; content: string };

const VIEWS: View[] = ["landing", "signin", "chat", "upgrade"];

function MessageContent({ content }: { content: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyCode = async (idx: number, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="space-y-2">
      {content.split(/(```[\s\S]*?```)/g).map((part, i) => {
        if (!part.startsWith("```") || !part.endsWith("```")) {
          return part.trim() ? (
            <p key={i} className="whitespace-pre-wrap text-zinc-200">
              {part}
            </p>
          ) : null;
        }
        const inner = part.slice(3, -3);
        const nl = inner.indexOf("\n");
        const lang = nl !== -1 ? inner.slice(0, nl).trim() : "code";
        const code = nl !== -1 ? inner.slice(nl + 1).trim() : inner.trim();

        return (
          <div key={i} className="my-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-500">
              <span className="font-mono">{lang}</span>
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className={`rounded bg-zinc-800 px-2 py-0.5 text-zinc-300 text-xs hover:bg-zinc-700 transition ${
                  copiedIdx === i ? "bg-emerald-600 text-white" : ""
                }`}
              >
                {copiedIdx === i ? "✓ Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto p-3 text-xs font-mono text-emerald-300">
              <code>{code}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
}

export default function StudioPage() {
  const { isSignedIn, isLoaded, user } = useUser();
  const [view, setView] = useState<View>("landing");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [isPro, setIsPro] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const v = (new URLSearchParams(window.location.search).get("view") as View) ?? "landing";
    if (VIEWS.includes(v)) setView(v);
  }, []);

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
      setProducts(data.products ?? []);
      setIsPro(Boolean(data.sub?.isPro));
      setMessages(data.messages ?? []);
      setError(null);
    } catch {
      setError("Network error while loading data.");
    }
  }, []);

  useEffect(() => {
    if (isLoaded) loadData();
  }, [isLoaded, isSignedIn, loadData]);

  const isWaitingForReply = Boolean(
    isPro && messages.length > 0 && messages[messages.length - 1].role === "user"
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
    setMessages((prev) => [...prev, { role: "user", content: text }]);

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

  const proProduct = products?.[0];

  const navLink = (v: View) => (
    <button
      key={v}
      onClick={() => navigate(v)}
      className={`px-3 py-2 rounded-lg text-sm transition-all duration-300 ${
        view === v
          ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
          : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
      }`}
    >
      {v}
    </button>
  );

  const authControls = (
    <div className="flex items-center gap-3">
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/30">
            Sign In
          </button>
        </SignInButton>
      ) : (
        <div className="flex items-center gap-2 text-sm text-zinc-300">
          <span>{user?.primaryEmailAddress?.emailAddress ?? "You"}</span>
          <UserButton />
        </div>
      )}
    </div>
  );

  return (
    <>
      <style>{`
        @keyframes float-3d {
          0% { transform: translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
          33% { transform: translate3d(15px, -20px, 40px) rotateX(10deg) rotateY(20deg) rotateZ(-10deg); }
          66% { transform: translate3d(-10px, 10px, -20px) rotateX(-10deg) rotateY(-20deg) rotateZ(10deg); }
          100% { transform: translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
        }
        @keyframes float-3d-slow {
          0% { transform: translate3d(0, 0, 0) rotate(0deg); }
          50% { transform: translate3d(-20px, 30px, 60px) rotate(180deg); }
          100% { transform: translate3d(0, 0, 0) rotate(360deg); }
        }
        @keyframes pulse-3d {
          0%, 100% { transform: translate3d(0, 0, 0); opacity: 0.6; }
          50% { transform: translate3d(0, -8px, 30px); opacity: 1; }
        }
        .orb-3d {
          position: absolute;
          border-radius: 50%;
          filter: blur(64px);
          opacity: 0.55;
          transform-style: preserve-3d;
          animation: float-3d 10s ease-in-out infinite;
        }
        .orb-3d-2 {
          animation-name: float-3d-slow;
          animation-duration: 14s;
          opacity: 0.45;
        }
        .orb-3d-3 {
          animation-duration: 8s;
          animation-delay: -5s;
          opacity: 0.4;
        }
        .card-3d {
          transform-style: preserve-3d;
          transition: transform 0.2s ease;
        }
        .card-3d:hover {
          transform: perspective(1000px) rotateX(-3deg) rotateY(3deg) scale(1.01);
        }
        .btn-3d {
          transform-style: preserve-3d;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .btn-3d:active {
          transform: translate3d(0, 2px, -8px);
        }
        .text-3d {
          text-shadow: 
            0 2px 0 #000,
            0 4px 0 rgba(0,0,0,0.3),
            0 8px 12px rgba(0,0,0,0.4);
        }
      `}</style>

      {/* 3D background orbs */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="orb-3d w-96 h-96 bg-blue-600/30 top-[-10%] left-[-10%]" />
        <div className="orb-3d orb-3d-2 w-[80px] h-[80px] bg-emerald-500/40 bottom-[20%] right-[10%]" />
        <div className="orb-3d orb-3d-3 w-[60px] h-[60px] bg-purple-600/40 top-[40%] left-[60%]" />
      </div>

      <main className="relative min-h-screen bg-zinc-950 text-zinc-100 selection:bg-blue-500 selection:text-white">
        <nav className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur sticky top-0 z-20 shadow-xl">
          <div className="max-w-6xl mx-auto px-6">
            <div className="flex items-center justify-between h-16">
              <button
                onClick={() => navigate("landing")}
                className="flex items-center gap-2 font-bold text-xl text-white text-3d tracking-tight"
              >
                <span className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shadow-lg shadow-blue-600/40">
                  G
                </span>
                Gemini<span className="text-blue-400">Studio</span>
              </button>
              <div className="hidden md:flex gap-2">{VIEWS.map(navLink)}</div>
              <div className="flex items-center gap-3">{isLoaded ? authControls : null}</div>
            </div>
          </div>
        </nav>

        {view === "landing" && (
          <section className="min-h-screen flex flex-col items-center justify-center px-6 text-center relative">
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-zinc-900 via-zinc-950 to-zinc-950" />
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs font-semibold text-blue-400 mb-8 backdrop-blur-sm animate-pulse-3d">
                AI Coding Assistant
              </div>
              <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 leading-tight text-white text-3d">
                <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-emerald-400 to-purple-400">
                  Build with Gemini
                </span>
              </h1>
              <p className="text-lg md:text-xl text-zinc-400 mb-10 max-w-lg mx-auto leading-relaxed">
                Sign in to unlock your AI coding assistant and Pro features, or jump
                straight into the chat.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <button
                  onClick={() => navigate("signin")}
                  className="btn-3d rounded-xl bg-blue-600 hover:bg-blue-500 px-10 py-4 font-semibold text-white shadow-lg shadow-blue-600/40 transition-all"
                >
                  Sign In
                </button>
                <button
                  onClick={() => navigate("chat")}
                  className="btn-3d rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-10 py-4 font-semibold text-zinc-100 transition-all"
                >
                  Chat with AI Agent
                </button>
              </div>
              {!isSignedIn && (
                <p className="mt-8 text-xs text-zinc-500 uppercase tracking-wider">
                  Sign in to save your conversations and go Pro
                </p>
              )}
            </div>
          </section>
        )}

        {view === "signin" && (
          <section className="min-h-screen flex items-center justify-center px-6">
            <div className="max-w-md w-full border border-zinc-800 p-8 rounded-2xl bg-zinc-900/80 backdrop-blur-md shadow-2xl card-3d">
              <div className="flex items-center gap-2 mb-6">
                <span className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-600/40">
                  G
                </span>
                <h2 className="text-2xl font-bold text-white">Sign in to Gemini Studio</h2>
              </div>
              <p className="text-zinc-400 mb-8">
                Access your AI assistant, saved conversations, and Pro features.
              </p>
              {!isSignedIn ? (
                <SignInButton mode="modal">
                  <button className="btn-3d w-full bg-blue-600 py-3 rounded-lg font-semibold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-500 transition-all">
                    Sign In with Clerk
                  </button>
                </SignInButton>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 card-3d">
                      <span className="text-emerald-400 font-semibold">✓ You are signed in</span>
                      <span className="text-xs text-zinc-400">
                        {user?.primaryEmailAddress?.emailAddress ?? user?.firstName ?? "You"}
                      </span>
                    </div>
                    <UserButton />
                    {isPro && (
                      <button
                        onClick={() => navigate("chat")}
                        className="btn-3d mt-4 w-full bg-emerald-600 py-3 rounded-lg font-semibold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 transition-all"
                      >
                        Go to AI Chat
                      </button>
                    )}
                    {!isPro && isPro !== null && (
                      <button
                        onClick={() => navigate("upgrade")}
                        className="btn-3d mt-4 w-full border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 py-3 rounded-lg font-semibold text-zinc-100 transition-all"
                      >
                        Upgrade to Pro
                      </button>
                    )}
                    <button
                      onClick={() => navigate("landing")}
                      className="mt-3 w-full border border-zinc-800 bg-transparent py-3 rounded-lg font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
                    >
                      Back to Home
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {view === "upgrade" && (
          <section className="min-h-screen flex items-center justify-center px-6">
            <div className="max-w-md w-full border border-zinc-800 p-8 rounded-2xl bg-zinc-900/80 backdrop-blur-md shadow-2xl text-center card-3d">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-6 text-emerald-400 font-bold text-xl shadow-lg shadow-emerald-500/30">
                ♦
              </div>
              <h2 className="text-2xl font-bold text-white mb-2">Upgrade to Pro</h2>
              <p className="text-zinc-400 mb-8">
                Unlock Gemini AI code generation and save your conversations.
              </p>
              {error && <p className="text-sm text-red-400 mb-6">{error}</p>}
              {products === null ? (
                <p className="text-sm text-amber-400 mb-6">Loading plans…</p>
              ) : proProduct ? (
                <button
                  disabled={checkingOut}
                  onClick={() => handleCheckout(proProduct.id)}
                  className="btn-3d w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-4 font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all"
                >
                  {checkingOut ? "Opening Checkout…" : `Get ${proProduct.name} — Pro`}
                </button>
              ) : (
                <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
              )}
              <button
                onClick={() => navigate("landing")}
                className="w-full rounded-xl border border-zinc-800 bg-transparent px-6 py-3 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
              >
                Back to Home
              </button>
            </div>
          </section>
        )}

        {view === "chat" && (
          <section className="min-h-screen flex flex-col relative">
            {!isSignedIn ? (
              <div className="flex flex-col items-center justify-center h-full px-6 text-center relative z-10">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-10 shadow-2xl backdrop-blur-md card-3d">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-white mb-2">Chat with your AI agent</h2>
                    <p className="text-zinc-400">Sign in to start generating code with Gemini.</p>
                  </div>
                  <button
                    onClick={() => navigate("signin")}
                    className="btn-3d rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white shadow-lg shadow-blue-600/30 transition-all"
                  >
                    Go to Sign In
                  </button>
                </div>
              </div>
            ) : !isPro ? (
              <div className="flex flex-col items-center justify-center h-full px-6 text-center relative z-10">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-10 shadow-2xl backdrop-blur-md card-3d">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-white mb-2">Upgrade to Pro</h2>
                    <p className="text-zinc-400 mb-6">Unlock Gemini AI code generation.</p>
                  </div>
                  {error && <p className="text-sm text-red-400 mb-6">{error}</p>}
                  {products === null ? (
                    <p className="text-sm text-amber-400 mb-6">Loading plans…</p>
                  ) : proProduct ? (
                    <button
                      disabled={checkingOut}
                      onClick={() => handleCheckout(proProduct.id)}
                      className="btn-3d w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-4 font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all mb-4"
                    >
                      {checkingOut ? "Opening Checkout…" : `Upgrade to ${proProduct.name}`}
                    </button>
                  ) : (
                    <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
                  )}
                  <button
                    onClick={() => navigate("landing")}
                    className="w-full rounded-xl border border-zinc-800 bg-transparent px-6 py-3 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col max-w-4xl mx-auto relative z-10">
                <div className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-10">
                  <div className="flex items-center justify-between px-6 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shadow-lg shadow-blue-600/40">
                        G
                      </span>
                      <h2 className="font-semibold text-white">AI Chat</h2>
                    </div>
                    <UserButton />
                  </div>
                </div>

                <div className="relative flex-1 overflow-hidden">
                  <div className="absolute inset-0 overflow-y-auto p-4 md:p-6 space-y-4">
                    {messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center">
                        <p className="text-zinc-500 text-sm mt-20">
                          Ask me to write, debug, or explain any code!
                        </p>
                      </div>
                    ) : (
                      messages.map((m, idx) => (
                        <div
                          key={m._id ?? idx}
                          className={`max-w-[85%] rounded-xl p-3.5 text-sm whitespace-pre-wrap transition-all duration-200 card-3d ${
                            m.role === "user"
                              ? "ml-auto bg-blue-600/20 border border-blue-500/30 text-blue-100 shadow-lg shadow-blue-600/20"
                              : "mr-auto bg-zinc-900 border border-zinc-800 text-zinc-200 shadow-lg shadow-zinc-900/40"
                          }`}
                        >
                          <div className="text-xs font-semibold mb-1 opacity-60">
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
                      <div className="max-w-sm ml-auto rounded-xl p-3.5 text-xs text-amber-400 bg-zinc-900/60 border border-zinc-800 animate-pulse shadow-lg">
                        Gemini AI is writing your code…
                      </div>
                    )}
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 pt-2 pb-4 px-4 md:px-6">
                    <form onSubmit={handleSend} className="flex gap-2 bg-zinc-950/80 backdrop-blur border-t border-zinc-800 p-2 shadow-2xl card-3d">
                      <input
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Ask Gemini to build or debug code…"
                        className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500 disabled:opacity-50 shadow-inner"
                        disabled={sending || Boolean(isWaitingForReply)}
                      />
                      <button
                        type="submit"
                        disabled={sending || Boolean(isWaitingForReply) || !prompt.trim()}
                        className="btn-3d rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-all"
                      >
                        {sending || isWaitingForReply ? "Generating…" : "Send"}
                      </button>
                    </form>
                    {error && <p className="mt-2 text-red-400 text-sm">{error}</p>}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {view !== "landing" && (
          <div className="fixed bottom-6 left-6 z-30">
            <button
              onClick={() => navigate("landing")}
              className="btn-3d flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 backdrop-blur px-4 py-2 text-xs text-zinc-400 hover:text-white hover:border-zinc-700 shadow-lg transition-all"
            >
              ← Back to Home
            </button>
          </div>
        )}
      </main>
    </>
  );
}
