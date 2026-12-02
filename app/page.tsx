"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/nextjs";

type View = "landing" | "signin" | "chat" | "upgrade";
type Product = { id: string; name: string; price?: string };
type Message = { _id?: string; role: "user" | "assistant"; content: string };

const VIEWS: View[] = ["landing", "signin", "chat", "upgrade"];
const VIEW_LABELS: Record<View, string> = {
  landing: "Home",
  signin: "Sign In",
  chat: "AI Chat",
  upgrade: "Upgrade to Pro",
};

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
            <p key={i} className="whitespace-pre-wrap">
              {part}
            </p>
          ) : null;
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

  // Sync the initial view from the ?view= query param so each "page"
  // has its own URL and survives a refresh. All routing stays inside
  // this single file (app/page.tsx) — no other route files are added.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = (params.get("view") as View) ?? "landing";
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

  const brand = (
    <span className="text-xl font-bold tracking-tight text-white">
      Gemini<span className="text-blue-400">Studio</span>
    </span>
  );

  const navLink = (v: View) => {
    const active = view === v;
    return (
      <button
        key={v}
        onClick={() => navigate(v)}
        className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
          active
            ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
            : "text-zinc-400 hover:text-white hover:bg-zinc-800/50"
        }`}
      >
        {VIEW_LABELS[v]}
      </button>
    );
  };

  const authControls = (
    <div className="flex items-center gap-3">
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2 text-sm font-semibold text-white">
            Sign In
          </button>
        </SignInButton>
      ) : (
        <div className="flex items-center gap-2 text-zinc-300 text-sm">
          <span>{user?.primaryEmailAddress?.emailAddress ?? user?.firstName ?? "You"}</span>
          <UserButton />
        </div>
      )}
    </div>
  );

  // ================= LANDING =================
  const LandingView = () => (
    <section className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-zinc-950 via-zinc-900 to-zinc-950">
      <div className="max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs font-semibold text-blue-400 mb-6 backdrop-blur-sm">
          AI Coding Assistant
        </div>
        <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 leading-tight text-white">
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
            className="rounded-xl bg-blue-600 hover:bg-blue-500 px-10 py-4 font-semibold text-white shadow-lg shadow-blue-600/30 transition-colors"
          >
            Sign In
          </button>
          <button
            onClick={() => navigate("chat")}
            className="rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-10 py-4 font-semibold text-zinc-100 transition-colors"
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
  );

  // ================= SIGN IN =================
  const SignInView = () => (
    <section className="min-h-screen flex items-center justify-center px-6 bg-zinc-950">
      <div className="max-w-md w-full">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2 mb-6">
            <span className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold">
              G
            </span>
            <h2 className="text-2xl font-bold text-white">Sign in to Gemini Studio</h2>
          </div>
          <p className="text-zinc-400 mb-8">
            Access your AI assistant, saved conversations, and Pro features.
          </p>
          {!isSignedIn ? (
            <SignInButton mode="modal">
              <button className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white transition-colors">
                Sign In with Clerk
              </button>
            </SignInButton>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <span className="text-emerald-400 font-semibold">✓ You are signed in</span>
                <span className="text-xs text-zinc-400">
                  {user?.primaryEmailAddress?.emailAddress ?? user?.firstName ?? "You"}
                </span>
              </div>
              <UserButton />
              {isPro && (
                <button
                  onClick={() => navigate("chat")}
                  className="mt-4 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3 font-semibold text-white transition-colors"
                >
                  Go to AI Chat
                </button>
              )}
              {!isPro && isPro !== null && (
                <button
                  onClick={() => navigate("upgrade")}
                  className="mt-4 w-full rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-6 py-3 font-semibold text-zinc-100 transition-colors"
                >
                  Upgrade to Pro
                </button>
              )}
              <button
                onClick={() => navigate("landing")}
                className="mt-3 w-full rounded-xl border border-zinc-800 bg-transparent px-6 py-3 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
              >
                Back to Home
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );

  // ================= UPGRADE TO PRO =================
  const UpgradeView = () => (
    <section className="min-h-screen flex items-center justify-center px-6 bg-gradient-to-b from-zinc-950 via-zinc-900 to-zinc-950">
      <div className="max-w-md w-full">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 shadow-2xl backdrop-blur-md text-center">
          <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-6 text-emerald-400 font-bold text-xl">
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
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-4 font-semibold text-white shadow-lg shadow-emerald-600/25 transition-colors"
            >
              {checkingOut ? "Opening Checkout…" : `Get ${proProduct.name} — Pro`}
            </button>
          ) : (
            <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
          )}
          <button
            onClick={() => navigate("landing")}
            className="w-full rounded-xl border border-zinc-800 bg-transparent px-6 py-3 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    </section>
  );

  // ================= AI CHAT =================
  const ChatView = () => (
    <section className="min-h-screen bg-zinc-950 text-zinc-100">
      {!isSignedIn ? (
        <div className="flex flex-col items-center justify-center h-full px-6 text-center">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-10 shadow-2xl backdrop-blur-md">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-white mb-2">Chat with your AI agent</h2>
              <p className="text-zinc-400">Sign in to start generating code with Gemini.</p>
            </div>
            <button
              onClick={() => navigate("signin")}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white transition-colors"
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
              <p className="text-sm text-amber-400 mb-6">Loading plans…</p>
            ) : proProduct ? (
              <button
                disabled={checkingOut}
                onClick={() => handleCheckout(proProduct.id)}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-6 py-4 font-semibold text-white shadow-lg shadow-emerald-600/25 transition-colors mb-4"
              >
                {checkingOut ? "Opening Checkout…" : `Upgrade to ${proProduct.name}`}
              </button>
            ) : (
              <p className="text-sm text-amber-400 mb-6">No Polar products found.</p>
            )}
            <button
              onClick={() => navigate("landing")}
              className="w-full rounded-xl border border-zinc-800 bg-transparent px-6 py-3 font-semibold text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
            >
              Back to Home
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col h-full max-w-4xl mx-auto">
          <div className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-10">
            <div className="flex items-center justify-between px-6 py-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold">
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
                    className={`max-w-[85%] rounded-xl p-3.5 text-sm whitespace-pre-wrap ${
                      m.role === "user"
                        ? "ml-auto bg-blue-600/20 border border-blue-500/30 text-blue-100"
                        : "mr-auto bg-zinc-900 border border-zinc-800 text-zinc-200"
                    }`}
                  >
                    <div className="text-xs font-semibold mb-1 opacity-60">
                      {m.role === "user" ? "You" : "Gemini AI"}
                    </div>
                    {m.role === "assistant" ? (
                      <MessageContent content={m.content} />
                    ) : (
                      m.content
                    )}
                  </div>
                ))
              )}
              {isWaitingForReply && (
                <div className="max-w-sm ml-auto rounded-xl p-3.5 text-xs text-amber-400 bg-zinc-900/60 border border-zinc-800 animate-pulse">
                  Gemini AI is writing your code…
                </div>
              )}
            </div>
            <div className="absolute bottom-0 left-0 right-0 pt-2 pb-4 px-4 md:px-6">
              <form onSubmit={handleSend} className="flex gap-2 bg-zinc-950/80 backdrop-blur border-t border-zinc-800 p-2">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask Gemini to build or debug code…"
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                  disabled={sending || Boolean(isWaitingForReply)}
                />
                <button
                  type="submit"
                  disabled={sending || Boolean(isWaitingForReply) || !prompt.trim()}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-sm font-semibold text-white transition-colors"
                >
                  {sending || isWaitingForReply ? "Generating…" : "Send"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  const ViewComponent: Record<View, React.ComponentType> = {
    landing: LandingView,
    signin: SignInView,
    chat: ChatView,
    upgrade: UpgradeView,
  };

  const Comp = ViewComponent[view];

  return (
    <main className="min-h-screen text-zinc-100">
      <nav className="border-b border-zinc-800/50 bg-zinc-950/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate("landing")}
              className="flex items-center gap-2"
            >
              {brand}
            </button>
            <div className="hidden md:flex items-center gap-1">
              {VIEWS.map((v) => navLink(v))}
            </div>
            <div className="flex items-center gap-3 md:gap-4">
              {isLoaded ? authControls : <div className="h-8 w-24 animate-pulse rounded bg-zinc-800" />}
              <button
                onClick={() => navigate("landing")}
                className="md:hidden p-2 text-zinc-400 hover:text-white"
                title="Home"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.707.707a1 1 0 001.414-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </nav>

      <Comp />

      {view !== "landing" && (
        <div className="fixed bottom-6 left-6 z-30">
          <button
            onClick={() => navigate("landing")}
            className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 backdrop-blur px-4 py-2 text-xs text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
          >
            ← Back to Home
          </button>
        </div>
      )}
    </main>
  );
}
