// No credentials or dependencies are embedded here. Pass the Supabase SDK factory.
export function publicEndpoint(value, protocols = ["https:"]) {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash
      || !(protocols.includes(url.protocol) || (local && ["http:", "ws:"].includes(url.protocol)))) {
    throw new Error("Use a secure endpoint (HTTP/WS allowed only on localhost), without credentials/query/fragment.");
  }
  return url.href.replace(/\/$/, "");
}

export function assertPublicKey(key) {
  if (key.startsWith("sb_publishable_")) return;
  try {
    const claims = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (claims.role === "anon") return;
  } catch { /* Not a legacy anon JWT. */ }
  throw new Error("Use only a Supabase publishable key or legacy anon key, never a secret/service-role key.");
}

export function createPartnerClient({
  url, publishableKey, apiToken = "", createClient,
  fetchImpl = globalThis.fetch, now = Date.now,
}) {
  url = publicEndpoint(url);
  assertPublicKey(publishableKey);
  let secret = apiToken.trim();
  let jwt = "", expiresAt = 0, pending, disposed = false;
  const controller = new AbortController();
  async function getToken() {
    if (disposed) throw new Error("Connection closed.");
    if (!secret) return null; // Anonymous: SDK uses the public project key.
    if (jwt && now() < expiresAt - 30_000) return jwt;
    if (!pending) pending = (async () => {
      const response = await fetchImpl(url + "/functions/v1/api-token-manager", {
        method: "POST",
        headers: {
          apikey: publishableKey, "Content-Type": "application/json",
          // Legacy projects may still verify a gateway JWT before the handler.
          // Publishable keys are NOT JWTs and must never be used as Bearer tokens.
          ...(publishableKey.startsWith("eyJ") ? { Authorization: "Bearer " + publishableKey } : {}),
        },
        body: JSON.stringify({ action: "issue", apiToken: secret, jwtExpiresInSeconds: 300 }),
        signal: controller.signal,
      });
      // Never log the body: successful responses contain a bearer credential.
      if (!response.ok) throw new Error("API-token exchange failed (HTTP " + response.status + ").");
      const data = await response.json();
      if (disposed) throw new Error("Connection closed.");
      if (typeof data.jwt !== "string" || !data.jwt || !Number.isFinite(data.expires_in)
          || data.expires_in <= 30) throw new Error("Invalid token-exchange response.");
      jwt = data.jwt;
      expiresAt = now() + data.expires_in * 1000;
      return jwt;
    })().finally(() => { pending = undefined; });
    return pending;
  }
  const client = createClient(url, publishableKey, {
    db: { schema: "v03" },
    accessToken: getToken,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { client, getToken, dispose() {
    disposed = true;
    controller.abort();
    secret = jwt = "";
    expiresAt = 0;
  }};
}

export async function rpc(client, name, args, signal) {
  let request = client.rpc(name, args);
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error) throw error;
  return data;
}

// Explicit demo memory guard. A partial trajectory must not be presented as complete.
export async function readPages(client, name, args, signal, maxRows = 10_000) {
  const rows = [];
  for (;;) {
    let request = client.rpc(name, args).range(rows.length, rows.length + 999);
    if (signal) request = request.abortSignal(signal);
    const { data, error } = await request;
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("Expected an array from " + name);
    if (!data.length) return rows;
    rows.push(...data);
    if (rows.length > maxRows) throw new Error("Demo limit exceeded (10,000 rows). Use a narrower saved item range.");
  }
}

export function validLocation(row) {
  return Number.isFinite(row?.lat) && Math.abs(row.lat) <= 90
    && Number.isFinite(row?.lon) && Math.abs(row.lon) <= 180;
}

export function traceSignalChannel(id) {
  return Number.isSafeInteger(id) && id > 0 ? "trace-signals:" + id : null;
}

// A publication is a hint to reload guarded data, NOT authorization to render it.
export function isSignalNotice(data, id) {
  return data?.trace_signal_id === id
    && (data.event === "reload" || (Number.isFinite(data.tgen) && data.tgen > 0));
}
