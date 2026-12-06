// Half-price, non-urgent jobs through the Message Batches API (results within 24 h, usually under 1 h).
// Usage:  ANTHROPIC_API_KEY=... node tools/api/batch.mjs submit jobs.json   -> prints the batch id
//         ANTHROPIC_API_KEY=... node tools/api/batch.mjs fetch <id> out.jsonl
// jobs.json: { "model": "claude-sonnet-5-5", "system": "stable instructions (cached)", "items": [{ "id": "x1", "text": "..." }] }
// Run it on the made-up farm or on public reference data only: nothing of the owner's plan goes to it (AGENTS.md, "Privacy").
import { readFileSync, writeFileSync } from "node:fs";
const KEY = process.env.ANTHROPIC_API_KEY, API = "https://api.anthropic.com/v1/messages/batches";
const H = { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" };
if (!KEY) throw new Error("ANTHROPIC_API_KEY is not set");
const [cmd, a, b] = process.argv.slice(2);
if (cmd === "submit") {
  const job = JSON.parse(readFileSync(a, "utf8"));
  const requests = job.items.map((it) => ({
    custom_id: String(it.id),
    params: {
      model: job.model || "claude-sonnet-5-5",
      max_tokens: job.max_tokens || 1024,
      system: [{ type: "text", text: job.system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: it.text }],
    },
  }));
  const r = await fetch(API, { method: "POST", headers: H, body: JSON.stringify({ requests }) });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  console.log(j.id, j.processing_status);
} else if (cmd === "fetch") {
  const s = await (await fetch(`${API}/${a}`, { headers: H })).json();
  if (s.processing_status !== "ended") { console.log("not ended:", s.processing_status, s.request_counts); process.exit(2); }
  const out = await (await fetch(s.results_url, { headers: H })).text();
  writeFileSync(b || `${a}.jsonl`, out);
  console.log("written", b || `${a}.jsonl`, s.request_counts);
} else {
  console.log("usage: batch.mjs submit jobs.json | fetch <batch id> [out.jsonl]");
}
