import { httpRouter } from "convex/server";
import { api } from "./_generated/api";
import { polar } from "./polar";

const http = httpRouter();

polar.registerRoutes(http, {
  path: "/polar/events",
  onSubscriptionUpdated: async (ctx, event) => {
    await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
      sub: event.data,
      isNew: false,
    });
  },
  onSubscriptionCreated: async (ctx, event) => {
    await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
      sub: event.data,
      isNew: true,
    });
  },
  events: {
    "order.paid": async (ctx, event) => {
      await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
        sub: event.data,
        isNew: true,
      });
    },
  },
});

export default http;
