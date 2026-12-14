type ChatLike = { id: string; created_at: string };

/**
 * Merges fetched messages (already oldest → newest from the server) with ones that
 * arrived over the socket, oldest at the top and newest at the bottom.
 *
 * The sort is stable and compares time only: messages with the same timestamp keep
 * the order they came in (server order, then arrival order), never a random id order.
 */
export function mergeChatMessages<T extends ChatLike>(fetched: T[], live: T[]): T[] {
  const seen = new Set(fetched.map((m) => m.id));
  const merged = [...fetched, ...live.filter((m) => !seen.has(m.id))];
  const time = (m: T) => Date.parse(m.created_at) || 0;
  return merged
    .map((m, i) => ({ m, i, t: time(m) }))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map(({ m }) => m);
}
