import { isDevMode } from "@angular/core";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { bootstrapApplication } from "@angular/platform-browser";
import { provideRouter, withInMemoryScrolling } from "@angular/router";
import { provideServiceWorker } from "@angular/service-worker";
import { App, Shell } from "./app/shell";
import { icons } from "./app/shared/ui";
import { Auth } from "./app/features/auth/auth";
import { Dashboard } from "./app/features/dashboard/dashboard";
import { List } from "./app/features/monitors/list";
import { Editor, Detail } from "./app/features/monitors/editor";
import { Incidents } from "./app/features/incidents/incidents";
import { Pages, Public } from "./app/features/status/status";
import { Alerts } from "./app/features/alerts/alerts";
bootstrapApplication(App, {
  providers: [
    ...icons,
    provideHttpClient(
      withInterceptors([
        (req, next) =>
          next(
            req.url === "/api/pulse"
              ? req.clone({
                  setHeaders: { "X-Pulse": "1" },
                  withCredentials: true,
                })
              : req,
          ),
      ]),
    ),
    provideServiceWorker("pulse-worker.js", {
      enabled: !isDevMode(),
      registrationStrategy: "registerImmediately",
    }),
    provideRouter(
      [
        ...Object.entries({
          login: "Увійти",
          register: "Зареєструватися",
          forgot: "Надіслати посилання",
          reset: "Змінити пароль",
        }).map(([path, title]) => ({ path, component: Auth, data: { title } })),
        { path: "status/:slug", component: Public },
        {
          path: "",
          component: Shell,
          children: [
            { path: "dashboard", component: Dashboard },
            { path: "monitors", component: List },
            { path: "monitors/new", component: Editor },
            { path: "monitors/:id/edit", component: Editor },
            { path: "monitors/:id", component: Detail },
            { path: "incidents", component: Incidents },
            { path: "settings/status", component: Pages },
            { path: "settings/alerts", component: Alerts },
            { path: "**", redirectTo: "dashboard" },
          ],
        },
      ],
      withInMemoryScrolling({ scrollPositionRestoration: "top" }),
    ),
  ],
});
