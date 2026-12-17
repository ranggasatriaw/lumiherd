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

// Antigravity's own answer (`agy usage --json`) in the shape its status line saves:
// { at, quota: { "gemini-5h": { remaining_fraction, reset_time }, … } }. null when
// it names no limits (signed out, no network, an agy without the command).
export function agyQuota(text, at) {
  let groups;
  try { groups = JSON.parse(text).command.data.groups; } catch { return null; }
  const quota = {};
  for (const g of Array.isArray(groups) ? groups : [])
    for (const b of g?.buckets ?? []) if (b?.id) quota[b.id] = { remaining_fraction: b.remaining_fraction, reset_time: b.reset_time };
  return Object.keys(quota).length ? { at, quota } : null;
}

// When an Antigravity limit resets, in seconds: its reset_time, else (a reading
// without one) reset_in_seconds after the reading was taken. null when it says neither.
export function agyReset(bucket, at) {
  const t = Date.parse(bucket?.reset_time ?? "") / 1000;
  if (Number.isFinite(t)) return t;
  return bucket?.reset_in_seconds != null ? at + bucket.reset_in_seconds : null;
}
