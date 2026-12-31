// plan-progress's store on a computer: ~/.claude/plugins/store/plan-progress_*.json,
// "plans:<session id>" -> its bars. Listed without sh, which Windows has only as Git's.
// Mods can't import from each other, so each mod that reads it has a copy of this
// file; check.sh keeps the copies identical to lumiherd/plan-store.js.
import { exec, home, readTextFile, window } from "herdr";

// The bars by session id; null when there is no store. On another computer (m, a
// machine's name, with its home folder `at`) when given, else here.
export async function readPlans(m = null, at = null) {
  if (m && !at) return null;
  const on = m ? { on: m } : {};
  const dir = `${m ? at.replace(/\\/g, "/") : home()}/.claude/plugins/store`;
  // A machine's platform isn't known here: Windows is the one without ls.
  const dirOf = () => exec("cmd", ["/d", "/c", "dir", "/b", `${dir.replace(/\//g, "\\")}\\plan-progress_*.json`], on).catch(() => null);
  let r = !m && window()?.platform === "windows" ? await dirOf() : await exec("ls", [dir], on).catch(() => null);
  if (m && !r) r = await dirOf();
  const files = (r?.stdout ?? "").split(/\r?\n/).map((f) => f.trim()).filter((f) => /^plan-progress_.*\.json$/.test(f));
  if (!files.length) return null;
  const plans = {};
  for (const f of files) {
    let store = null;
    try { store = JSON.parse((await readTextFile(`${dir}/${f}`, on)) ?? "null"); } catch {}
    for (const [k, v] of Object.entries(store ?? {})) if (k.startsWith("plans:") && Array.isArray(v)) plans[k.slice(6)] = v;
  }
  return plans;
}

// The session id a Claude Code transcript path names, with / or \ between folders.
export const sessionOf = (transcript) => (transcript ?? "").split(/[\\/]/).pop().replace(/\.jsonl$/, "") || null;
