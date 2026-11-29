"use client";

import { useState, useEffect, useCallback } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { CheckoutLink } from "@convex-dev/polar/react";
import { api } from "@/convex/_generated/api";

type Product = {
  id: string;
  name: string;
  prices?: { priceAmount?: number; recurringInterval?: string | null }[];
};

type Message = {
  _id?: string;
  role: "user" | "assistant";
  content: string;
};

export default function HomePage() {
  const { isSignedIn, isLoaded } = useUser();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [isPro, setIsPro] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/convex-proxy");
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setProducts(data.products ?? []);
      setIsPro(Boolean(data.sub?.isPro));
      setMessages(data.messages ?? []);
      setError(null);
    } catch {
      setError("Network error while loading data.");
    }
  }, []);

  useEffect(() => {
    if (isLoaded) {
      loadData();
    }
  }, [isLoaded, isSignedIn, loadData]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;

    const currentPrompt = prompt.trim();
    setPrompt("");
    setSending(true);
    setError(null);
    setMessages((prev) => [...prev, { role: "user", content: currentPrompt }]);

    try {
      const res = await fetch("/api/convex-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: currentPrompt }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Something went wrong.");
      } else {
        await loadData();
      }
    } catch {
      setError("Failed to reach AI server.");
    } finally {
      setSending(false);
    }
  };

  const proProduct = products?.[0];

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center p-6">
      <div className="w-full max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold">Gemini AI Coding Studio</h1>
            {isSignedIn && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  isPro === null
                    ? "bg-zinc-800 text-zinc-400"
                    : isPro
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-zinc-800 text-zinc-300 border border-zinc-700"
                }`}
              >
                {isPro === null ? "CHECKING..." : isPro ? "PRO ACTIVE" : "FREE"}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {isSignedIn && (
              <button
                onClick={loadData}
                className="text-xs text-zinc-400 hover:text-white border border-zinc-700 rounded-lg px-2.5 py-1.5"
              >
                Refresh
              </button>
            )}
            <UserButton />
          </div>
        </div>

        {/* Signed Out State */}
        {!isSignedIn ? (
          <div className="text-center py-12 space-y-4">
            <p className="text-zinc-400">
              Sign in to access your AI Coding Assistant or upgrade to Pro.
            </p>
            <SignInButton mode="modal">
              <button className="rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3 font-semibold text-white">
                Sign In with Clerk
              </button>
            </SignInButton>
          </div>
        ) : !isPro ? (
          /* Free Plan / Upgrade Gate */
          <div className="space-y-4 py-6">
            <p className="text-zinc-300">
              You are currently on the <strong>Free plan</strong>. Upgrade to{" "}
              <strong>Pro</strong> to unlock unlimited Gemini AI code generation,
              debugging, and explanations.
            </p>

            {error && (
              <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg p-3">
                {error}
              </p>
            )}

            {products === null ? (
              <p className="text-sm text-amber-400">Loading plans...</p>
            ) : proProduct ? (
              <CheckoutLink
                polarApi={{ generateCheckoutLink: api.polar.generateCheckoutLink }}
                productIds={[proProduct.id]}
                className="inline-block rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3 font-semibold text-white cursor-pointer"
              >
                Upgrade to {proProduct.name}
              </CheckoutLink>
            ) : (
              <p className="text-sm text-amber-400">
                No Polar products found. Run <code>polar:syncProducts</code> in Convex.
              </p>
            )}
          </div>
        ) : (
          /* Pro Active: AI Coding Assistant Chat */
          <div className="space-y-4">
            <div className="h-96 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-4">
              {messages.length === 0 ? (
                <p className="text-sm text-zinc-500 text-center mt-32">
                  Ask me to write, debug, or explain any code!
                </p>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={m._id ?? idx}
                    className={`rounded-xl p-3 text-sm whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-blue-600/20 border border-blue-500/30 text-blue-100 ml-8"
                        : "bg-zinc-900 border border-zinc-800 text-zinc-200 mr-8"
                    }`}
                  >
                    <div className="text-xs font-semibold mb-1 opacity-60">
                      {m.role === "user" ? "You" : "Gemini AI"}
                    </div>
                    {m.content}
                  </div>
                ))
              )}
            </div>

            {error && (
              <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg p-3">
                {error}
              </p>
            )}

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
                disabled={sending || !prompt.trim()}
                className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white"
              >
                {sending ? "Thinking..." : "Send"}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
