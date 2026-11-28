"use client";

import { useEffect } from "react";
import { useAction, useQuery } from "convex/react";
import { CheckoutLink, CustomerPortalLink } from "@convex-dev/polar/react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";

export default function HomePage() {
  const { isSignedIn, isLoaded } = useUser();
  const products = useQuery(api.polar.listAllProducts);
  const sub = useQuery(api.polar.getSubscriptionStatus);
  const syncSub = useAction(api.polar.syncMySubscription);

  useEffect(() => {
    if (isSignedIn) {
      syncSub().catch(console.error);
    }
  }, [isSignedIn, syncSub]);

  const proProduct = products?.[0];

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-white p-6">
      <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
        {/* Header with PRO vs FREE Badge */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">SaaS App</h1>

            {isSignedIn && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase ${
                  sub === undefined
                    ? "bg-zinc-800 text-zinc-400"
                    : sub.isPro
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                }`}
              >
                {sub === undefined
                  ? "CHECKING..."
                  : sub.isPro
                  ? "PRO ACTIVE"
                  : "FREE"}
              </span>
            )}
          </div>

          <UserButton />
        </div>

        {/* Auth & Checkout Body */}
        {!isLoaded ? (
          <p className="text-sm text-zinc-400">Loading...</p>
        ) : !isSignedIn ? (
          <SignInButton mode="modal">
            <button className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 transition">
              Sign In with Clerk
            </button>
          </SignInButton>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-zinc-400">
              {sub?.isPro
                ? "You have unlimited Pro access. Manage or cancel anytime below."
                : "You are currently on the Free plan. Upgrade to unlock Pro features."}
            </p>

            {/* Show Subscribe button only when NOT Pro */}
            {!sub?.isPro &&
              (proProduct ? (
                <CheckoutLink
                  polarApi={api.polar}
                  productIds={[proProduct.id]}
                  embed={false}
                  className="block w-full text-center rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 transition"
                >
                  Upgrade to {proProduct.name}
                </CheckoutLink>
              ) : (
                <p className="text-xs text-amber-400">
                  {products === undefined
                    ? "Loading products from Convex..."
                    : "No Polar products found. Run polar:syncProducts in Convex."}
                </p>
              ))}

            {/* Show Manage Subscription button when Pro */}
            {sub?.isPro && (
              <CustomerPortalLink
                polarApi={api.polar}
                className="block w-full text-center rounded-lg bg-zinc-800 border border-zinc-700 px-4 py-3 text-sm font-semibold hover:bg-zinc-700 transition"
              >
                Manage Subscription
              </CustomerPortalLink>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
