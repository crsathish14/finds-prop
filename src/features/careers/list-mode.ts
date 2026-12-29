import type { PublicJobParams } from "./page-params";
import type { CareersPageData } from "./queries";

/** Up to this many open jobs are drawn in full width, each with its first duties (WEB-BL-022). */
export const WIDE_ROWS_MAX = 3;
/** From this many open jobs the search box and the filters are drawn above the cards. */
export const FILTERS_FROM = 7;
/** How many duties a wide row shows. */
export const ROW_DUTIES = 3;

/** What the public Careers list shows for one address: the rules table of CAREERS_UI_PLAN.md as one value. */
export interface CareersListMode {
  /** A filter or a search is in the address (an unknown department does not count: the page drops it). */
  filtering: boolean;
  /** The banner and the other sections are drawn: the first page, with nothing chosen. Later pages and filtered lists show jobs only. */
  landing: boolean;
  /** The open jobs the unfiltered list holds; only meaningful when `landing` is true. */
  open: number;
  /** Wide rows with duties: one to three open jobs on the landing page. Otherwise the cards. */
  rows: boolean;
  /** The search box and the filters are drawn: seven or more open jobs, or a filter in the address. */
  filters: boolean;
}

/**
 * The rules of the Careers page (CAREERS_UI_PLAN.md, "Rules"):
 * - 1 to 3 open jobs: wide rows, each with its first three duties;
 * - 4 or more: the job cards, three across;
 * - 7 or more, or a filter in the address: the search box and filters above the cards;
 * - no open job: the banner without its button and "How we work", then "No open jobs right now"; "How to apply" is hidden;
 * - page 2 onwards, or a filtered list: jobs only, without the banner and the other sections.
 * Pure, so a test calls it for every row of the table.
 */
export function careersListMode(data: CareersPageData, params: PublicJobParams): CareersListMode {
  const filtering =
    params.query !== "" ||
    data.department !== "" ||
    params.location !== "" ||
    params.mode !== "" ||
    params.type !== "";
  const landing = !filtering && params.page === 1;
  const open = data.list.total;
  return {
    filtering,
    landing,
    open,
    rows: landing && open >= 1 && open <= WIDE_ROWS_MAX,
    filters: filtering || !landing || open >= FILTERS_FROM,
  };
}
