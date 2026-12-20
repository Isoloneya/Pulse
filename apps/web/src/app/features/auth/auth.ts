import { Component, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink, Router } from "@angular/router";
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators as V,
} from "@angular/forms";
import { Store } from "../../core/store";
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  template: ` <div class="auth">
    <a routerLink="/dashboard" class="brand"
      ><img src="/pulse.svg" alt="" />Pulse</a
    >
    <form class="form card" [formGroup]="form" (ngSubmit)="submit()">
      <h1>{{ title }}</h1>
      @if (action !== "reset") {
        <label
          >Електронна пошта<input
            type="email"
            formControlName="email"
            autocomplete="email"
          />
          @if (c.email.invalid && c.email.touched) {
            <em>Введіть коректну пошту</em>
          }
        </label>
      }
      @if (action !== "forgot") {
        <label
          >Пароль<input
            type="password"
            formControlName="password"
            [autocomplete]="
              action === 'login' ? 'current-password' : 'new-password'
            "
          />
          @if (c.password.invalid && c.password.touched) {
            <em>Від 8 до 128 символів</em>
          }
        </label>
      }
      @if (action === "login") {
        <a routerLink="/forgot">Забули пароль?</a>
      }
      @if (error()) {
        <em>{{ error() }}</em>
      }
      @if (info()) {
        <div class="success">{{ info() }}</div>
      }
      <button class="primary" [disabled]="busy()">
        {{ busy() ? "Зачекайте…" : title }}
      </button>
      @if (action === "login") {
        <a routerLink="/register">Створити обліковий запис</a>
      } @else {
        <a routerLink="/login">Повернутися до входу</a>
      }
    </form>
    <a routerLink="/dashboard">Переглянути демопанель</a>
  </div>`,
})
export class Auth {
  s = inject(Store);
  router = inject(Router);
  route = inject(ActivatedRoute).snapshot;
  action = this.route.url[0].path;
  title = this.route.data["title"];
  form = inject(FormBuilder).nonNullable.group({
    email: ["", [V.required, V.email]],
    password: ["", [V.required, V.minLength(8), V.maxLength(128)]],
  });
  c = this.form.controls;
  error = signal("");
  info = signal("");
  busy = signal(false);
  constructor() {
    if (this.action === "reset") this.c.email.disable();
    if (this.action === "forgot") this.c.password.disable();
  }
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    try {
      const result = await this.s.call(this.action, {
        ...this.form.value,
        token: this.route.queryParams["token"],
      });
      if (this.action === "reset") {
        this.s.toast("Пароль оновлено");
        await this.router.navigateByUrl("/login");
      } else if (this.action === "forgot" || !result.signedIn)
        this.info.set("Перевірте пошту для продовження.");
      else {
        this.s.data.set(null);
        this.s.refresh.next();
        await this.router.navigateByUrl("/dashboard");
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
