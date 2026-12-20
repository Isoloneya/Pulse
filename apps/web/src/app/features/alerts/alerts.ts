import { Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import {
  ReactiveFormsModule,
  FormBuilder,
  Validators as V,
} from "@angular/forms";
import { LucideDynamicIcon } from "@lucide/angular";
import { Store } from "../../core/store";
import { range } from "../monitors/editor";
import type { Rule } from "../../../../../../shared/model";
@Component({
  imports: [RouterLink, LucideDynamicIcon, ReactiveFormsModule],
  template: ` <div class="title">
      <h1>Сповіщення</h1>
      <button class="primary" (click)="edit()">
        <svg lucideIcon="plus"></svg>Нове правило
      </button>
    </div>
    @if (editing()) {
      <form class="card form" [formGroup]="form" (ngSubmit)="save()">
        <label
          >Монітор<select formControlName="monitor_id">
            <option value="">Виберіть сервіс</option>
            @for (m of s.monitors(); track m.id) {
              <option [value]="m.id">{{ m.name }}</option>
            }
          </select>
          @if (c.monitor_id.invalid && c.monitor_id.touched) {
            <em>Виберіть монітор</em>
          }
        </label>
        @if (!s.monitors().length) {
          <a routerLink="/monitors/new">Додати монітор</a>
        }
        <label
          >Невдач поспіль<input
            type="number"
            formControlName="failures_in_row"
          />
          @if (c.failures_in_row.invalid) {
            <em>Ціле число від 1 до 20</em>
          }
        </label>
        <label
          >Поріг затримки, мс (необов’язково)<input
            type="number"
            formControlName="latency_ms"
          />
          @if (c.latency_ms.invalid) {
            <em>Від 1 до 30 000 мс</em>
          }
        </label>
        <label
          >Канал<select formControlName="kind">
            <option value="email">Електронна пошта</option>
            <option value="telegram">Telegram</option>
          </select></label
        >
        @if (c.kind.value === "telegram") {
          <label
            >Ідентифікатор чату Telegram<input formControlName="target"
          /></label>
        } @else {
          <small>{{ s.data()?.email }}</small>
        }
        @if (!s.data()?.channels?.includes(c.kind.value)) {
          <div class="warning">
            Канал не підключено на сервері. Правило діятиме, але повідомлення не
            надходитимуть.
          </div>
        }
        @if (error()) {
          <em>{{ error() }}</em>
        }
        <div class="line">
          <button class="primary" [disabled]="busy()">Зберегти</button
          ><button type="button" (click)="editing.set(false)">Скасувати</button>
        </div>
      </form>
    }
    <div class="stack">
      @for (r of s.data()?.rules; track r.id) {
        <section class="card item">
          <div>
            <h2>{{ s.get(r.monitor_id)?.name }}</h2>
            <p>
              {{ r.kind === "email" ? "Пошта" : "Telegram" }} · {{ r.target }}
            </p>
            <small
              >Невдач поспіль — {{ r.failures_in_row }} · Поріг затримки —
              {{ r.latency_ms ? r.latency_ms + " мс" : "без обмежень" }}</small
            >
            @if (!s.data()?.channels?.includes(r.kind)) {
              <em>Канал не підключено</em>
            }
          </div>
          <div class="line">
            <button (click)="edit(r)" title="Редагувати">
              <svg lucideIcon="pencil"></svg></button
            ><button class="danger" (click)="remove(r.id)" title="Видалити">
              <svg lucideIcon="trash-2"></svg>
            </button>
          </div>
        </section>
      } @empty {
        <div class="card empty">
          Без правил інцидент відкривається після трьох невдалих перевірок
          поспіль.
        </div>
      }
    </div>`,
})
export class Alerts {
  s = inject(Store);
  editing = signal(false);
  error = signal("");
  busy = signal(false);
  form = inject(FormBuilder).nonNullable.group({
    id: [""],
    monitor_id: ["", V.required],
    kind: ["email"],
    target: [""],
    failures_in_row: [3, range(1, 20)],
    latency_ms: [
      null as number | null,
      [V.min(1), V.max(30000), V.pattern(/^\d+$/)],
    ],
  });
  c = this.form.controls;
  edit(r?: Rule) {
    this.form.reset(r);
    this.error.set("");
    this.editing.set(true);
  }
  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    try {
      await this.s.mutate("rule", {
        ...this.form.value,
        target:
          this.c.kind.value === "email"
            ? this.s.data()?.email
            : this.c.target.value,
      });
      this.editing.set(false);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async remove(id: string) {
    if (confirm("Видалити правило?"))
      try {
        await this.s.mutate("deleteRule", { id });
      } catch (e) {
        this.s.toast((e as Error).message);
      }
  }
}
