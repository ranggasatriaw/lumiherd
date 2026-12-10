// The Timeline's Links view: every link an agent gave, from the prompts the panel
// already has (newest first, each with its links: prompts.py).

const LOCAL = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/;

// One row per link, newest first: what it is (kind: pr, issue, artifact, web),
// its words (title, where), when its newest prompt finished (or started, while
// it runs), and that prompt's index in `prompts`. Left out: the session's own
// link (in every commit message), and pages on the agent's own machine
// (localhost), which the Servers panel lists.
export function linksOf(prompts) {
  const seen = new Map();
  prompts.forEach((p, i) => {
    for (const url of p.links ?? []) {
      let u = null;
      try { u = new URL(url); } catch {}
      if (!u || !u.hostname || !/^https?:$/.test(u.protocol) || LOCAL.test(u.hostname)) continue;
      const path = u.pathname + u.search, key = `${u.host}${path.replace(/\/+$/, "")}${u.hash}`;
      if (seen.has(key) || (u.hostname === "claude.ai" && path.startsWith("/code/session_"))) continue;
      const hub = u.hostname === "github.com" && /^\/([^/]+\/[^/]+)\/(pull|issues)\/(\d+)/.exec(u.pathname);
      const words = hub ? { kind: hub[2] === "pull" ? "pr" : "issue", title: `${hub[2] === "pull" ? "PR" : "Issue"} #${hub[3]}`, where: hub[1] }
        : u.hostname === "claude.ai" && /artifact/.test(path) ? { kind: "artifact", title: "Artifact", where: path }
        : { kind: "web", title: u.host, where: path === "/" ? "" : path };
      seen.set(key, { url, ...words, at: p.done ?? p.at, prompt: i });
    }
  });
  return [...seen.values()];
}
