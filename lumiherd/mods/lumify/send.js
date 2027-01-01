// Puts text in an agent's prompt and sends it. Null, or why it didn't arrive.
import { hc } from "herdr";

export async function sendTo(address, text) {
  const r = await hc(["send", address, "--", text]).catch((e) => ({ code: 1, stdout: "", stderr: String(e?.message ?? e) }));
  if (r.code === 0) return null;
  let error = null;
  for (const out of [r.stdout, r.stderr]) { try { error ??= JSON.parse(out).error; } catch {} }
  if (error?.kind === "blocked") return "It's asking something in its terminal. Answer that first.";
  return `Not sent: ${error?.message ?? (r.stderr || "herdr-core gave no reason").trim()}`;
}
