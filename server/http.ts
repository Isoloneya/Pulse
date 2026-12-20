import { createRealtime, rawSql } from "@neon/realtime/server";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Row, Transaction } from "./db.js";
import { check, operate, limit } from "./operations.js";
import { InputError } from "./probe.js";

type User = { id: string; email: string };
export type Authenticate = (
  a: string,
  b: Row,
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<User | null>;
const auth = ["register", "login", "logout", "forgot", "reset"];
export const neon: Authenticate = async (a, b, req, res) => {
  const base = process.env.NEON_AUTH_BASE_URL!;
  const key = "__Secure-neon-auth.session_token";
  const cookie = req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(key + "="));
  if (!cookie && !auth.includes(a)) return null;
  const origin = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.APP_URL;
  const payload: Record<string, [string, Row]> = {
    register: [
      "sign-up/email",
      {
        email: b.email,
        password: b.password,
        name: String(b.email).split("@")[0],
      },
    ],
    login: ["sign-in/email", { email: b.email, password: b.password }],
    logout: ["sign-out", {}],
    forgot: [
      "request-password-reset",
      { email: b.email, redirectTo: origin + "/reset" },
    ],
    reset: ["reset-password", { newPassword: b.password, token: b.token }],
  };
  const action = auth.includes(a) ? payload[a] : null;
  const r = await fetch(base + "/" + (action ? action[0] : "get-session"), {
    method: action ? "POST" : "GET",
    headers: {
      origin: new URL(base).origin,
      "Content-Type": "application/json",
      cookie: cookie ?? "",
    },
    body: action ? JSON.stringify(action[1]) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await r.json();
  if (!r.ok && a !== "logout") {
    if (!action && r.status === 401) return null;
    check(
      false,
      r.status === 429
        ? "Забагато спроб. Зачекайте хвилину."
        : a === "login"
          ? "Неправильна пошта або пароль."
          : a === "register"
            ? "Не вдалося зареєструватися. Перевірте пошту й пароль."
            : "Не вдалося виконати запит. Спробуйте пізніше.",
    );
  }
  const token = r.headers
    .getSetCookie()
    .find((c) => c.startsWith(key + "="))
    ?.split(";")[0];
  if (token || a === "logout")
    res.setHeader(
      "Set-Cookie",
      (a === "logout" ? key + "=" : token) +
        "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
        (a === "logout" ? 0 : 604800),
    );
  return data?.user ?? null;
};
export function handler(
  db: Transaction,
  authenticate: Authenticate,
  schedule: () => Promise<void>,
) {
  return async (req: IncomingMessage & { body?: any }, res: ServerResponse) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "private, no-store");
    const reply = (data: unknown, code = 200) => {
      res.statusCode = code;
      res.end(JSON.stringify(data));
    };
    try {
      check(
        req.method === "POST" &&
          req.headers["x-pulse"] === "1" &&
          req.headers["content-type"]?.startsWith("application/json"),
      );
      check(
        !req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host ||
          (!process.env.VERCEL &&
            new URL(req.headers.origin).hostname === "localhost"),
      );
      let body = req.body;
      if (body === undefined) {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          check(raw.length < 16384);
        }
        body = JSON.parse(raw);
      }
      check(JSON.stringify(body).length < 16384);
      const { action: a, ...b } = body;
      if (a === "status") {
        const [page] = await db(null, (q) =>
          q("select public_status($1) page", [b.slug]),
        );
        return reply(page.page);
      }
      if (auth.includes(a))
        await limit(
          db,
          "auth:" +
            String(
              req.headers["x-vercel-forwarded-for"] ?? req.socket.remoteAddress,
            ),
          20,
        );
      const user = await authenticate(a, b, req, res);
      if (auth.includes(a))
        return reply({ signedIn: !!user && a !== "logout" });
      if (!user && a === "snapshot") return reply(null);
      if (!user)
        return reply({ error: "Увійдіть у свій обліковий запис." }, 401);
      if (a === "live") {
        const secret = process.env.NEON_REALTIME_SECRET,
          url = process.env.NEON_REALTIME_URL;
        if (!secret || !url) return reply(null);
        const realtime = createRealtime({
          secret,
          db: new URL(process.env.DATABASE_URL!).pathname.slice(1),
        });
        const query = rawSql(
          "select revision from pulse.revisions where owner_id=$1",
          [user.id],
        );
        return reply({ url, sealed: await realtime.seal({ query }) });
      }
      const result = await operate(db, user, a, b);
      if (["save", "pause", "delete"].includes(a)) {
        try {
          await schedule();
        } catch {
          return reply({
            ...result,
            warning: "Зміни збережено. Планувальник тимчасово недоступний.",
          });
        }
      }
      return reply(result);
    } catch (error) {
      const e = error as Error & { code?: string };
      if (e instanceof InputError) return reply({ error: e.message }, 400);
      if (e.message === "monitor_limit")
        return reply({ error: "Доступно до 10 моніторів." }, 400);
      if (e.code === "23505")
        return reply(
          { error: "Така адреса сторінки або правило для сервісу вже існує." },
          409,
        );
      if (e.code?.startsWith("23") || e.code?.startsWith("22"))
        return reply({ error: "Перевірте заповнені поля." }, 400);
      console.error(e.name, e.code);
      return reply(
        { error: "Сервіс тимчасово недоступний. Спробуйте знову." },
        503,
      );
    }
  };
}
