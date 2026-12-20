import { send } from "@vercel/queue";
import { transaction } from "./db.js";
import { runChecks } from "./worker.js";
export async function schedule(completed?: string) {
  await transaction(null, async (q) => {
    const [s] = await q(
      `select *,wake_at>now()-interval '2 minutes' as fresh from scheduler for update`,
    );
    const [next] =
      await q(`select min(t) as next_at,greatest(0,ceil(extract(epoch from min(t)-now())))::int as delay from
 (select min(due_at) t from monitors where state<>'paused' union all select min(due_at) from notifications) x`);
    if (
      !next.next_at ||
      (s.fresh && s.token !== completed && s.wake_at <= next.next_at)
    )
      return;
    const token = crypto.randomUUID();
    await send(
      "pulse-checks",
      { token },
      { delaySeconds: Math.max(1, next.delay) },
    );
    await q("update scheduler set token=$1,wake_at=$2", [token, next.next_at]);
  });
}
export async function tick(message: unknown) {
  const token = (message as { token?: string })?.token;
  if (
    !token ||
    !(await transaction(
      null,
      async (q) =>
        (await q("select id from scheduler where token=$1", [token])).length,
    ))
  )
    return;
  await runChecks(transaction);
  await schedule(token);
}
