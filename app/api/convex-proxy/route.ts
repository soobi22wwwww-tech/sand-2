import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

export const maxDuration = 60;

export async function GET() {
  try {
    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
    const client = new ConvexHttpClient(convexUrl);

    const { getToken } = await auth();
    const token = await getToken({ template: "convex" });
    if (token) {
      client.setAuth(token);
    }

    const [products, sub, messages] = await Promise.all([
      client.query(api.polar.listAllProducts),
      token ? client.query(api.polar.getSubscriptionStatus) : Promise.resolve({ isPro: false }),
      token ? client.query(api.messages.listMessages) : Promise.resolve([]),
    ]);

    return NextResponse.json({ products, sub, messages });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load Convex data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
    const client = new ConvexHttpClient(convexUrl);

    const { getToken } = await auth();
    const token = await getToken({ template: "convex" });
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    client.setAuth(token);

    if (body.action === "checkout") {
      const origin = new URL(req.url).origin;
      const result = await client.action(api.polar.generateCheckoutLink, {
        productIds: [body.productId],
        origin,
        successUrl: `${origin}/?checkout=success`,
      });
      return NextResponse.json({ url: result.url });
    }

    const { prompt } = body;
    await client.mutation(api.messages.sendUserMessage, { content: prompt });
    const reply = await client.action(api.ai.generateCodeReply, { prompt });

    return NextResponse.json({ reply });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
