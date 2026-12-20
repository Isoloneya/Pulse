import { createRealtimeClient } from "@neon/realtime/client";
import { toObservable } from "@angular/core/rxjs-interop";
import { EMPTY, Observable, defer, distinctUntilChanged } from "rxjs";
import { inject, Injectable, signal, computed } from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Router } from "@angular/router";
import {
  merge,
  fromEvent,
  timer,
  filter,
  switchMap,
  retry,
  firstValueFrom,
  Subject,
  of,
  catchError,
  throwError,
  map,
} from "rxjs";
import { demo } from "./demo";
import { widgetKeys, type Snapshot } from "../../../../../shared/model";
export const statusText = {
  up: "Працює",
  down: "Недоступний",
  slow: "Повільно",
  paused: "На паузі",
  pending: "Очікування",
};
export const format = (n: number | null) =>
  n === null
    ? "—"
    : n.toLocaleString("uk-UA", { maximumFractionDigits: 2 }) + "%";
export const dateTime = (s: string) =>
  new Date(s).toLocaleString("uk-UA", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
@Injectable({ providedIn: "root" })
export class Store {
  http = inject(HttpClient);
  router = inject(Router);
  data = signal<Snapshot | null>(null);
  guest = computed(() => this.data()?.email === "");
  monitors = computed(() => this.data()?.monitors ?? []);
  incidents = computed(() => this.data()?.incidents ?? []);
  layout = computed(() => this.data()?.layout ?? widgetKeys);
  active = computed(
    () => this.incidents().filter((i) => !i.resolved_at).length,
  );
  connected = signal(navigator.onLine);
  notice = signal("");
  dark = signal(localStorage.getItem("theme") === "dark");
  refresh = new Subject<void>();
  timeout = 0;
  live = signal<"connecting" | "live" | "fallback">("connecting");
  changes() {
    return defer(() => this.call("live")).pipe(
      switchMap((config) => {
        if (!config) {
          this.live.set("fallback");
          return EMPTY;
        }
        return new Observable<void>((observer) => {
          const client = createRealtimeClient({ url: config.url });
          const sub = client.subscribe(config.sealed);
          const stop = sub.onChange(({ status, error }) => {
            if (error || status === "stale") {
              observer.error(error ?? Error());
              return;
            }
            this.live.set(status === "live" ? "live" : "connecting");
            if (status === "live") observer.next();
          });
          return () => {
            stop();
            sub.unsubscribe();
            client.close();
          };
        });
      }),
    );
  }
  constructor() {
    this.theme(this.dark());
    toObservable(computed(() => this.data()?.email))
      .pipe(
        distinctUntilChanged(),
        switchMap((email) =>
          email
            ? this.changes().pipe(
                retry({
                  delay: (_, n) => {
                    this.live.set("fallback");
                    return timer(Math.min(60000, 2000 * 2 ** n));
                  },
                }),
              )
            : EMPTY,
        ),
      )
      .subscribe(() => this.refresh.next());
    fromEvent(window, "offline").subscribe(() => this.connected.set(false));
    merge(
      timer(15000, 15000).pipe(
        filter(
          (n) =>
            !this.guest() &&
            !document.hidden &&
            (this.live() !== "live" || n % 4 === 0),
        ),
      ),
      fromEvent(window, "online"),
      this.refresh,
    )
      .pipe(
        filter(() => !location.pathname.startsWith("/status/")),
        switchMap(() =>
          this.http
            .post<Snapshot | null>("/api/pulse", { action: "snapshot" })
            .pipe(
              map((data) => data ?? (this.guest() ? this.data()! : demo())),
              catchError((e: HttpErrorResponse) =>
                e.status === 401
                  ? of(this.guest() ? this.data()! : demo())
                  : throwError(() => e),
              ),
              retry({
                delay: (_, n) => {
                  this.connected.set(false);
                  return timer(Math.min(30000, 1000 * 2 ** n));
                },
              }),
            ),
        ),
      )
      .subscribe((data) => {
        this.data.set(data);
        this.connected.set(true);
      });
  }
  theme(dark = !this.dark()) {
    this.dark.set(dark);
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }
  toast(text: string) {
    clearTimeout(this.timeout);
    this.notice.set(text);
    this.timeout = window.setTimeout(() => this.notice.set(""), 5000);
  }
  get(id: string) {
    return this.monitors().find((m) => m.id === id);
  }
  async call<T = any>(action: string, body: object = {}): Promise<T> {
    try {
      return await firstValueFrom(
        this.http.post<T>("/api/pulse", { action, ...body }),
      );
    } catch (e) {
      const err = e as HttpErrorResponse;
      if (err.status === 401) this.router.navigateByUrl("/login");
      throw Error(err.error?.error ?? "Немає з’єднання із сервером.");
    }
  }
  async mutate(a: string, b: any) {
    if (this.guest()) {
      const snap = structuredClone(this.data()!);
      if (a === "layout") snap.layout = b.layout;
      else if (a === "pause") {
        const m = snap.monitors.find((m) => m.id === b.id)!;
        m.state = m.state === "paused" ? "up" : "paused";
      } else if (a === "delete") {
        snap.monitors = snap.monitors.filter((m) => m.id !== b.id);
        snap.incidents = snap.incidents.filter((i) => i.monitor_id !== b.id);
      } else {
        this.router.navigateByUrl("/register");
        throw Error("Для збереження потрібен обліковий запис.");
      }
      this.data.set(snap);
      this.toast("Зміни в деморежимі діють до перезавантаження.");
      return;
    }
    const result = await this.call(a, b);
    this.refresh.next();
    if (result.warning) this.toast(result.warning);
    return result;
  }
  async logout() {
    try {
      await this.call("logout");
      this.data.set(demo());
      this.router.navigateByUrl("/login");
    } catch (e) {
      this.toast((e as Error).message);
    }
  }
}
