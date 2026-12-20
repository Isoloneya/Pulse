import { test } from "node:test";
import assert from "node:assert/strict";
import { local } from "../scripts/local.js";
import { address } from "../shared/address.js";
import { transition } from "../server/probe.js";
import { operate } from "../server/operations.js";
import { runChecks } from "../server/worker.js";
const fail = {
  ok: false,
  latency_ms: 120,
  status_code: 503,
  error: "HTTP 503",
};
const ok = { ok: true, latency_ms: 120, status_code: 200, error: null };
test("Відхиляє локальні та службові адреси", () => {
  for (const h of [
    "127.0.0.1",
    "localhost",
    "[::1]",
    "10.11.12.13",
    "169.254.169.254",
    "[::ffff:10.0.0.1]",
    "0177.1",
    "foo.local",
    "172.17.0.1",
    "192.168.1.1",
    "100.64.0.1",
    "168.63.129.16",
    "[fc00::1]",
    "example.org:8080",
  ])
    assert.equal(address("http://" + h), null, h);
  assert.ok(address("https://example.com"));
  assert.equal(address("file:///etc/hosts"), null);
});
test("Поріг інциденту та відновлення", () => {
  assert.equal(transition(1, fail, 3, null).open, false);
  assert.equal(transition(2, fail, 3, null).open, true);
  assert.equal(transition(2, ok, 3, 100).state, "slow");
  assert.equal(transition(4, ok, 3, null).resolve, true);
});
test("Повний цикл з RLS, інцидентом, сповіщенням і публікацією", async () => {
  const { db, pg } = await local();
  try {
    const user = { id: "alice", email: "alice@example.com" };
    const call = (action: string, data: Record<string, any> = {}) =>
      operate(db, user, action, data) as Promise<any>;
    const [{ id }] = await db(user.id, (q) =>
      q(
        "insert into monitors(name,url,method,expected_status,interval_sec,timeout_ms) values('Сайт','https://example.com','GET',200,60,1000) returning id",
      ),
    );
    await assert.rejects(
      db(user.id, (q) => q("update monitors set interval_sec=59")),
    );
    await assert.rejects(db(user.id, (q) => q("delete from checks")));
    await call("layout", { layout: ["monitors"] });
    await call("rule", {
      monitor_id: id,
      failures_in_row: 2,
      latency_ms: null,
      target: user.email,
      kind: "email",
    });
    await call("page", {
      title: "Стан",
      slug: "public",
      monitors: [id],
      published: true,
    });
    const tick = async (success = false) => {
      await db(null, (q) => q("update monitors set due_at=now()"));
      await runChecks(db, async () => (success ? ok : fail));
    };
    await tick();
    assert.equal((await call("snapshot")).incidents.length, 0);
    await tick();
    await tick();
    const data = await call("snapshot");
    assert.equal(data.incidents.length, 1);
    assert.equal(data.incidents[0].failures, 3);
    assert.ok(data.incidents[0].delivery);
    assert.equal(data.monitors[0].history.length, 3);
    assert.equal(data.monitors[0].bars.length, 48);
    assert.deepEqual(data.layout, ["monitors"]);
    assert.ok((await call("history", { id, hours: 1 })).length);
    const hidden = (await operate(
      db,
      { id: "bob", email: "b@example.com" },
      "snapshot",
      {},
    )) as any;
    for (const k of ["incidents", "pages", "monitors", "rules"])
      assert.deepEqual(hidden[k], []);
    assert.deepEqual(await db("bob", (q) => q("select * from checks")), []);
    const page = async () =>
      (await db(null, (q) => q("select public_status('public') as data")))[0]
        .data;
    assert.deepEqual(Object.keys((await page()).services[0]).sort(), [
      "bars",
      "name",
      "state",
      "uptime",
    ]);
    await tick(true);
    const resolved = await call("snapshot");
    assert.ok(resolved.incidents[0].resolved_at);
    assert.equal(resolved.monitors[0].uptime, 25);
    await call("page", { ...data.pages[0], published: false });
    assert.equal(await page(), null);
    await call("delete", { id });
    assert.equal((await call("snapshot")).incidents.length, 0);
  } finally {
    await pg.close();
  }
});
