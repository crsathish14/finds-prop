import "server-only";
import { unstable_rethrow } from "next/navigation";
import { logger } from "@/server/logger";
import { careersListMode, ROW_DUTIES } from "./list-mode";
import type { PublicJobParams } from "./page-params";
import { getJob, type CareersPageData } from "./queries";
import { pointsOf } from "./view";

/**
 * The first duties of each job the page draws as a wide row, by the job's address (WEB-BL-022). They come from the
 * job's own "what you will do" box through the cached job read, so nothing is written in the code and a change in the
 * admin shows at once (the read carries the Careers tag). Only the one to three jobs of the wide layout are read; any
 * other view answers nothing. A job whose read fails shows its row without duties, and the failure is logged.
 */
export async function getCareersDuties(
  data: CareersPageData,
  params: PublicJobParams,
): Promise<Record<string, string[]>> {
  if (!careersListMode(data, params).rows) return {};
  const entries = await Promise.all(
    data.list.items.map(async (item): Promise<[string, string[]]> => {
      try {
        const job = await getJob(item.slug);
        return [item.slug, job ? pointsOf(job.responsibilities).slice(0, ROW_DUTIES) : []];
      } catch (error) {
        unstable_rethrow(error);
        logger.warn("a job's duties could not be read, its row shows none");
        return [item.slug, []];
      }
    }),
  );
  return Object.fromEntries(entries);
}
