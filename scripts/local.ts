import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { scope, type Query, type Transaction } from "../server/db.js";
import type { Authenticate } from "../server/http.js";
import { scryptSync, randomUUID } from "node:crypto";
import { check } from "../server/operations.js";
export async function local(path?: string) {
  const pg = new PGlite(path);
  await pg.exec(
    "create table if not exists migrations(version text primary key);create table if not exists accounts(id text primary key,email text unique,hash text,token text)",
  );
  for (const version of (await readdir("db/migrations")).sort()) {
    if (
      (await pg.query("select 1 from migrations where version=$1", [version]))
        .rows.length
    )
      continue;
    await pg.exec(await readFile("db/migrations/" + version, "utf8"));
    await pg.query("insert into migrations values($1)", [version]);
  }
  const db: Transaction = (owner, fn) =>
    pg.transaction(async (t) => {
      const q: Query = async (s, v) =>
        (await t.query<Record<string, any>>(s, v)).rows;
      await scope(q, owner);
      return fn(q);
    });
  const auth: Authenticate = async (a, b, req, res) => {
    const session = req.headers.cookie?.match(/pulse=([\w-]+)/)?.[1];
    if (a === "forgot" || a === "reset")
      throw new (await import("../server/probe.js")).InputError(
        "Відновлення поштою доступне в Neon Auth.",
      );
    if (a === "logout") {
      await pg.query("update accounts set token=null where token=$1", [
        session,
      ]);
      res.setHeader("Set-Cookie", "pulse=; Path=/; Max-Age=0");
      return null;
    }
    if (a === "register" || a === "login") {
      check(/^.+@.+\..+$/.test(b.email) && b.password.length >= 8);
      const id = randomUUID(),
        token = randomUUID();
      if (a === "register")
        await pg.query("insert into accounts values($1,$2,$3,null)", [
          id,
          b.email,
          scryptSync(b.password, id, 64).toString("hex"),
        ]);
      const [u] = await db(null, (q) =>
        q("select * from public.accounts where email=$1", [b.email]),
      );
      check(
        u && u.hash === scryptSync(b.password, u.id, 64).toString("hex"),
        "Неправильна пошта або пароль.",
      );
      await pg.query("update accounts set token=$1 where id=$2", [token, u.id]);
      res.setHeader(
        "Set-Cookie",
        "pulse=" + token + "; HttpOnly; SameSite=Lax; Path=/",
      );
      return { id: u.id, email: u.email };
    }
    return (
      (
        await pg.query<{ id: string; email: string }>(
          "select id,email from accounts where token=$1",
          [session],
        )
      ).rows[0] ?? null
    );
  };
  return { pg, db, auth };
}
