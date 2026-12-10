// Agents cut off by a power cut or a crash, for the sidebar's "Resume all".
// Herdr brings a lost terminal back in place as a shell, under a new process: an
// agent gone from a terminal whose process changed was cut off; gone while the
// process is the same, you closed it. Nothing here touches the app, so it runs
// under node.

const KEEP = 3 * 86_400_000;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// A Claude Code conversation's id, from its transcript's path. Only an id: it's
// typed into a shell.
export function chatOf(transcript) {
  const name = String(transcript ?? "").split(/[\\/]/).pop().replace(/\.jsonl$/, "");
  return ID.test(name) ? name : null;
}

export const isShell = (name) => /^-?(zsh|bash|sh|fish|nu|pwsh|powershell)(\.exe)?$/.test(String(name ?? "").split(/[\\/]/).pop());

// saved: { address: { session, name, pid, at, lost? } }, what's remembered.
// present: the agents running now, [{ address, session, name }]; live: the
// addresses of live terminals; pids: the process of each terminal asked for.
// Returns the new saved, the terminals whose process is still needed (ask, then
// call again with them), and the agents cut off.
export function sweep(saved, present, live, pids, now) {
  const out = {}, need = [];
  const here = new Map(present.map((a) => [a.address, a]));
  for (const a of present) {
    const was = saved[a.address];
    // An agent whose conversation isn't known yet: nothing to say about its terminal.
    if (!a.session) { if (was) out[a.address] = was; continue; }
    if (was && was.session === a.session && !was.lost) out[a.address] = was;
    else if (pids[a.address] != null) out[a.address] = { session: a.session, name: a.name, pid: pids[a.address], at: now };
    else { need.push(a.address); if (was) out[a.address] = was; }
  }
  for (const [address, was] of Object.entries(saved)) {
    if (here.has(address)) continue;
    if (!live.has(address)) { if (now - was.at <= KEEP) out[address] = was; continue; }
    if (was.lost) out[address] = was;
    else if (pids[address] == null) { need.push(address); out[address] = was; }
    else if (pids[address] !== was.pid) out[address] = { ...was, lost: true };
  }
  const lost = Object.entries(out).filter(([address, x]) => x.lost && live.has(address) && !here.has(address))
    .map(([address, x]) => ({ address, session: x.session, name: x.name }));
  return { saved: out, need, lost };
}
