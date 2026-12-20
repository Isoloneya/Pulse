import { Component, inject, signal } from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { LucideDynamicIcon } from "@lucide/angular";
import { Store } from "./core/store";
@Component({
  selector: "pulse-root",
  imports: [RouterOutlet],
  template: `<router-outlet />
    @if (s.notice()) {
      <div class="toast" role="status">{{ s.notice() }}</div>
    }`,
})
export class App {
  s = inject(Store);
}
@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideDynamicIcon],
  template: ` <aside>
      <a class="brand" routerLink="/dashboard"
        ><img src="/pulse.svg" alt="" />Pulse</a
      >
      <nav>
        @for (link of nav; track link[0]) {
          @if ($index === 3) {
            <hr />
          }
          <a [routerLink]="link[0]" routerLinkActive="active"
            ><svg [lucideIcon]="link[1]"></svg><span>{{ link[2] }}</span
            ><small>{{ link[3] }}</small>
            @if ($index === 2 && s.active()) {
              <b>{{ s.active() }}</b>
            }
          </a>
        }
      </nav>
      <section class="foot">
        <button class="plain" (click)="s.theme()">
          <svg [lucideIcon]="s.dark() ? 'sun' : 'moon'"></svg
          >{{ s.dark() ? "Світла тема" : "Темна тема"
          }}<i class="toggle" [class.on]="s.dark()"></i>
        </button>
        <hr />
        @if (s.data(); as data) {
          <div class="user">
            <strong>{{
              data.email ? data.email.slice(0, 2).toUpperCase() : "Д"
            }}</strong>
            <div>
              <b>{{ data.email ? data.email.split("@")[0] : "Деморежим" }}</b>
              @if (!data.email) {
                <a routerLink="/login">Увійти в акаунт</a>
              } @else {
                <small>{{ data.email }}</small>
              }
            </div>
            @if (!data.email) {
              <a routerLink="/login" title="Увійти"
                ><svg lucideIcon="log-in"></svg
              ></a>
            } @else {
              <button class="plain" title="Вийти" (click)="s.logout()">
                <svg lucideIcon="log-out"></svg>
              </button>
            }
          </div>
        }
      </section>
    </aside>
    <header class="mobile">
      <a routerLink="/dashboard" class="brand"
        ><img src="/pulse.svg" alt="" />Pulse</a
      ><button class="plain" (click)="s.theme()" aria-label="Змінити тему">
        <svg [lucideIcon]="s.dark() ? 'sun' : 'moon'"></svg>
      </button>
      @if (s.guest()) {
        <a routerLink="/login">Увійти</a>
      } @else {
        <button (click)="s.logout()">Вийти</button>
      }
    </header>
    <main>
      @if (!s.connected()) {
        <div class="warning">
          <svg lucideIcon="wifi-off"></svg>З’єднання втрачено. Повторне
          підключення…
        </div>
      }
      @if (s.data()) {
        <router-outlet />
      } @else {
        <div class="empty">Завантаження…</div>
      }
    </main>`,
})
export class Shell {
  s = inject(Store);
  constructor() {
    if (!this.s.data()) this.s.refresh.next();
  }
  nav = [
    ["/dashboard", "layout-dashboard", "Огляд", "Огляд"],
    ["/monitors", "monitor", "Монітори", "Монітори"],
    ["/incidents", "triangle-alert", "Інциденти", "Інциденти"],
    ["/settings/status", "globe", "Сторінки статусу", "Статус"],
    ["/settings/alerts", "bell", "Сповіщення", "Сповіщення"],
  ];
}
