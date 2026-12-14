// The Timeline's Pictures view: every picture an agent sent you (SendUserFile),
// from the prompts the panel already has (newest first, each with its pictures:
// prompts.py).

// One row per picture, newest first: its path, name, folder (~ for home), when it
// was sent, and its prompt's index in `prompts`. Sent again, it keeps its newest row.
// A Windows path names one file however it's spelled (C:/x, c:\\X).
const keyOf = (path) => (/^[A-Za-z]:[\\/]/.test(path) ? path.replace(/\//g, "\\").toLowerCase() : path);

export function picturesOf(prompts, home) {
  const seen = new Map();
  prompts.forEach((p, i) => {
    for (const x of [...(p.pictures ?? [])].reverse()) {
      const key = keyOf(x.path);
      if (seen.has(key)) continue;
      const name = x.path.split(/[\\/]/).pop();
      const dir = x.path.slice(0, Math.max(0, x.path.length - name.length - 1));
      const under = home && (dir === home || dir.startsWith(home + "/") || dir.startsWith(home + "\\"));
      seen.set(key, { path: x.path, name, folder: under ? `~${dir.slice(home.length)}` : dir, at: x.at ?? p.done ?? p.at, prompt: i });
    }
  });
  return [...seen.values()];
}
