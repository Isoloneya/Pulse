import type { Row, Transaction } from "./db.js";
import type { Config, Probe } from "../shared/model.js";
import { probe, transition, forbidden } from "./probe.js";

export const channels = () => [
  ...(process.env.TELEGRAM_BOT_TOKEN ? ["telegram"] : []),
  ...(process.env.RESEND_API_KEY && process.env.ALERT_FROM ? ["email"] : []),
];

async function notify(n: Row) {
  const telegram = n.kind === "telegram";
  if (!channels().includes(n.kind)) return false;
  const url = telegram
    ? "https://api.telegram.org/bot" +
      process.env.TELEGRAM_BOT_TOKEN +
      "/sendMessage"
    : "https://api.resend.com/emails";
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (!telegram) headers.Authorization = "Bearer " + process.env.RESEND_API_KEY;
  const body = telegram
    ? {
        chat_id: n.target,
        text: n.message,
        link_preview_options: { is_disabled: true },
      }
    : {
        from: process.env.ALERT_FROM,
        to: [n.target],
        subject: "Інцидент Pulse",
        text: n.message,
      };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function runChecks(
  db: Transaction,
  test: (cfg: Config) => Promise<Probe> = probe,
) {
  const batch = await db(null, (q) =>
    q(`update monitors set lease=gen_random_uuid(),due_at=now()+interval '90 seconds'
 where id in (select id from monitors where due_at<=now() and state<>'paused' order by due_at limit 10 for update skip locked) returning *`),
  );
  await Promise.all(
    batch.map(async (m) => {
      const result = await test(m as Config).catch(() => ({
        ok: false,
        latency_ms: 0,
        error: forbidden,
        status_code: null,
      }));
      await db(null, async (q) => {
        const [current] = await q(
          "select failures from monitors where id=$1 and lease=$2 for update",
          [m.id, m.lease],
        );
        if (!current) return;
        const [rule] = await q(
          "select * from alert_rules where monitor_id=$1",
          [m.id],
        );
        const next = transition(
          current.failures,
          result,
          rule?.failures_in_row ?? 3,
          rule?.latency_ms ?? null,
        );
        await q(
          "insert into checks(monitor_id,status_code,latency_ms,ok,error) values($1,$2,$3,$4,$5)",
          [
            m.id,
            result.status_code,
            result.latency_ms,
            result.ok,
            result.error,
          ],
        );
        await q(
          "update monitors set state=$2,failures=$3,last_checked_at=now(),lease=null,due_at=now()+interval_sec*interval '1 second' where id=$1",
          [m.id, next.state, next.failures],
        );
        const [active] = await q(
          "select id from incidents where monitor_id=$1 and resolved_at is null",
          [m.id],
        );
        let event;
        if (next.resolve && active) {
          await q("update incidents set resolved_at=now() where id=$1", [
            active.id,
          ]);
          event = { id: active.id, text: "Сервіс відновлено" };
        } else if (active)
          await q("update incidents set failures=$2 where id=$1", [
            active.id,
            next.failures,
          ]);
        else if (next.open) {
          const [created] = await q(
            "insert into incidents(monitor_id,failures,reason) values($1,$2,$3) returning id",
            [m.id, next.failures, next.reason],
          );
          event = { id: created.id, text: next.reason };
        }
        if (event && rule)
          await q(
            "insert into notifications(incident_id,channel,message) values($1,$2,$3)",
            [event.id, rule.channel, "Pulse · " + m.name + " · " + event.text],
          );
      });
    }),
  );
  const jobs = await db(null, (q) =>
    q(`update notifications n set due_at=now()+interval '1 minute', attempts=attempts+1 from alert_channels c
 where c.id=n.channel and n.id in(select id from notifications where due_at<=now() limit 10 for update skip locked) returning n.*,c.kind,c.target`),
  );
  await Promise.all(
    jobs.map(async (n) => {
      const ok = await notify(n);
      const retry = !ok && n.attempts < 3;
      await db(null, (q) =>
        q(
          "update notifications set status=$2,due_at=case when $3 then now()+interval '1 minute'*attempts else null end where id=$1",
          [
            n.id,
            ok ? "надіслано" : retry ? "повторна спроба" : "помилка надсилання",
            retry,
          ],
        ),
      );
    }),
  );
}
