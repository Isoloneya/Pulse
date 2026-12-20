import {
  Component,
  inject,
  viewChild,
  ElementRef,
  effect,
  input,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
} from "chart.js";
import { Store, average, format } from "../core/store";
import { samples } from "../core/demo";
import type { Check } from "../../../../../shared/model";
Chart.register(
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
);
@Component({
  selector: "pulse-graph",
  imports: [FormsModule],
  template: ` <section class="card graph">
    <div class="cardhead">
      <h2>Час відгуку</h2>
      <select [(ngModel)]="hours" aria-label="Період">
        <option [ngValue]="1">1 година</option>
        <option [ngValue]="6">6 годин</option>
        <option [ngValue]="24">24 години</option>
        <option [ngValue]="168">7 днів</option>
        <option [ngValue]="720">30 днів</option>
      </select>
    </div>
    @if (id()) {
      <div class="summary">
        Доступність <b>{{ uptime() }}</b> · Середній відгук
        <b>{{ latency() }}</b>
      </div>
    }
    <div class="canvas">
      <canvas #canvas aria-label="Графік затримки в мілісекундах"></canvas>
      @if (!count()) {
        <div class="overlay">
          {{ error() || "Немає перевірок за цей період" }}
        </div>
      }
    </div>
  </section>`,
})
export class Graph {
  s = inject(Store);
  canvas = viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  id = input("");
  hours = signal(24);
  count = signal(0);
  error = signal("");
  uptime = signal("—");
  latency = signal("—");
  constructor() {
    effect((clean) => {
      const el = this.canvas().nativeElement,
        hours = this.hours(),
        id = this.id(),
        ms = this.s.monitors(),
        dark = this.s.dark(),
        guest = this.s.guest();
      const chosen = ms.filter((m) =>
        id ? m.id === id : m.state !== "paused",
      );
      const incidents = this.s
        .incidents()
        .filter((i) => chosen.some((m) => m.id === i.monitor_id));
      let chart: Chart | undefined,
        dead = false;
      clean(() => {
        dead = true;
        chart?.destroy();
      });
      const load = async () => {
        const histories = await Promise.all(
          chosen.map((m) =>
            guest
              ? samples(ms.indexOf(m), hours)
              : this.s.call<Check[]>("history", { id: m.id, hours }),
          ),
        );
        if (dead) return;
        const values = histories.flat();
        this.error.set("");
        this.count.set(values.length);
        const samplesCount = values.reduce((n, v) => n + (v.samples ?? 1), 0);
        const successes = values.reduce(
          (n, v) => n + (v.successes ?? Number(v.ok)),
          0,
        );
        const latency = successes
          ? values.reduce(
              (n, v) => n + (v.total_latency ?? (v.ok ? v.latency_ms : 0)),
              0,
            ) / successes
          : null;
        this.latency.set(latency === null ? "—" : Math.round(latency) + " мс");
        this.uptime.set(
          format(samplesCount ? (successes * 100) / samplesCount : null),
        );
        if (!values.length) {
          this.uptime.set("—");
          return;
        }
        const buckets = new Map<number, Check[]>();
        const span = Math.max(60000, 20000 * hours);
        for (const v of values) {
          const t = Math.floor(Date.parse(v.checked_at) / span) * span;
          buckets.set(t, [...(buckets.get(t) ?? []), v]);
        }
        const times = [...buckets.keys()].sort((a, b) => a - b);
        const ctx = el.getContext("2d")!;
        const gradient = ctx.createLinearGradient(0, 0, 0, 205);
        gradient.addColorStop(0, "#7765ff47");
        gradient.addColorStop(1, "#7765ff02");
        const mark = times.map(
          (t) =>
            incidents.some(
              (i) =>
                Date.parse(i.started_at) >= t &&
                Date.parse(i.started_at) < t + span,
            ) || buckets.get(t)!.some((c) => !c.ok),
        );
        const color = dark ? "#aab0c6" : "#80879c";
        chart = new Chart(ctx, {
          type: "line",
          data: {
            labels: times.map((t) =>
              new Date(t).toLocaleString(
                "uk-UA",
                hours > 24
                  ? { day: "numeric", month: "short", hour: "2-digit" }
                  : { hour: "2-digit", minute: "2-digit" },
              ),
            ),
            datasets: [
              {
                data: times.map((t) =>
                  Math.round(
                    average(buckets.get(t)!.map((v) => v.latency_ms))!,
                  ),
                ),
                borderColor: "#7563f7",
                label: "Відгук, мс",
                pointRadius: mark.map((m) =>
                  m ? 4 : times.length === 1 ? 3 : 0,
                ),
                pointBackgroundColor: mark.map((m) =>
                  m ? "#f35c66" : "#7563f7",
                ),
                pointBorderWidth: 0,
                backgroundColor: gradient,
                tension: 0.32,
                fill: true,
                borderWidth: 2,
              },
            ],
          },
          options: {
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: "index" },
            plugins: {
              tooltip: {
                callbacks: {
                  afterLabel: (c) =>
                    mark[c.dataIndex] ? "Збій або інцидент" : "",
                },
              },
            },
            scales: {
              x: {
                border: { display: false },
                grid: { display: false },
                ticks: { color, maxTicksLimit: 6, maxRotation: 0 },
              },
              y: {
                beginAtZero: true,
                border: { display: false },
                grid: { color: dark ? "#323649" : "#edf0f6" },
                ticks: { color, maxTicksLimit: 5, callback: (n) => n + " мс" },
              },
            },
          },
        });
      };
      load().catch(() => {
        if (!dead) {
          this.error.set("Не вдалося завантажити графік");
          this.count.set(0);
        }
      });
    });
  }
}
