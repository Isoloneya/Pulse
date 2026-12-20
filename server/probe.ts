import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { address, publicIP } from "../shared/address.js";
import type { Config, Probe } from "../shared/model.js";
export class InputError extends Error {}
export const forbidden =
  "Дозволені лише публічні HTTP та HTTPS адреси зі стандартними портами.";
export async function resolveTarget(raw: string) {
  const u = address(raw);
  if (!u) throw new InputError(forbidden);
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const records = await lookup(host, { all: true });
  if (!records.length || records.some((r) => !publicIP(r.address)))
    throw new InputError(forbidden);
  return { u, host, ip: records.find((r) => r.family === 4) ?? records[0] };
}
export async function probe(m: Config): Promise<Probe> {
  const start = Date.now();
  const signal = AbortSignal.timeout(m.timeout_ms);
  async function visit(raw: string, hop = 0): Promise<number> {
    const { u, host, ip } = await resolveTarget(raw);
    signal.throwIfAborted();
    const result = await new Promise<{ code: number; location?: string }>(
      (resolve, reject) => {
        const transport = u.protocol === "https:" ? https : http;
        const req = transport.request(
          {
            hostname: ip.address,
            servername: host,
            headers: { Host: u.host, "User-Agent": "Pulse/1.0" },
            agent: false,
            signal,
            path: u.pathname + u.search,
            method: m.method,
            maxHeaderSize: 16384,
          },
          (r) => {
            resolve({ code: r.statusCode ?? 0, location: r.headers.location });
            r.destroy();
          },
        );
        req.on("error", reject);
        req.end();
      },
    );
    if (
      result.location &&
      [301, 302, 303, 307, 308].includes(result.code) &&
      m.expected_status !== result.code
    ) {
      if (hop >= 4) throw Error();
      return visit(new URL(result.location, u).href, hop + 1);
    }
    return result.code;
  }
  let code: number | null = null,
    error: string | null = null;
  try {
    code = await Promise.race([
      visit(m.url),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error()), { once: true }),
      ),
    ]);
    if (code !== m.expected_status) error = "HTTP " + code;
  } catch (e) {
    if (e instanceof InputError) throw e;
    error = signal.aborted ? "Час очікування вичерпано" : "Немає з’єднання";
  }
  return {
    status_code: code,
    latency_ms: Date.now() - start,
    ok: !error,
    error,
  };
}
export function transition(
  previous: number,
  result: Probe,
  threshold: number,
  latency: number | null,
) {
  const slow = result.ok && latency !== null && result.latency_ms > latency;
  const failures = result.ok && !slow ? 0 : previous + 1;
  return {
    state: slow ? "slow" : result.ok ? "up" : "down",
    failures,
    open: failures >= threshold,
    resolve: failures === 0,
    reason: slow ? "Висока затримка" : result.error,
  };
}
