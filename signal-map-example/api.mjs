import { rpc } from "../shared/client.mjs";

export function utcWindow(from, to) {
  const values = [from, to].map(value => {
    if (typeof value !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new Error("Use ISO timestamps with Z or an explicit timezone offset.");
    const time = Date.parse(value);
    if (!Number.isFinite(time)) throw new Error("Invalid UTC timestamp.");
    return time;
  });
  if (values[0] >= values[1] || values[1] - values[0] > 31 * 86400_000) throw new Error("Choose an increasing window no longer than 31 days.");
  return values;
}

export async function listSignals(client, moId, signal) {
  const signals = [];
  let after = 0;
  do {
    const page = await rpc(client, "list_readable_trace_signals", {
      p_mo_id: moId ?? null, p_after_signal_id: after, p_limit: 100,
    }, signal);
    if (!Array.isArray(page?.signals)) throw new Error("Invalid signal discovery response.");
    signals.push(...page.signals);
    if (signals.length > 2000) throw new Error("Demo discovery limit exceeded; filter by moving-object ID.");
    if (!page.has_more) return signals;
    if (!Number.isSafeInteger(page.next_after_signal_id) || page.next_after_signal_id <= after) throw new Error("Invalid signal discovery cursor.");
    after = page.next_after_signal_id;
  } while (true);
}

export async function loadSignalSamples(client, id, from, to, signal, maxRows = 10_000) {
  utcWindow(from, to);
  const samples = [];
  let cursor = null;
  do {
    const page = await rpc(client, "get_trace_signal_samples", {
      p_trace_signal_id: id, p_time_from: from, p_time_to: to,
      // Preserve exact microseconds and bigint identities: never convert these to Date/Number.
      p_after_time: cursor?.time_generated ?? null, p_after_id: cursor?.sample_id ?? null,
      p_limit: 1000,
    }, signal);
    if (!Array.isArray(page?.samples)) throw new Error("Invalid signal history response.");
    samples.push(...page.samples);
    if (samples.length > maxRows) throw new Error("Demo limit exceeded (10,000 rows). Choose a shorter time window.");
    if (!page.has_more) return samples;
    const next = page.next_cursor;
    if (!page.samples.length || typeof next?.time_generated !== "string" || typeof next?.sample_id !== "string" || !/^[1-9]\d*$/.test(next.sample_id)
      || (next.time_generated === cursor?.time_generated && next.sample_id === cursor?.sample_id)) {
      throw new Error("Invalid or repeated history cursor.");
    }
    cursor = next;
  } while (true);
}
