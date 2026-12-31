// What the cards know, collected once for all of Lumify's parts (the rail runs it, as
// it always shows) and put in shared, each only when it changed:
//   lumify.ended   the turns that ended, by agent (board.js)
//   lumify.agents  { [address]: { prompt, folder, transcript, steps: [{ title, state }] | null,
//                  reply, screen, picture: { small, large } | null,
//                  pr: { url, number, label, tone, checks } | null, port } }
//   lumify.prs     { list: [{ title, ref, url, label, tone }], error: string | null }
// From: lumiherd/claude-info.py (prompt, folder, transcript) and lumiherd-prompts/prompts.py
// (reply, links, pictures), both sent to the agent's computer as text; plan-progress's
// store (steps); hc read for CLIs without a transcript; git there and gh here (pull
// requests); lsof here (servers). Nothing is read while the window is hidden, and a turn
// that ends then waits, so a question isn't filed as finished unread.
import { exec, hc, readTextFile, agents, machines, spaces, terminals, shared, setShared, window, home, appHome, checking } from "herdr";
import { nextEnded, settled, merged } from "./board.js";
import { prUrlOf, slugOf, prLine, checksText, parseServers, serverFor } from "./facts.js";
import { readPlans, sessionOf } from "./plan-store.js";
import { shExec } from "./sh.js";
import { showing, selected } from "./ui.js";

const PR_FIELDS = "number,title,url,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup";
const PICTURES = "data/lumify";
const REPLY_MAX = 12000;
// A session's prompts can be megabytes: only the last one comes back.
const LAST_PROMPT = `import contextlib, io, json, sys
src = sys.argv.pop(1)
out = io.StringIO()
with contextlib.redirect_stdout(out):
    exec(compile(src, "prompts.py", "exec"), {"__name__": "__main__"})
print(json.dumps((json.loads(out.getvalue()).get("prompts") or [None])[-1]))`;

const split = (address) => (address.includes("/") ? address.split("/") : [null, address]);
const isClaude = (a) => a.app === "claude-code" || a.program?.key === "claude";
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };
const publish = (key, value) => { if (JSON.stringify(shared(key)) !== JSON.stringify(value)) setShared(key, value); };

const PY = {};
const python = (args, m) => {
  const on = m ? { on: m } : {};
  return (PY[m ?? ""] ??= exec("python3", ["-c", "1"], on).then((r) => (r?.code === 0 ? "python3" : "python"), () => "python")).then((p) => exec(p, args, on));
};
const git = async (args, folder, m) => {
  const r = await exec("git", args, { cwd: folder, ...(m ? { on: m } : {}) }).catch(() => null);
  return r?.code === 0 ? r.stdout.trim() : "";
};

function stepsOf(plans) {
  const list = (plans ?? []).map((p) => (p.stages ?? []).flatMap((g) => g.steps ?? []).map((s) => ({ title: s.title, state: s.status })));
  return list.filter((s) => s.some((x) => x.state !== "done" && x.state !== "skipped")).pop() ?? list.pop() ?? null;
}

export class Collector {
  constructor() {
    this.was = {};      // each agent's status at the last tick
    this.info = {};     // address -> { prompt, folder, transcript, steps }
    this.turns = {};    // address -> { reply, links, picture, screen }
    this.prs = {};      // address -> its pull request, or null
    this.tried = {};    // address -> { since, at }: when a turn's reply was first looked for
    this.prAt = {};     // address -> when its pull request was last asked about
    this.homes = {};    // machine -> its home folder
    this.servers = [];
    this.busy = {};
    this.readAt = shared("lumify.read")?.at ?? 0;
  }

  start(cx) {
    if (checking()) return;
    cx.timer.every(1000, (cx) => this.tick(cx));
    cx.timer.every(5000, (cx) => this.once(cx, "info", () => this.loadInfo()));
    cx.timer.every(10000, (cx) => { if (this.boardShows()) this.once(cx, "servers", () => this.loadServers()); });
    cx.timer.every(15000, (cx) => { if (this.boardShows()) this.once(cx, "prs", () => this.refreshPrs()); });
    // A working agent's Summary follows what it says.
    cx.timer.every(10000, (cx) => {
      const a = this.boardShows() && showing("agent-body") === "summary" ? selected() : null;
      if (a?.status === "working") this.once(cx, `turn ${a.address}`, () => this.read(a.address));
    });
    cx.timer.every(120000, (cx) => { if (this.boardShows()) this.once(cx, "mine", () => this.loadMine()); });
    this.once(cx, "info", () => this.loadInfo());
    this.once(cx, "servers", () => this.loadServers());
    this.once(cx, "mine", () => this.loadMine());
  }

