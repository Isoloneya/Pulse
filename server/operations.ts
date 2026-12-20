import { address } from "../shared/address.js";
import { slugPattern, widgetKeys, type Config } from "../shared/model.js";
import { probe, InputError, forbidden } from "./probe.js";
import type { Transaction, Row, Query } from "./db.js";
import { channels } from "./worker.js";
export function check(
  value: unknown,
  msg = "Перевірте заповнені поля.",
): asserts value {
  if (!value) throw new InputError(msg);
}
function number(n: number, min: number, max: number) {
  return Number.isInteger(n) && n >= min && n <= max;
}
function name(s: string) {
  return typeof s === "string" && s.trim().length >= 2 && s.trim().length <= 60;
}
function config(m: Config) {
  check(address(m.url), forbidden);
  check(
    ["HEAD", "GET"].includes(m.method) &&
      number(m.interval_sec, 60, 86400) &&
      number(m.timeout_ms, 500, 30000) &&
      number(m.expected_status, 100, 599),
  );
}
export async function limit(db: Transaction, key: string, max: number) {
  const [r] = await db(null, (q) =>
    q(
      `insert into throttle(key,expires) values($1,now()+interval '1 minute')
 on conflict(key) do update set hits=case when throttle.expires<now() then 1 else throttle.hits+1 end,
 expires=case when throttle.expires<now() then excluded.expires else throttle.expires end returning hits`,
      [key],
    ),
  );
  check(r.hits <= max, "Забагато запитів. Спробуйте за хвилину.");
}
async function snapshot(q: Query, email: string) {
  const [data] = await q(`select
 (select jsonb_agg(jsonb_build_object('id',id,'name',name,'url',url,'method',method,'expected_status',expected_status,'interval_sec',interval_sec,
 'timeout_ms',timeout_ms,'state',state,'last_checked_at',last_checked_at,'uptime',uptime_summary(id,now()-interval '1 day',now()),'bars',bars(id,'30 minutes'),
 'history',coalesce((select jsonb_agg(h order by h.checked_at desc) from (select checked_at,latency_ms,ok,error,status_code from checks where monitor_id=m.id order by checked_at desc limit 30)h),'[]')) order by created_at) from monitors m) monitors,
 (select jsonb_agg(i order by started_at desc) from (select *, (select status from notifications where incident_id=incidents.id order by created_at desc limit 1) delivery from incidents order by started_at desc limit 200)i) incidents,
 (select jsonb_agg(p) from (select id,title,slug,published,coalesce((select jsonb_agg(monitor_id) from status_page_monitors where status_page_id=status_pages.id),'[]') monitors from status_pages)p) pages,
 (select jsonb_agg(r) from (select a.id,monitor_id,kind,target,failures_in_row,latency_ms from alert_rules a join alert_channels c on a.channel=c.id) r) rules,
 (select layout from dashboards) layout`);
  return {
    ...data,
    monitors: data.monitors ?? [],
    incidents: data.incidents ?? [],
    pages: data.pages ?? [],
    rules: data.rules ?? [],
    email,
    channels: channels(),
  };
}
export async function operate(
  db: Transaction,
  user: { id: string; email: string },
  a: string,
  b: Row,
) {
  if (a === "test" || a === "save") {
    config(b as Config);
    if (a === "save") check(name(b.name));
    await limit(db, user.id, 10);
    const result = await probe(b as Config);
    if (a === "test") return result;
  }
  return db(user.id, async (q) => {
    const id = b.id;
    if (a === "snapshot") return snapshot(q, user.email);
    if (a === "history") {
      check([1, 6, 24, 168, 720].includes(b.hours));
      return q(
        `select max(checked_at) checked_at,round(avg(latency_ms))::int latency_ms,bool_and(ok) ok,
 count(*)::int samples,count(*) filter(where ok)::int successes,coalesce(sum(latency_ms) filter(where ok),0)::float8 total_latency,
 min(status_code) status_code,max(error) error from checks where monitor_id=$1 and checked_at>=now()-$2::int*interval '1 hour'
 group by floor(extract(epoch from checked_at)/greatest(60,$2::int*20)) order by 1 desc`,
        [id, b.hours],
      );
    }
    if (a === "layout") {
      check(
        Array.isArray(b.layout) &&
          b.layout.every((k: string) => widgetKeys.includes(k)) &&
          new Set(b.layout).size === b.layout.length,
      );
      await q(
        "insert into dashboards(layout) values($1) on conflict(owner_id) do update set layout=excluded.layout",
        [JSON.stringify(b.layout)],
      );
    } else if (a === "save") {
      const values = [
        b.name.trim(),
        new URL(b.url).href,
        b.method,
        b.interval_sec,
        b.expected_status,
        b.timeout_ms,
      ];
      const [row] = id
        ? await q(
            `update monitors set name=$1,url=$2,method=$3,interval_sec=$4,expected_status=$5,timeout_ms=$6,lease=null,due_at=now(),
 state=case when state='paused' then state else 'pending' end,failures=0 where id=$7 returning id`,
            [...values, id],
          )
        : await q(
            "insert into monitors(name,url,method,interval_sec,expected_status,timeout_ms) values($1,$2,$3,$4,$5,$6) returning id",
            values,
          );
      check(row);
      return row;
    } else if (a === "pause") {
      await q(
        "update monitors set state=case when state='paused' then 'pending' else 'paused' end,lease=null,due_at=now(),failures=0 where id=$1",
        [id],
      );
    } else if (a === "delete") {
      await q(
        "delete from alert_channels where id in (select channel from alert_rules where monitor_id=$1)",
        [id],
      );
      await q("delete from monitors where id=$1", [id]);
    } else if (a === "page") {
      check(
        b.slug !== "pulse-demo" &&
          name(b.title) &&
          slugPattern.test(b.slug) &&
          b.slug.length <= 60 &&
          Array.isArray(b.monitors) &&
          b.monitors.length &&
          b.monitors.length <= 10,
      );
      const v = [b.title.trim(), b.slug, b.published];
      const [row] = id
        ? await q(
            "update status_pages set title=$1,slug=$2,published=$3 where id=$4 returning id",
            [...v, id],
          )
        : await q(
            "insert into status_pages(title,slug,published) values($1,$2,$3) returning id",
            v,
          );
      check(row);
      await q("delete from status_page_monitors where status_page_id=$1", [
        row.id,
      ]);
      for (const monitor of b.monitors)
        await q(
          "insert into status_page_monitors values(pulse.owner(),$1,$2)",
          [row.id, monitor],
        );
    } else if (a === "deletePage")
      await q("delete from status_pages where id=$1", [id]);
    else if (a === "rule") {
      check(
        number(b.failures_in_row, 1, 20) &&
          (b.latency_ms == null || number(b.latency_ms, 1, 30000)),
      );
      check(
        b.kind === "email"
          ? b.target === user.email
          : b.kind === "telegram" && /^-?\d{5,18}$/.test(b.target),
        "Перевірте адресу каналу.",
      );
      const [channel] = id
        ? await q(
            "update alert_channels set kind=$1,target=$2 where id=(select channel from alert_rules where id=$3) returning id",
            [b.kind, b.target, id],
          )
        : await q(
            "insert into alert_channels(kind,target) values($1,$2) returning id",
            [b.kind, b.target],
          );
      check(channel);
      const v = [b.monitor_id, b.failures_in_row, b.latency_ms, channel.id];
      if (id)
        await q(
          "update alert_rules set monitor_id=$1,failures_in_row=$2,latency_ms=$3 where channel=$4",
          v,
        );
      else
        await q(
          "insert into alert_rules(monitor_id,failures_in_row,latency_ms,channel) values($1,$2,$3,$4)",
          v,
        );
    } else if (a === "deleteRule")
      await q(
        "delete from alert_channels where id=(select channel from alert_rules where id=$1)",
        [id],
      );
    else throw new InputError("Невідома дія.");
    return { ok: true };
  });
}
