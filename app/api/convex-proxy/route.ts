import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;

async function getAuthedConvex() {
  const { userId, getToken } = await auth();
  if (!userId) return null;
  const token = await getToken({ template: "convex" });
  if (!token) return null;
  const client = new ConvexHttpClient(convexUrl);
  client.setAuth(token);
  return client;
}

export async function GET() {
  try {
    const client = await getAuthedConvex();
    const publicClient = new ConvexHttpClient(convexUrl);
    const products = await publicClient.query(api.polar.listAllProducts, {});

    if (!client) {
      return NextResponse.json({ products, sub: null, messages: [] });
    }

    const [sub, messages] = await Promise.all([
      client.query(api.polar.getSubscriptionStatus, {}),
      client.query(api.messages.listMessages, {}),
    ]);

    return NextResponse.json({ products, sub, messages });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const client = await getAuthedConvex();
    if (!client) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const body = await req.json();

    if (body.action === "checkout") {
      const origin = new URL(req.url).origin;
      const checkout = await client.action(api.polar.generateCheckoutLink, {
        productIds: [body.productId],
        origin,
        successUrl: `${origin}/?view=chat`,
      });
      const checkoutUrl = typeof checkout === "string" ? checkout : checkout?.url;
      return NextResponse.json({ url: checkoutUrl });
    }

    if (!body.prompt || typeof body.prompt !== "string") {
      return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
    }

    await client.mutation(api.messages.enqueuePrompt, {
      prompt: body.prompt,
      agent: typeof body.agent === "string" ? body.agent : "gemini-pro",
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
