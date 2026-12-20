import {
  Component,
  inject,
  input,
  signal,
  computed,
  HostListener,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { LucideDynamicIcon } from "@lucide/angular";
import { FormsModule } from "@angular/forms";
import { Store, format, statusText, dateTime } from "../../core/store";
import { Badge, Bars } from "../../shared/ui";
import type { Monitor } from "../../../../../../shared/model";
@Component({
  selector: "monitor-list",
  imports: [FormsModule, RouterLink, LucideDynamicIcon, Badge, Bars],
  template: ` @if (!compact()) {
      <div class="title">
        <h1>Монітори</h1>
        <a class="button primary" routerLink="/monitors/new"
          ><svg lucideIcon="plus"></svg>Додати монітор</a
        >
      </div>
    }
    <section class="card">
      <div class="cardhead">
        @if (compact()) {
          <h2>
            Монітори <small>{{ s.monitors().length }}</small>
          </h2>
          <a class="link" routerLink="/monitors"
            >Усі монітори <svg lucideIcon="arrow-right"></svg
          ></a>
        } @else {
          <label class="search"
            ><svg lucideIcon="search"></svg
            ><input placeholder="Пошук моніторів" [(ngModel)]="query"
          /></label>
          <select [(ngModel)]="state" aria-label="Фільтр за станом">
            <option value="">Усі стани</option>
            @for (key of states; track key) {
              <option [value]="key">{{ labels[key] }}</option>
            }
          </select>
        }
      </div>
      @if (rows().length) {
        <div class="mon labels">
          <span>Назва</span><span>Стан</span><span>Доступність · 24 год</span
          ><span>Відгук</span><span>Остання перевірка</span>
        </div>
        @for (m of rows(); track m.id; let i = $index) {
          <div class="mon row">
            <a class="identity" [routerLink]="['/monitors', m.id]"
              ><i [class]="'tile c' + (s.monitors().indexOf(m) % 6)"
                ><svg [lucideIcon]="symbols[s.monitors().indexOf(m) % 6]"></svg
              ></i>
              <div>
                <b>{{ m.name }}</b
                ><small>{{
                  m.url.replace("https://", "").replace("http://", "")
                }}</small>
              </div></a
            >
            <pulse-badge [state]="m.state" />
            <div class="availability">
              <pulse-bars [bars]="m.bars" /><span>{{ format(m.uptime) }}</span>
            </div>
            <span class="latency">{{
              m.history[0]?.ok ? m.history[0].latency_ms + " мс" : "—"
            }}</span>
            <span
              class="last"
              [title]="m.last_checked_at ? date(m.last_checked_at) : ''"
              >{{ relative(m) }}</span
            >
            <div class="actions" (click)="$event.stopPropagation()">
              <button
                class="plain"
                (click)="menu.set(menu() === m.id ? '' : m.id)"
                [attr.aria-label]="'Дії з ' + m.name"
              >
                <svg lucideIcon="ellipsis"></svg>
              </button>
              @if (menu() === m.id) {
                <div class="popup">
                  <a [routerLink]="['/monitors', m.id]"
                    ><svg lucideIcon="chart-spline"></svg>Деталі</a
                  >
                  <a [routerLink]="['/monitors', m.id, 'edit']"
                    ><svg lucideIcon="pencil"></svg>Редагувати</a
                  >
                  <button (click)="change('pause', m)">
                    <svg
                      [lucideIcon]="m.state === 'paused' ? 'play' : 'pause'"
                    ></svg
                    >{{ m.state === "paused" ? "Відновити" : "Призупинити" }}
                  </button>
                  <button class="danger" (click)="change('delete', m)">
                    <svg lucideIcon="trash-2"></svg>Видалити
                  </button>
                </div>
              }
            </div>
          </div>
        }
      } @else {
        <div class="empty">
          @if (s.monitors().length) {
            Нічого не знайдено
          } @else {
            <svg lucideIcon="monitor"></svg>
            <h3>Ще немає моніторів</h3>
            <a class="link" routerLink="/monitors/new">Додати перший сервіс</a>
          }
        </div>
      }
    </section>`,
})
export class List {
  compact = input(false);
  s = inject(Store);
  query = signal("");
  state = signal("");
  menu = signal("");
  states = Object.keys(statusText) as (keyof typeof statusText)[];
  labels = statusText;
  format = format;
  date = dateTime;
  symbols = [
    "globe",
    "braces",
    "database",
    "credit-card",
    "cloud",
    "book-open",
  ];
  rows = computed(() =>
    this.s
      .monitors()
      .filter(
        (m) =>
          (!this.state() || m.state === this.state()) &&
          (m.name + " " + m.url)
            .toLowerCase()
            .includes(this.query().trim().toLowerCase()),
      ),
  );
  relative(m: Monitor) {
    if (!m.last_checked_at) return "—";
    const n = Math.max(
      1,
      Math.floor((Date.now() - Date.parse(m.last_checked_at)) / 1000),
    );
    return (
      (n < 60
        ? n + " с"
        : n < 3600
          ? Math.floor(n / 60) + " хв"
          : Math.floor(n / 3600) + " год") + " тому"
    );
  }
  @HostListener("document:click")
  @HostListener("document:keydown.escape")
  close() {
    this.menu.set("");
  }
  async change(a: string, m: Monitor) {
    this.close();
    if (
      a === "delete" &&
      !confirm("Видалити «" + m.name + "» та всю історію перевірок?")
    )
      return;
    try {
      await this.s.mutate(a, { id: m.id });
    } catch (e) {
      this.s.toast((e as Error).message);
    }
  }
}
