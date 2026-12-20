import { Component, inject, signal } from "@angular/core";
import { RouterLink, ActivatedRoute } from "@angular/router";
import { LucideDynamicIcon } from "@lucide/angular";
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators as V,
} from "@angular/forms";
import { Store, format } from "../../core/store";
import { Badge, Bars } from "../../shared/ui";
import { validName } from "../monitors/editor";
import { demo } from "../../core/demo";
import {
  slugPattern,
  type Page,
  type Status,
} from "../../../../../../shared/model";
import { timer, switchMap, catchError, of, fromEvent, merge } from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
@Component({
  imports: [RouterLink, LucideDynamicIcon, ReactiveFormsModule],
  template: ` <div class="title">
      <h1>Сторінки статусу</h1>
      <button class="primary" (click)="edit()">
        <svg lucideIcon="plus"></svg>Нова сторінка
      </button>
    </div>
    @if (editing()) {
      <form class="form card" [formGroup]="form" (ngSubmit)="save()">
        <label
          >Назва<input formControlName="title" />
          @if (c.title.touched && c.title.invalid) {
            <em>Від 2 до 60 символів</em>
          }
        </label>
        <label
          >Адреса сторінки<input formControlName="slug" /><small
            >{{ origin }}/status/{{ c.slug.value }}</small
          >
          @if (c.slug.touched && c.slug.invalid) {
            <em>Малі латинські літери, цифри й дефіси між словами</em>
          }
        </label>
        <h3>Сервіси</h3>
        @for (m of s.monitors(); track m.id) {
          <label class="check"
            ><input
              type="checkbox"
              [checked]="selected.includes(m.id)"
              (change)="toggle(m.id)"
            />{{ m.name }}</label
          >
        } @empty {
          <a routerLink="/monitors/new">Додати монітор</a>
        }
        <label class="check"
          ><input type="checkbox" formControlName="published" />Опублікувати
          сторінку</label
        >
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
      @for (p of s.data()?.pages; track p.id) {
        <section class="card item">
          <div>
            <h2>{{ p.title }}</h2>
            <small>{{ p.published ? "Опубліковано" : "Чернетка" }}</small>
            @if (p.published) {
              <a class="link" [routerLink]="['/status', p.slug]"
                >/status/{{ p.slug }} <svg lucideIcon="external-link"></svg
              ></a>
            }
          </div>
          <div class="line">
            @if (p.published) {
              <button title="Копіювати посилання" (click)="copy(p.slug)">
                <svg lucideIcon="copy"></svg>
              </button>
            }
            <button title="Редагувати" (click)="edit(p)">
              <svg lucideIcon="pencil"></svg></button
            ><button class="danger" title="Видалити" (click)="remove(p.id)">
              <svg lucideIcon="trash-2"></svg>
            </button>
          </div>
        </section>
      } @empty {
        <div class="card empty">
          Створіть публічну сторінку для вибраних сервісів.
        </div>
      }
    </div>`,
})
export class Pages {
  s = inject(Store);
  origin = location.origin;
  editing = signal(false);
  error = signal("");
  busy = signal(false);
  selected: string[] = [];
  form = inject(FormBuilder).nonNullable.group({
    id: [""],
    title: ["", validName],
    slug: ["", [V.required, V.pattern(slugPattern), V.maxLength(60)]],
    published: [true],
  });
  c = this.form.controls;
  edit(p?: Page) {
    this.form.reset(p);
    this.selected = [...(p?.monitors ?? [])];
    this.error.set("");
    this.editing.set(true);
  }
  toggle(id: string) {
    this.selected = this.selected.includes(id)
      ? this.selected.filter((x) => x !== id)
      : [...this.selected, id];
  }
  async copy(slug: string) {
    try {
      await navigator.clipboard.writeText(location.origin + "/status/" + slug);
      this.s.toast("Посилання скопійовано");
    } catch {
      this.s.toast("Не вдалося скопіювати посилання");
    }
  }
  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    if (!this.selected.length) {
      this.error.set("Виберіть хоча б один сервіс.");
      return;
    }
    this.busy.set(true);
    try {
      await this.s.mutate("page", {
        ...this.form.value,
        monitors: this.selected,
      });
      this.editing.set(false);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async remove(id: string) {
    if (confirm("Видалити сторінку?"))
      try {
        await this.s.mutate("deletePage", { id });
      } catch (e) {
        this.s.toast((e as Error).message);
      }
  }
}
@Component({
  imports: [Badge, Bars, RouterLink, LucideDynamicIcon],
  template: ` <div class="public">
    <a class="brand" routerLink="/dashboard"
      ><img src="/pulse.svg" alt="" />Pulse</a
    >
    @if (page(); as p) {
      <h1>{{ p.title }}</h1>
      <div [class]="good() ? 'success' : 'warning'">
        <svg [lucideIcon]="good() ? 'circle-check' : 'triangle-alert'"></svg
        >{{
          good()
            ? "Усі сервіси працюють"
            : "Частина сервісів недоступна або очікує перевірки"
        }}
      </div>
      @for (m of p.services; track $index) {
        <section class="card">
          <div class="title">
            <h2>{{ m.name }}</h2>
            <pulse-badge [state]="m.state" />
          </div>
          <pulse-bars [bars]="m.bars" />
          <div class="scale">
            <span>24 години тому</span><b>{{ format(m.uptime) }}</b
            ><span>Зараз</span>
          </div>
        </section>
      }
    } @else {
      <h1>{{ page() === null ? "Сторінку не знайдено" : "Завантаження…" }}</h1>
      @if (page() === null) {
        <p>Перевірте адресу. Власник міг скасувати публікацію.</p>
      }
    }
    @if (failed()) {
      <div class="warning">З’єднання втрачено. Повторна спроба…</div>
    }
  </div>`,
})
export class Public {
  s = inject(Store);
  page = signal<Status | null | undefined>(undefined);
  failed = signal(false);
  format = format;
  slug = inject(ActivatedRoute).snapshot.params["slug"];
  good() {
    return (
      !!this.page()?.services.length &&
      this.page()!.services.every((m) => m.state === "up")
    );
  }
  constructor() {
    if (this.slug === "pulse-demo") {
      this.page.set({
        title: "Сервіси Pulse · Демо",
        services: demo().monitors,
      });
      return;
    }
    merge(timer(0, 30000), fromEvent(window, "online"))
      .pipe(
        takeUntilDestroyed(),
        switchMap(() =>
          this.s
            .call<Status | null>("status", { slug: this.slug })
            .catch(() => undefined),
        ),
      )
      .subscribe((v) => {
        this.failed.set(v === undefined);
        if (v !== undefined) this.page.set(v);
      });
  }
}
