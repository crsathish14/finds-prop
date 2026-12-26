import { createSponsorStorage, type SponsorStorage } from "./sponsor-storage";

/**
 * What the Careers page form needs from the public bucket (WEB-BL-022, ADR-273): send one picture and take pictures away
 * again. It is the sponsors' storage on purpose: the same public `site-assets` bucket, the same admin-only policies and
 * the same limits (JPG, PNG and WEBP up to 512 KB), written with the signed-in admin's own session and the publishable
 * key. The Careers pictures go under `careers/`, which nothing sweeps.
 */
export type CareersStorage = SponsorStorage;

export function createCareersStorage(): CareersStorage {
  return createSponsorStorage();
}
