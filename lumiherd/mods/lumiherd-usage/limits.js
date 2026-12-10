// Of two readings of one limit, the one further on: the later window, or in the same
// window (resets within a minute) the one from the later reply (as_of, which the
// status line saves with it). Not the one with more used: a limit reset by hand
// goes down in the same window. Readings that don't both say when (an older status
// line on that computer) still go by more used. Sessions each save the limits of
// their own last reply, so the newest file isn't the newest reading.
export function further(a, b) {
  if (!a || !b) return a ?? b ?? null;
  const ra = a.resets_at ?? 0, rb = b.resets_at ?? 0;
  if (Math.abs(ra - rb) > 60) return ra > rb ? a : b;
  if (a.as_of != null && b.as_of != null) return b.as_of > a.as_of ? b : a;
  return (b.used_percentage ?? 0) > (a.used_percentage ?? 0) ? b : a;
}
