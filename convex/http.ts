import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";
import { Webhook } from "standardwebhooks";

const http = httpRouter();

http.route({
  path: "/polar/events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const webhookSecret = process.env.POLAR_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return new Response("POLAR_WEBHOOK_SECRET is not set", { status: 500 });
    }

    const rawBody = await request.text();
    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    try {
      const base64Secret = Buffer.from(webhookSecret, "utf-8").toString("base64");
      const wh = new Webhook(base64Secret);
      const event = wh.verify(rawBody, headers) as {
        type: string;
        data: Record<string, unknown>;
      };

      if (
        event.type === "order.paid" ||
        event.type === "order.created" ||
        event.type === "subscription.created" ||
        event.type === "subscription.updated"
      ) {
        await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
          sub: event.data,
          isNew: event.type === "order.paid" || event.type === "subscription.created",
        });
      }

      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Invalid webhook signature";
      console.error("Polar webhook verification failed:", msg);
      return new Response(`Webhook Error: ${msg}`, { status: 400 });
    }
  }),
});

export default http;
