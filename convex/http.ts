import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import {validateEvent} from '@polar-sh/sdk/webhooks'
import {api} from './_generated/api';
const http = httpRouter();
http.route({
  path: "/polar/events",
   method: "POST",
   handler: httpAction(async(ctx, request ) => {
    const body = await request.text();
    const headers = Object.fromEntries((request.headers as any).entries());
    // @ts-ignore
    const secret = process.env.POLAR_WEBHOOK_SECRET!;
    const event = validateEvent(body, headers, secret) as any;

if(event.type?.startsWith("subscription.")) {
await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
  sub: event.data,
  isNew: event.type === 'subscription.created',
});
}
return new Response('OK', {status: 200});
   })
});
export default http;