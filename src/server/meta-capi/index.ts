import "server-only";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { publicEnv } from "@/lib/public-env";
import { env } from "../env";
import { logger } from "../logger";
import { reportError } from "../observability";
import { clientIp } from "../rate-limit/visitor-hash";
import { createConversionsClient } from "./client";
import { queueMetaConversion, type MetaConversionDeps, type MetaConversionRequest } from "./queue";

/**
 * The Conversions API for the actions that confirm an enquiry or a site visit (ADR-245). Without
 * `META_CAPI_ACCESS_TOKEN` or `NEXT_PUBLIC_META_PIXEL_ID` it does nothing, so dev, preview, local work and CI behave as
 * before.
 */
const realMetaConversionDeps: MetaConversionDeps = {
  config: () => {
    const pixelId = publicEnv.NEXT_PUBLIC_META_PIXEL_ID;
    const accessToken = env.META_CAPI_ACCESS_TOKEN;
    if (!pixelId || !accessToken) return null;
    return { pixelId, accessToken, testEventCode: env.META_CAPI_TEST_EVENT_CODE };
  },
  readRequest: async () => {
    const incoming = await headers();
    const jar = await cookies();
    return {
      referer: incoming.get("referer"),
      ip: clientIp(incoming, env.APP_ENV !== "local"),
      userAgent: incoming.get("user-agent"),
      fbp: jar.get("_fbp")?.value ?? null,
      fbc: jar.get("_fbc")?.value ?? null,
    };
  },
  after: (work) => after(work),
  client: (config) => createConversionsClient(config),
  siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
  now: () => new Date(),
  log: logger,
  reportError,
};

/** What an action calls once its write succeeded. Never throws and never waits for Meta. */
export function sendMetaConversion(request: MetaConversionRequest): Promise<void> {
  return queueMetaConversion(request, realMetaConversionDeps);
}

export type { MetaConversionRequest } from "./queue";
