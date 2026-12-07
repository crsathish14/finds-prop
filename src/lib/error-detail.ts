/**
 * A whole number the database put in an error's DETAIL (a coded refusal names the number the form needs, such as a
 * project's G + N), or null when there is none.
 */
export function detailNumber(details: string | undefined): number | null {
  const text = (details ?? "").trim();
  if (text === "") return null;
  const parsed = Number(text);
  return Number.isInteger(parsed) ? parsed : null;
}
