import { afterNextRender, Component, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink, Router } from "@angular/router";
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators as V,
} from "@angular/forms";
import { LucideDynamicIcon } from "@lucide/angular";
import { address } from "../../../../../../shared/address";
import type { Probe } from "../../../../../../shared/model";
import { Store, dateTime } from "../../core/store";
import { Badge } from "../../shared/ui";
import { Graph } from "../../shared/graph";
import { Incidents } from "../incidents/incidents";
export const validName = [
  V.required,
  V.minLength(2),
  V.maxLength(60),
  V.pattern(/.*\S.*\S.*/),
];
export const range = (min: number, max: number) => [
  V.required,
  V.min(min),
  V.max(max),
  V.pattern(/^\d+$/),
];
@Component({
  imports: [RouterLink, ReactiveFormsModule, LucideDynamicIcon],
  template: ` <a class="back" routerLink="/monitors"
      ><svg lucideIcon="arrow-left"></svg>Монітори</a
    >
    <h1>{{ id ? "Редагувати монітор" : "Новий монітор" }}</h1>
    <form
      class="card form"
      [formGroup]="form"
      (ngSubmit)="submit(false)"
      style="visibility: hidden"
      inert
      [style.visibility]="ready() ? 'visible' : 'hidden'"
      [attr.inert]="ready() ? null : ''"
    >
      <label
        >Назва<input formControlName="name" placeholder="Основний сайт" />
        @if (c.name.touched && c.name.invalid) {
          <em>Від 2 до 60 символів</em>
        }
      </label>
      <label
        >Адреса<input
          formControlName="url"
          type="url"
          placeholder="https://example.org"
        />
        @if (c.url.touched && c.url.invalid) {
          <em
            >Вкажіть публічну адресу HTTP або HTTPS без нестандартного
            порту.</em
          >
        }
      </label>
      <div class="pair">
        <label
          >Метод<select formControlName="method">
            <option>GET</option>
            <option>HEAD</option>
          </select></label
        >
        <label
          >Очікуваний код<input
            type="number"
            formControlName="expected_status"
          />
          @if (c.expected_status.invalid) {
            <em>Ціле число від 100 до 599</em>
          }
        </label>
      </div>
      <div class="pair">
        <label
          >Інтервал, с<input type="number" formControlName="interval_sec" />
          @if (c.interval_sec.invalid) {
            <em>Від 60 до 86 400 секунд</em>
          }
        </label>
        <label
          >Час очікування, мс<input
            type="number"
            formControlName="timeout_ms"
          />
          @if (c.timeout_ms.invalid) {
            <em>Від 500 до 30 000 мс</em>
          }
        </label>
      </div>
      @if (c.interval_sec.value < 1200) {
        <small
          >Часті перевірки швидше витрачають безкоштовну квоту бази
          даних.</small
        >
      }
      @if (result(); as r) {
        <div [class]="r.ok ? 'success' : 'warning'">
          {{ r.ok ? "Доступний · HTTP " + r.status_code : r.error }} ·
          {{ r.latency_ms }} мс
        </div>
      }
      @if (error()) {
        <em>{{ error() }}</em>
      }
      @if (s.guest()) {
        <div class="warning">
          Для перевірки й збереження сервісу
          <a routerLink="/login">увійдіть</a> або
          <a routerLink="/register">зареєструйтеся</a>.
        </div>
      }
      <div class="line">
        <button
          type="button"
          (click)="submit(true)"
          [disabled]="busy() || s.guest()"
        >
          <svg lucideIcon="activity"></svg>Перевірити</button
        ><button class="primary" [disabled]="busy() || s.guest()">
          {{ busy() ? "Зачекайте…" : "Зберегти" }}
        </button>
      </div>
    </form>`,
})
export class Editor {
  s = inject(Store);
  router = inject(Router);
  id = inject(ActivatedRoute).snapshot.params["id"];
  ready = signal(false);
  busy = signal(false);
  error = signal("");
  result = signal<Probe | null>(null);
  form = inject(FormBuilder).nonNullable.group({
    name: ["", validName],
    url: [
      "",
      [V.required, (c: any) => (address(c.value) ? null : { address: true })],
    ],
    method: ["GET"],
    expected_status: [200, range(100, 599)],
    interval_sec: [1800, range(60, 86400)],
    timeout_ms: [5000, range(500, 30000)],
  });
  c = this.form.controls;
  constructor() {
    afterNextRender(() => requestAnimationFrame(() => this.ready.set(true)));
    if (this.id) {
      const m = this.s.get(this.id);
      if (m) this.form.patchValue(m);
      else this.router.navigateByUrl("/monitors");
    }
    this.form.valueChanges.subscribe(() => this.result.set(null));
  }
  async submit(test: boolean) {
    this.form.markAllAsTouched();
    if (!this.ready() || this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    try {
      const v = { ...this.form.getRawValue(), id: this.id };
      if (test) this.result.set(await this.s.call("test", v));
      else {
        await this.s.mutate("save", v);
        await this.router.navigateByUrl("/monitors");
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
@Component({
  imports: [Graph, Incidents, RouterLink, LucideDynamicIcon, Badge],
  template: ` <a class="back" routerLink="/monitors"
      ><svg lucideIcon="arrow-left"></svg>Монітори</a
    >
    @if (s.get(id); as m) {
      <div class="title">
        <div>
          <h1>{{ m.name }}</h1>
          <small
            >{{ m.method }} · {{ m.url }} · Інтервал
            {{ m.interval_sec }} с</small
          >
        </div>
        <div class="line">
          <pulse-badge [state]="m.state" /><a
            class="button"
            [routerLink]="['/monitors', id, 'edit']"
            ><svg lucideIcon="pencil"></svg>Редагувати</a
          >
        </div>
      </div>
      <div class="stack">
        <pulse-graph [id]="id" /><incident-list [monitor]="id" />
        <section class="card">
          <div class="cardhead"><h2>Останні перевірки</h2></div>
          @for (c of m.history; track c.checked_at) {
            <div class="event">
              <b>{{ date(c.checked_at) }}</b><span
                [class]="c.ok ? 'green' : 'danger'"
                >{{ c.error || "HTTP " + c.status_code }}</span
              ><small>{{ c.latency_ms }} мс</small>
            </div>
          } @empty {
            <div class="empty">Очікуємо на першу перевірку</div>
          }
        </section>
      </div>
    } @else {
      <h2>Монітор не знайдено</h2>
    }`,
})
export class Detail {
  s = inject(Store);
  id = inject(ActivatedRoute).snapshot.params["id"];
  date = dateTime;
}
