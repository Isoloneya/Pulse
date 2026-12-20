import { Component, inject, signal, computed } from "@angular/core";
import { RouterLink } from "@angular/router";
import {
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
  CdkDragDrop,
} from "@angular/cdk/drag-drop";
import { LucideDynamicIcon } from "@lucide/angular";
import { List } from "../monitors/list";
import { Incidents } from "../incidents/incidents";
import { Graph } from "../../shared/graph";
import { Store, average, format } from "../../core/store";
import { widgetKeys } from "../../../../../../shared/model";
@Component({
  imports: [
    RouterLink,
    LucideDynamicIcon,
    List,
    Graph,
    Incidents,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
  ],
  template: ` <div class="title">
      <div class="line">
        <h1>Огляд</h1>
        @if (s.connected()) {
          <span class="live"
            ><i></i
            >{{
              s.guest()
                ? "Деморежим"
                : s.live() === "live"
                  ? "Наживо"
                  : s.live() === "fallback"
                    ? "Оновлення кожні 15 с"
                    : "Підключення…"
            }}</span
          >
        }
      </div>
      <div class="line">
        <button
          (click)="editing.set(!editing())"
          [class.selected]="editing()"
          aria-label="Налаштувати панель"
        >
          <svg lucideIcon="sliders-horizontal"></svg
          ><span class="desktop">{{
            editing() ? "Готово" : "Налаштувати"
          }}</span>
        </button>
        <a routerLink="/monitors/new" class="button primary"
          ><svg lucideIcon="plus"></svg>Додати монітор</a
        >
      </div>
    </div>
    @if (editing()) {
      <div
        class="card configure"
        cdkDropList
        (cdkDropListDropped)="move($event)"
      >
        <h2>Віджети панелі</h2>
        @for (key of s.layout(); track key) {
          <div class="line" cdkDrag>
            <button class="plain" cdkDragHandle aria-label="Перетягнути">
              <svg lucideIcon="grip-vertical"></svg></button
            >{{ labels[key]
            }}<button
              class="plain end"
              (click)="save(without(key))"
              aria-label="Прибрати"
            >
              <svg lucideIcon="x"></svg>
            </button>
          </div>
        }
        @for (key of all; track key) {
          @if (!s.layout().includes(key)) {
            <button (click)="save(s.layout().concat(key))">
              <svg lucideIcon="plus"></svg>{{ labels[key] }}
            </button>
          }
        }
      </div>
    }
    <div class="widgets">
      @for (key of s.layout(); track key) {
        @switch (key) {
          @case ("metrics") {
            <div class="metrics">
              @for (stat of stats(); track stat.name; let i = $index) {
                <section [class]="'card metric c' + colors[i]">
                  <div class="line">
                    <i class="tile"><svg [lucideIcon]="stat.icon"></svg></i
                    >{{ stat.name }}
                  </div>
                  <strong
                    >{{ stat.value }} <small>{{ stat.unit }}</small></strong
                  >
                  @if (stat.points) {
                    <svg
                      class="spark"
                      viewBox="0 0 110 42"
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <linearGradient
                          [id]="'f' + i"
                          x1="0"
                          x2="0"
                          y1="0"
                          y2="1"
                        >
                          <stop stop-color="currentColor" stop-opacity=".21" />
                          <stop
                            offset="100%"
                            stop-color="currentColor"
                            stop-opacity="0"
                          />
                        </linearGradient>
                      </defs>
                      <path
                        [attr.d]="stat.points + ' L110 42 H0Z'"
                        [attr.fill]="'url(#f' + i + ')'"
                      />
                      <path
                        [attr.d]="stat.points"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linejoin="round"
                        stroke-linecap="round"
                      />
                    </svg>
                  }
                </section>
              }
            </div>
          }
          @case ("monitors") {
            <monitor-list [compact]="true" />
          }
          @case ("chart") {
            <pulse-graph />
          }
          @case ("incidents") {
            <incident-list [compact]="true" />
          }
        }
      }
    </div>
    @if (!s.layout().length) {
      <button (click)="editing.set(true)">Додати віджети</button>
    }`,
})
export class Dashboard {
  s = inject(Store);
  editing = signal(false);
  all = widgetKeys;
  labels: Record<string, string> = {
    metrics: "Зведення",
    monitors: "Монітори",
    chart: "Час відгуку",
    incidents: "Інциденти",
  };
  colors = [1, 5, 0, 6];
  stats = computed(() => {
    const ms = this.s.monitors();
    const uptime = average(
      ms.flatMap((m) => (m.uptime === null ? [] : [m.uptime])),
    );
    const latency = average(
      ms.flatMap((m) => (m.history[0]?.ok ? [m.history[0].latency_ms] : [])),
    );
    const recent = ms.flatMap((m) => m.history);
    const spark = (index: number) => {
      if (!recent.length) return "";
      const points = this.s.guest()
        ? [
            [
              25, 25, 24, 24, 18, 20, 20, 28, 26, 16, 15, 18, 14, 15, 11, 11,
              16, 16, 12, 14, 6, 7,
            ],
            [
              16, 17, 12, 14, 14, 23, 19, 21, 10, 14, 10, 11, 6, 12, 13, 11, 18,
              14, 16, 9, 9, 4,
            ],
            [
              29, 26, 27, 19, 20, 12, 18, 19, 25, 16, 21, 9, 16, 20, 12, 15, 8,
              18, 16, 18, 11, 14,
            ],
            [
              28, 28, 28, 28, 28, 14, 14, 28, 28, 28, 28, 28, 28, 28, 21, 21,
              28, 28, 28, 8, 8, 8,
            ],
          ][index]
        : Array.from({ length: 22 }, (_, j) =>
            ms.flatMap((m) => (m.history[21 - j] ? [m.history[21 - j]] : [])),
          ).map((h) =>
            index === 0
              ? 30 - (20 * h.filter((c) => c.ok).length) / ms.length
              : index === 1
                ? 28 - (average(h.map((c) => +c.ok)) ?? 0) * 18
                : index === 2
                  ? 30 -
                    Math.min(
                      26,
                      (average(h.map((c) => c.latency_ms)) ?? 0) / 25,
                    )
                  : 30 - (20 * h.filter((c) => !c.ok).length) / ms.length,
          );
      return points
        .map((y, j) => (j ? "L" : "M") + (110 * j) / 21 + "," + y)
        .join(" ");
    };
    return [
      {
        name: "Активні монітори",
        icon: "monitor",
        value: ms.filter((m) => m.state !== "paused").length,
        unit: "/ " + ms.length,
      },
      {
        name: "Доступність",
        icon: "activity",
        value: format(uptime).replace("%", ""),
        unit: uptime === null ? "" : "%",
      },
      {
        name: "Час відгуку",
        icon: "timer",
        value: latency === null ? "—" : Math.round(latency),
        unit: "мс",
      },
      {
        name: "Відкриті інциденти",
        icon: "triangle-alert",
        value: this.s.active(),
        unit: "",
      },
    ].map((v, i) => ({ ...v, points: spark(i) }));
  });
  without(key: string) {
    return this.s.layout().filter((k) => k !== key);
  }
  move(event: CdkDragDrop<unknown>) {
    const layout = [...this.s.layout()];
    moveItemInArray(layout, event.previousIndex, event.currentIndex);
    this.save(layout);
  }
  async save(layout: string[]) {
    try {
      await this.s.mutate("layout", { layout });
    } catch (e) {
      this.s.toast((e as Error).message);
    }
  }
}
