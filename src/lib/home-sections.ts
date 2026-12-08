/**
 * The sections of the home page below the hero, in their built-in order (CR plan 5). The super admin can reorder them;
 * desktop and mobile share the one order. The hero always comes first and is not part of the list.
 */
export const HOME_SECTION_KEYS = [
  "discovery",
  "featured",
  "starOfMonth",
  "newLaunches",
  "spotlight",
  "projectTypes",
  "newest",
  "whyUs",
  "cta",
] as const;

export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];

/**
 * The order to render: the saved keys that are known (each once), then any section the saved list leaves out, put
 * right after the section that comes before it in the built-in order. So an unknown key is dropped, a repeat is
 * ignored, and a section added to the page later (such as Star of the month) appears in its built-in place instead
 * of vanishing or sinking to the bottom of a site that already has a saved order.
 */
export function resolveHomeOrder(saved?: readonly string[]): HomeSectionKey[] {
  const known = new Set<string>(HOME_SECTION_KEYS);
  const order: HomeSectionKey[] = [];
  for (const key of saved ?? []) {
    if (known.has(key) && !order.includes(key as HomeSectionKey)) order.push(key as HomeSectionKey);
  }
  HOME_SECTION_KEYS.forEach((key, position) => {
    if (order.includes(key)) return;
    const before = HOME_SECTION_KEYS[position - 1];
    // Every earlier section is already in the list here, so its place is always found; the first section goes first.
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, key);
  });
  return order;
}