  boardShows() { return Boolean(window()?.visible) && showing("pages") === "board"; }

  // One read at a time per source; one that fails leaves the last values.
  once(cx, name, read) {
    if (this.busy[name] || !window()?.visible) return;
    this.busy[name] = true;
    cx.spawn(async () => {
      try { await read(); this.publish(); } catch {} finally { this.busy[name] = false; }
    });
  }

  tick(cx) {
    const list = agents(), states = new Map(machines().map((m) => [m.name ?? "", m.layout]));
    // A computer that's no longer listed was removed: its agents are gone too.
    const ready = (address) => { const s = states.get(split(address)[0] ?? ""); return s === undefined || s === "ready"; };
    publish("lumify.ended", nextEnded(shared("lumify.ended") ?? {}, { agents: list, was: this.was, ready, now: Date.now() }));
    this.was = { ...this.was, ...Object.fromEntries(list.map((a) => [a.address, a.status])) };
    if (!window()?.visible) return;
    for (const a of list) if ((shared("lumify.ended") ?? {})[a.address]?.place === "reading") this.settle(cx, a);
    const asked = shared("lumify.read");
    if (asked?.at > this.readAt) {
      this.readAt = asked.at;
      if (list.some((a) => a.address === asked.address)) this.once(cx, `turn ${asked.address}`, () => this.read(asked.address));
    }
  }

  // The reply can reach the transcript a moment after the agent stops: a second first,
  // then again until there is one, for five seconds.
  settle(cx, a) {
    const { since } = shared("lumify.ended")[a.address];
    if (this.tried[a.address]?.since !== since) this.tried[a.address] = { since, at: Date.now() };
    const waited = Date.now() - this.tried[a.address].at;
    if (waited < 1000) return;
    this.once(cx, `turn ${a.address}`, async () => {
      await this.read(a.address);
      const reply = this.turns[a.address]?.reply ?? null, ended = shared("lumify.ended") ?? {};
      if (ended[a.address]?.since !== since || (!reply && isClaude(a) && waited < 5000)) return;
      this.publish();
      publish("lumify.ended", settled(ended, a.address, reply));
      await this.loadPr(a.address);
    });
  }

  async read(address) {
    const a = agents().find((x) => x.address === address);
    if (!a) return;
    const [m] = split(address);
    if (!isClaude(a)) {
      const r = await hc(["read", address, "--lines", "40"]).catch(() => null);
      if (r?.code === 0) this.turns[address] = { reply: null, links: [], picture: null, screen: r.stdout.trimEnd() };
      return;
    }
    if (!this.info[address]?.transcript) await this.loadInfo();
    const path = this.info[address]?.transcript;
    if (!path) return;
    this.reader ??= await readTextFile(`${appHome()}/mods/lumiherd-prompts/prompts.py`);
    const r = await python(["-c", LAST_PROMPT, this.reader, path], m);
    const last = json(r?.stdout);
    if (!last) return;
    this.turns[address] = { reply: (last.reply ?? "").slice(0, REPLY_MAX) || null, links: last.links ?? [], picture: m ? null : await this.pictureOf(last.pictures?.at(-1)?.path), screen: null };
  }

  async pictureOf(path) {
    if (!path) return null;
    const copy = async (side) => {
      const r = await python(["-I", `${appHome()}/mods/lumify/pictures.py`, `${appHome()}/${PICTURES}`, String(side), path]).catch(() => null);
      const name = json(r?.stdout)?.[path];
      return name ? `${PICTURES}/${name}` : null;
    };
    const small = await copy(360), large = small && await copy(1000);
    return large ? { small, large } : null;
  }

  // A turn that ends while this runs waits for the same answer.
  loadInfo() { return (this.loading ??= this.readInfo().finally(() => { this.loading = null; })); }

  async readInfo() {
    const ready = new Set(machines().filter((m) => m.layout === "ready").map((m) => m.name ?? "")), claude = agents().filter(isClaude);
    this.script ??= await readTextFile(`${appHome()}/mods/lumiherd/claude-info.py`);
    for (const key of new Set(claude.map((a) => split(a.address)[0] ?? ""))) {
      if (!ready.has(key)) continue;
      const m = key || null;
      const found = json((await python(["-c", this.script], m).catch(() => null))?.stdout);
      if (!found) continue;
      if (m && !this.homes[m]) this.homes[m] = (await python(["-c", "import os; print(os.path.expanduser('~'))"], m).catch(() => null))?.stdout.trim() || null;
      const plans = await readPlans(m, m ? this.homes[m] : home()).catch(() => null);
      for (const [t, i] of Object.entries(found)) {
        this.info[m ? `${m}/${t}` : t] = { prompt: i.prompt ?? null, folder: i.cwd ?? null, transcript: i.transcript ?? null, steps: stepsOf(plans?.[sessionOf(i.transcript)]) };
      }
    }
  }

