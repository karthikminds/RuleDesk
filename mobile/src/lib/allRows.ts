const STEP = 1000;

/**
 * Every row of a list. The database sends at most 1,000 rows for one request,
 * so longer lists (papers, since Dec 31 2026) are read in parts. `page` must
 * use an order that never changes between two parts.
 */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<{ data: T[] | null; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; ; from += STEP) {
    const { data, error } = await page(from, from + STEP - 1);
    if (error) return { data: null, error };
    const part = (data ?? []) as T[];
    rows.push(...part);
    if (part.length < STEP) return { data: rows, error: null };
  }
}
