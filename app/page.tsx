"use client";

import { useState, useEffect, useCallback } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";

type Product = { id: string; name: string };
type Message = { _id?: string; role: "user" | "assistant"; content: string };

function MessageContent({ content }: { content: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyCode = async (idx: number, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="space-y-2">
      {content.split(/(```[\s\(\S\)]*?```)/g).map((part, i) => {
        if (!part.startsWith("```") || !part.endsWith("```")) {
          return part.trim() ? <p key={i} className="whitespace-pre-wrap">{part}</p> : null;
        }
        const inner = part.slice(3, -3);
        const nl = inner.indexOf("\n");
        const lang = nl !== -1 ? inner.slice(0, nl).trim() : "code";
        const code = nl !== -1 ? inner.slice(nl + 1).trim() : inner.trim();

        return (
          <div key={i} className="my-2 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-400">
              <span>{lang}</span>
              <button
                type="button"
                onClick={() => copyCode(i, code)}
                className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-200 hover:bg-zinc-700"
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

export default function HomePage() {
  const { isSignedIn, isLoaded } = useUser();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [isPro, setIsPro] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const isWaitingForReply =
    isPro && messages.length > 0 && messages[messages.length - 1].role === "user";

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

  const goTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* ===== Landing Hero ===== */}
      <section id="landing" className="min-h-[75vh] flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-1 text-xs font-semibold text-blue-400 mb-6">
            AI Coding Assistant
          </div>
          <h1 className="text-4xl md:text-7xl font-bold tracking-tight mb-6 leading-tight">
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-emerald-400 to-purple-400">
              Gemini AI Coding Studio
            </span>
          </h1>
          <p className="text-lg md:text-xl text-zinc-400 mb-10 max-w-lg mx-auto leading-relaxed">
            Build, debug, and ship code with your AI coding assistant. Sign in
            to unlock Pro, or jump straight into the chat.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              type="button"
              onClick={() => goTo("signin")}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 px-9 py-4 font-semibold text-white shadow-lg shadow-blue-600/25 transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => goTo("chat")}
              className="rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-9 py-4 font-semibold text-zinc-100 transition-colors"
            >
              Chat with AI Agent
            </button>
          </div>
        </div>
      </section>

      {/* ===== Sign In Section ===== */}
      <section id="signin" className="py-24 border-b border-zinc-800">
        <div className="max-w-2xl mx-auto px-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold mb-1">Sign in to get started</h2>
                <p className="text-zinc-400">Access your AI assistant and Pro features.</p>
              </div>
              {isSignedIn && (
                <button onClick={loadData} className="text-xs text-zinc-400 hover:text-white border border-zinc-700 rounded-lg px-2.5 py-1.5">
                  Refresh
                </button>
              )}
            </div>
            {!isSignedIn ? (
              <SignInButton mode="modal">
                <button className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white">
                  Sign In with Clerk
                </button>
              </SignInButton>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-emerald-400 font-semibold">✓ You are signed in</span>
                <UserButton />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ===== Chat Section ===== */}
      <section id="chat" className="py-24">
        <div className="max-w-3xl mx-auto px-6">
          {!isSignedIn ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-10 shadow-xl text-center">
              <h2 className="text-2xl font-bold mb-2">Chat with your AI agent</h2>
              <p className="text-zinc-400 mb-6">Sign in to start generating code with Gemini.</p>
              <button
                type="button"
                onClick={() => goTo("signin")}
                className="rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white"
              >
                Go to Sign In
              </button>
            </div>
          ) : !isPro ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-10 shadow-xl">
              <div className="mb-6">
                <h2 className="text-2xl font-bold mb-2">Upgrade to Pro</h2>
                <p className="text-zinc-400">Unlock Gemini AI code generation.</p>
              </div>
              {error && <p className="text-sm text-red-400 mb-4">{error}</p>}
              {products === null ? (
                <p className="text-sm text-amber-400">Loading plans...</p>
              ) : proProduct ? (
                <button
                  type="button"
                  disabled={checkingOut}
                  onClick={() => handleCheckout(proProduct.id)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-6 py-3 font-semibold text-white cursor-pointer w-full"
                >
                  {checkingOut ? "Opening Checkout..." : `Upgrade to ${proProduct.name}`}
                </button>
              ) : (
                <p className="text-sm text-amber-400">No Polar products found.</p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-2xl font-bold">AI Chat</h2>
                <UserButton />
              </div>

              <div className="h-[400px] overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-4">
                {messages.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center mt-40">
                    Ask me to write, debug, or explain any code!
                  </p>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={m._id ?? idx}
                      className={`rounded-xl p-3.5 text-sm ${m.role === "user" ? "bg-blue-600/20 border border-blue-500/30 text-blue-100 ml-8 whitespace-pre-wrap" : "bg-zinc-900 border border-zinc-800 text-zinc-200 mr-4"}`}
                    >
                      <div className="text-xs font-semibold mb-1 opacity-60">{m.role === "user" ? "You" : "Gemini AI"}</div>
                      {m.role === "assistant" ? <MessageContent content={m.content} /> : m.content}
                    </div>
                  ))
                )}
                {isWaitingForReply && (
                  <div className="rounded-xl p-3.5 text-xs text-amber-400 bg-zinc-900/60 border border-zinc-800 mr-4 animate-pulse">
                    Gemini AI is writing your code...
                  </div>
                )}
              </div>

              {error && <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg p-3">{error}</p>}

              <form onSubmit={handleSend} className="flex gap-2">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask Gemini to build or debug code..."
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={sending || Boolean(isWaitingForReply) || !prompt.trim()}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white"
                >
                  {sending || isWaitingForReply ? "Generating..." : "Send"}
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
