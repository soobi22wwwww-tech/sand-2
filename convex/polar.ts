import {Polar } from '@convex-dev/polar';
import {Polar as PolarSDK} from '@polar-sh/sdk'
import {v} from 'convex/values';
import {components, api} from './_generated/api';
import {mutation, query, action} from './_generated/server';

export const getUserInfo = query({
    args: {} , 
    handler: async(ctx) => {
        const identity = await ctx.auth.getUserIdentity();
        if(!identity) throw new Error("Unauthenticated call rejected!");
        return {
            userId: identity.subject, 
            email: identity.email!,
        };
    },
});

export const polar = new Polar(components.polar, {
    getUserInfo: async (ctx):Promise<{userId: string; email: string;}> => {
        return await ctx.runQuery(api.polar.getUserInfo);
    },
});
export const {
    changeCurrentSubscription,
    cancelCurrentSubscription,
    getConfiguredProducts,
    listAllProducts,
    generateCheckoutLink,
    generateCustomerPortalUrl
} = polar.api();

export const getSubscriptionStatus = query({
    args: {},
    handler: async(ctx)=> {
        const identity = await ctx.auth.getUserIdentity();
        if(!identity) return{isPro: false};
        const sub = await polar.getCurrentSubscription(ctx, {userId: identity.subject});
        return{isPro: sub?.status === 'active' || sub?.status === 'trialing' }

    },
});

export const saveSubscriptionFromPolar = mutation({
    args: {sub: v.any(), isNew: v.boolean(), userId: v.optional(v.string())}, 
    handler: async(ctx, {sub, isNew, userId}) => {
        const customerId = sub.customerId ?? sub.customer_id;
        const resolvedUserId = userId ?? sub.metadata?.userId;
        if(resolvedUserId) {
            await ctx.runMutation(components.polar.lib.insertCustomer, {
                id: customerId,
                userId: resolvedUserId,
            });
            }
            const toIso = (val: any) => (val ? new Date(val).toISOString() : null);
            const fn = isNew
            ? components.polar.lib.createSubscription
            : components.polar.lib.updateSubscription;
            await ctx.runMutation(fn, {
                subscription: {
                    id: sub.id,
                    checkoutId: sub.checkoutId ?? sub.checkout_id,
                    customerId,
                    productId: sub.productId ?? sub.product_id,
                    priceId: sub.priceId ?? sub.price_id ?? sub.prices?.at?.(0)?.id ?? "",
                    status: sub.status,
                    currentPeriodStart: toIso(sub.currentPeriodStart ?? sub.current_period_start)!,
                    currentPeriodEnd: toIso(sub.currentPeriodEnd ?? sub.current_period_end),
                    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd ?? sub.cancel_at_period_end),
                    startedAt: toIso(sub.startedAt ?? sub.started_at),
                    endedAt: toIso(sub.endedAt ?? sub.ended_at),
                    createdAt: toIso(sub.createdAt ?? sub.ended_at) ?? new Date().toISOString(),
                    modifiedAt: toIso(sub.modifiedAt ?? sub.modified_at),
                    amount: sub.amount ?? 0,
                    currency: sub.currency ?? 'usd',
                    recurringInterval: sub.recurringInterval ?? sub.recurring_interval ?? 'month',
                    metadata: {...(sub.metadata ?? {}), ...(resolvedUserId ? {userId: resolvedUserId} : {})}, 
                } as any
            });
        },
    });

    export const syncMySubscription = action({
        args: {}, 
        handler: async(ctx) => {
            const identity = await ctx.auth.getUserIdentity();
            if (!identity?.email) return {synced: false};
            const sdk = new PolarSDK({
                //@ts-ignore
                accessToken: process.env.POLAR_ORGANIZATION_TOKEN!,
                // @ts-ignore
                server: (process.env.POLAR_SERVER as 'sandbox' | 'production') ?? 'sandbox',
            });
            const subs = await sdk.subscriptions.list({active: true});
            const match = subs.result.items.find((s : any) => s.customer?.email === identity.email );
            if(!match) return {synced: false};
            await ctx.runMutation(api.polar.saveSubscriptionFromPolar, {
                sub: JSON.parse(JSON.stringify(match)),
                isNew: true,
                userId: identity.subject
            });
            return {synced: true};
        },
    })