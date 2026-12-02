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
          <div key={i} className="my-2 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-500">
              <span>{lang}</span>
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
      className={`px-3 py-2 rounded text-sm transition ${
        view === v ? "bg-blue-600 text-white" : "text-zinc-400 hover:text-white hover:bg-zinc-800"
      }`}
    >
      {v}
    </button>
  );

  const authControls = (
    <div className="flex items-center gap-3">
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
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
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <nav className="border-b border-zinc-800 bg-zinc-950 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate("landing")}
              className="font-bold text-xl text-white tracking-tight"
            >
              Gemini Studio
            </button>
            <div className="hidden md:flex gap-2">{VIEWS.map(navLink)}</div>
            <div className="flex items-center gap-3">{isLoaded ? authControls : null}</div>
          </div>
        </div>
      </nav>

      {view === "landing" && (
        <section className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
          <h1 className="text-4xl font-bold mb-4 text-white">Build with Gemini</h1>
          <p className="text-zinc-400 mb-8 max-w-lg mx-auto">
            AI coding assistant. Sign in to start.
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => navigate("signin")}
              className="bg-blue-600 px-6 py-3 rounded font-semibold text-white hover:bg-blue-500 transition"
            >
              Sign In
            </button>
            <button
              onClick={() => navigate("chat")}
              className="border border-zinc-700 px-6 py-3 rounded font-semibold text-zinc-100 hover:bg-zinc-800 transition"
            >
              Chat
            </button>
          </div>
        </section>
      )}

      {view === "signin" && (
        <section className="min-h-screen flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-zinc-800 p-8 rounded bg-zinc-900">
            <h2 className="text-2xl font-bold mb-4 text-white">Sign in</h2>
            {!isSignedIn ? (
              <SignInButton mode="modal">
                <button className="w-full bg-blue-600 py-3 rounded font-semibold text-white hover:bg-blue-500 transition">
                  Sign In with Clerk
                </button>
              </SignInButton>
            ) : (
              <>
                <p className="text-emerald-400 mb-4">
                  Signed in as {user?.primaryEmailAddress?.emailAddress}
                </p>
                {isPro ? (
                  <button
                    onClick={() => navigate("chat")}
                    className="w-full bg-emerald-600 py-3 rounded font-semibold text-white hover:bg-emerald-500 transition"
                  >
                    Go to AI Chat
                  </button>
                ) : (
                  <button
                    onClick={() => navigate("upgrade")}
                    className="w-full border border-zinc-700 py-3 rounded font-semibold text-zinc-100 hover:bg-zinc-800 transition"
                  >
                    Upgrade to Pro
                  </button>
                )}
                <button
                  onClick={() => navigate("landing")}
                  className="mt-3 w-full border border-zinc-800 py-3 rounded font-semibold text-zinc-400 hover:text-white transition"
                >
                  Back
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {view === "upgrade" && (
        <section className="min-h-screen flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-zinc-800 p-8 rounded bg-zinc-900 text-center">
            <h2 className="text-2xl font-bold mb-4 text-white">Upgrade to Pro</h2>
            {error && <p className="text-red-400 mb-4">{error}</p>}
            {products === null ? (
              <p className="text-zinc-400">Loading…</p>
            ) : proProduct ? (
              <button
                disabled={checkingOut}
                onClick={() => handleCheckout(proProduct.id)}
                className="w-full bg-emerald-600 py-4 rounded font-semibold text-white disabled:opacity-60 hover:bg-emerald-500 transition"
              >
                {checkingOut ? "Opening…" : `Get ${proProduct.name}`}
              </button>
            ) : (
              <p className="text-zinc-400">No plans available.</p>
            )}
            <button
              onClick={() => navigate("landing")}
              className="mt-4 w-full border border-zinc-800 py-3 rounded font-semibold text-zinc-400 hover:text-white transition"
            >
              Back
            </button>
          </div>
        </section>
      )}

      {view === "chat" && (
        <section className="min-h-screen flex flex-col">
          {!isSignedIn ? (
            <div className="flex flex-col items-center justify-center h-full px-6 text-center">
              <h2 className="text-2xl font-bold mb-2 text-white">Sign in to chat</h2>
              <button
                onClick={() => navigate("signin")}
                className="mt-4 bg-blue-600 px-6 py-3 rounded font-semibold text-white hover:bg-blue-500 transition"
              >
                Sign In
              </button>
            </div>
          ) : !isPro ? (
            <div className="flex flex-col items-center justify-center h-full px-6 text-center">
              <h2 className="text-2xl font-bold mb-2 text-white">Upgrade to Pro</h2>
              <p className="text-zinc-400 mb-4">Pro subscription required to chat.</p>
              {products === null ? (
                <p className="text-zinc-400">Loading…</p>
              ) : proProduct ? (
                <button
                  disabled={checkingOut}
                  onClick={() => handleCheckout(proProduct.id)}
                  className="mt-4 w-full bg-emerald-600 py-4 rounded font-semibold text-white disabled:opacity-60 hover:bg-emerald-500 transition"
                >
                  {checkingOut ? "Opening…" : `Upgrade to ${proProduct.name}`}
                </button>
              ) : (
                <p className="text-zinc-400">No plans available.</p>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col max-w-3xl mx-auto">
              <div className="border-b border-zinc-800 p-4">
                <div className="flex items-center gap-3">
                  <span className="text-white font-bold">Gemini AI</span>
                  <UserButton />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 ? (
                  <p className="text-zinc-500 text-center mt-20">
                    Ask me to write, debug, or explain code.
                  </p>
                ) : (
                  messages.map((m, i) => (
                    <div
                      key={m._id ?? i}
                      className={`max-w-[85%] rounded-lg p-3.5 text-sm whitespace-pre-wrap ${
                        m.role === "user"
                          ? "ml-auto bg-blue-600/20 border border-blue-500/30 text-blue-100"
                          : "mr-auto bg-zinc-900 border border-zinc-800 text-zinc-200"
                      }`}
                    >
                      <div className="text-xs font-semibold mb-1 opacity-60">
                        {m.role === "user" ? "You" : "Gemini"}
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
                  <p className="ml-auto text-amber-400 text-sm animate-pulse">
                    Gemini is writing…
                  </p>
                )}
              </div>
              <form onSubmit={handleSend} className="border-t border-zinc-800 p-4 bg-zinc-950">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask Gemini to write or debug code…"
                    className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-white disabled:opacity-50 focus:outline-none focus:border-blue-500"
                    disabled={sending || isWaitingForReply}
                  />
                  <button
                    type="submit"
                    disabled={sending || isWaitingForReply || !prompt.trim()}
                    className="bg-blue-600 px-5 py-2.5 rounded font-semibold text-white disabled:opacity-50 hover:bg-blue-500 transition"
                  >
                    {sending || isWaitingForReply ? "Generating…" : "Send"}
                  </button>
                </div>
                {error && <p className="mt-2 text-red-400 text-sm">{error}</p>}
              </form>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
