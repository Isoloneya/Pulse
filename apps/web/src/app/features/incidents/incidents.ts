import { Component, inject, input, computed, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { LucideDynamicIcon } from "@lucide/angular";
import { Store, dateTime } from "../../core/store";
@Component({
  selector: "incident-list",
  imports: [RouterLink, LucideDynamicIcon],
  template: ` @if (!compact() && !monitor()) {
      <div class="title">
        <h1>Інциденти</h1>
        <button (click)="open.set(!open())">
          {{ open() ? "Усі інциденти" : "Лише відкриті" }}
        </button>
      </div>
    }
    <section class="card">
      <div class="cardhead">
        <h2>{{ compact() ? "Останні інциденти" : "Журнал інцидентів" }}</h2>
        @if (compact()) {
          <a routerLink="/incidents" class="link"
            >Усі <svg lucideIcon="arrow-right"></svg
          ></a>
        }
      </div>
      @for (i of rows(); track i.id) {
        <a class="event" [routerLink]="['/monitors', i.monitor_id]">
          <i [class]="i.resolved_at ? 'tile up' : 'tile down'"
            ><svg
              [lucideIcon]="i.resolved_at ? 'circle-check' : 'triangle-alert'"
            ></svg
          ></i>
          <div>
            <b>{{ s.get(i.monitor_id)?.name }}</b><small
              >{{ i.reason }} · {{ date(i.started_at) }}</small
            >
            @if (!compact()) {
              <small
                >Невдалих перевірок — {{ i.failures }}
                @if (i.resolved_at) {
                  · Відновлено {{ date(i.resolved_at) }}
                }
                @if (i.delivery) {
                  · Сповіщення — {{ i.delivery }}
                }
              </small>
            }
          </div>
          <span [class]="i.resolved_at ? 'green' : 'danger'">{{
            i.resolved_at ? "Закрито" : "Відкрито"
          }}</span></a
        >
      } @empty {
        <div class="empty">Інцидентів немає</div>
      }
    </section>`,
})
export class Incidents {
  s = inject(Store);
  compact = input(false);
  monitor = input("");
  open = signal(false);
  date = dateTime;
  rows = computed(() =>
    this.s
      .incidents()
      .filter(
        (i) =>
          (!this.monitor() || this.monitor() === i.monitor_id) &&
          (!this.open() || !i.resolved_at),
      )
      .slice(0, this.compact() ? 3 : 200),
  );
}