  folderOf(address) { return this.info[address]?.folder ?? terminals().find((t) => t.address === address)?.cwd ?? null; }

  // The pull request the turn named, else its branch's.
  async loadPr(address) {
    this.prAt[address] = Date.now();
    const [m] = split(address), url = prUrlOf(this.turns[address]?.links);
    let pr = null;
    if (url) pr = json((await exec("gh", ["pr", "view", url, "--json", PR_FIELDS]))?.stdout);
    else {
      const folder = this.folderOf(address);
      const branch = folder && await git(["rev-parse", "--abbrev-ref", "HEAD"], folder, m);
      if (!branch || branch === "HEAD") return;
      const main = (await git(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], folder, m)).replace(/^origin\//, "");
      const slug = slugOf(await git(["remote", "get-url", "origin"], folder, m));
      if (!slug || (main ? branch === main : /^(main|master)$/.test(branch))) { this.prs[address] = null; return; }
      const found = json((await exec("gh", ["pr", "list", "--repo", slug, "--head", branch, "--state", "all", "--limit", "1", "--json", PR_FIELDS]))?.stdout);
      if (!found) return;
      pr = found[0] ?? null;
    }
    if (!pr) { if (!url) this.prs[address] = null; return; }
    const line = prLine(pr);
    this.prs[address] = { url: pr.url, number: pr.number, label: line.label, tone: line.tone, checks: checksText(pr) };
    publish("lumify.ended", merged(shared("lumify.ended") ?? {}, address, line.merged));
  }

  async refreshPrs() {
    for (const [address, e] of Object.entries(shared("lumify.ended") ?? {})) {
      if ((e.place !== "needs" && e.place !== "finished") || Date.now() - (this.prAt[address] ?? 0) < 60000) continue;
      if (!agents().some((a) => a.address === address)) continue;
      // After a restart the turn's links aren't here yet, and they name its pull request.
      if (!this.turns[address]) await this.read(address).catch(() => {});
      await this.loadPr(address).catch(() => {});
    }
  }

  // Your open pull requests in the open spaces' repos.
  async loadMine() {
    const slugs = new Set();
    for (const s of spaces()) {
      const slug = s.folder && slugOf(await git(["remote", "get-url", "origin"], s.folder, s.machine));
      if (slug) slugs.add(slug);
    }
    const list = [];
    for (const slug of slugs) {
      const r = await exec("gh", ["pr", "list", "--repo", slug, "--author", "@me", "--state", "open", "--json", PR_FIELDS]).catch(() => null);
      if (!r) return publish("lumify.prs", { list: [], error: "Pull requests need GitHub's command line tool, gh." });
      if (r.code !== 0) {
        if (/auth login|not logged/i.test(r.stderr ?? "")) return publish("lumify.prs", { list: [], error: "gh is signed out. Run gh auth login in a terminal." });
        continue;
      }
      for (const pr of json(r.stdout) ?? []) {
        const { label, tone } = prLine(pr);
        list.push({ title: pr.title, ref: `${slug.split("/")[1]} #${pr.number}`, url: pr.url, label, tone });
      }
    }
    publish("lumify.prs", { list, error: null });
  }

  async loadServers() {
    if (window()?.platform === "windows") return;
    const ports = (await shExec(["-c", "lsof -nP -iTCP -sTCP:LISTEN -Fpcn 2>/dev/null"]))?.stdout ?? "";
    const pids = parseServers(ports, "").map((s) => s.pid);
    const folders = pids.length ? (await shExec(["-c", `lsof -a -d cwd -p ${pids.join(",")} -Fpn 2>/dev/null`]))?.stdout ?? "" : "";
    this.servers = parseServers(ports, folders);
  }

  publish() {
    const out = {};
    for (const a of agents()) {
      const i = this.info[a.address], t = this.turns[a.address], old = (shared("lumify.agents") ?? {})[a.address];
      const folder = this.folderOf(a.address);
      out[a.address] = {
        prompt: i?.prompt ?? old?.prompt ?? null, folder, transcript: i?.transcript ?? null, steps: i ? i.steps : old?.steps ?? null,
        reply: t ? t.reply : old?.reply ?? null, screen: t ? t.screen : old?.screen ?? null, picture: t ? t.picture : old?.picture ?? null,
        pr: a.address in this.prs ? this.prs[a.address] : old?.pr ?? null,
        port: a.address.includes("/") ? null : serverFor(folder, this.servers),
      };
    }
    publish("lumify.agents", out);
  }
}
