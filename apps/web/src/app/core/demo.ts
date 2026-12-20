import type { Snapshot, Check, Monitor } from "../../../../../shared/model";
const now = Date.now();
export const ago = (minutes: number) =>
  new Date(now - minutes * 60000).toISOString();
export function samples(i: number, hours = 24): Check[] {
  return Array.from({ length: 144 }, (_, j) => {
    const min = (j * hours * 60) / 144;
    const fail =
      (i === 3 && min < 18) ||
      (i === 1 && min >= 210 && min < 222) ||
      (i === 4 && min >= 882 && min < 889);
    return {
      checked_at: ago(min + i / 12),
      ok: !fail,
      status_code: fail ? 503 : 200,
      error: fail ? "HTTP 503" : null,
      latency_ms: fail
        ? 503
        : Math.round(
            [184, 125, 245, 309, 164, 201][i] +
              (j
                ? Math.sin(j * 0.43) * 21 +
                  Math.sin(j * 0.79 + i) * 19 +
                  Math.cos(j * 1.29) * 12 +
                  Math.pow(Math.max(0, Math.sin(j * 0.23)), 18) * 105
                : 0),
          ),
    };
  });
}
export function demo(): Snapshot {
  const monitors: Monitor[] = [
    "Основний сайт",
    "API сервіс",
    "База даних",
    "Платіжний шлюз",
    "Сховище файлів",
    "Документація",
  ].map((name, i) => {
    const history = samples(i);
    return {
      id: "demo" + i,
      name,
      url:
        "https://" +
        [
          "pulse.ua",
          "api.pulse.ua/health",
          "db.pulse.ua",
          "pay.pulse.ua",
          "cdn.pulse.ua",
          "docs.pulse.ua",
        ][i],
      state: i === 3 ? "down" : "up",
      method: "GET",
      expected_status: 200,
      interval_sec: 60,
      timeout_ms: 5000,
      history,
      last_checked_at: history[0].checked_at,
      uptime: [100, 99.17, 100, 98.75, 99.51, 100][i],
      bars: Array.from({ length: 48 }, (_, k) =>
        i === 3 && k === 47
          ? 0
          : i === 1 && k === 40
            ? 46
            : i === 4 && k === 18
              ? 75
              : 100,
      ),
    };
  });
  return {
    monitors,
    layout: null,
    channels: [],
    email: "",
    rules: [],
    pages: [
      {
        id: "1",
        slug: "pulse-demo",
        title: "Сервіси Pulse",
        published: true,
        monitors: monitors.map((m) => m.id),
      },
    ],
    incidents: [3, 1, 4].map((i, j) => ({
      id: "" + i,
      monitor_id: "demo" + i,
      started_at: ago([18, 222, 889][j]),
      resolved_at: j ? ago([0, 210, 882][j]) : null,
      failures: [18, 12, 7][j],
      reason: ["HTTP 503", "Час очікування вичерпано", "HTTP 502"][j],
      delivery: null,
    })),
  };
}
