import { Component, input } from "@angular/core";
import {
  LucideDynamicIcon,
  provideLucideIcons,
  provideLucideConfig,
  LucideActivity,
  LucideLayoutDashboard,
  LucideGlobe,
  LucideBell,
  LucideTriangleAlert,
  LucideMonitor,
  LucidePlus,
  LucideMoon,
  LucideSun,
  LucideChevronDown,
  LucideArrowRight,
  LucideArrowLeft,
  LucideArrowUpRight,
  LucideCircleCheck,
  LucideCircleX,
  LucideClock,
  LucideTimer,
  LucideSlidersHorizontal,
  LucideSearch,
  LucideEllipsis,
  LucideBraces,
  LucideCloud,
  LucideDatabase,
  LucideCreditCard,
  LucideBookOpen,
  LucideServer,
  LucidePause,
  LucidePlay,
  LucidePencil,
  LucideTrash2,
  LucideLogOut,
  LucideLogIn,
  LucideGripVertical,
  LucideCheck,
  LucideX,
  LucideRadio,
  LucideExternalLink,
  LucideCopy,
  LucideChartSpline,
  LucideRefreshCw,
  LucideInbox,
  LucideSettings,
  LucideChevronRight,
  LucideListFilter,
  LucidePanelsTopLeft,
  LucideWifiOff,
  LucideShieldCheck,
  LucideZap,
  LucideCircleAlert,
  LucideArrowUp,
  LucideArrowDown,
  LucideCalendarDays,
  LucideScanLine,
  LucideGauge,
} from "@lucide/angular";
import { statusText } from "../core/store";
import type { State } from "../../../../../shared/model";
export const icons = [
  provideLucideConfig({ size: 19, strokeWidth: 1.85 }),
  provideLucideIcons(
    LucideActivity,
    LucideLayoutDashboard,
    LucideGlobe,
    LucideBell,
    LucideTriangleAlert,
    LucideMonitor,
    LucidePlus,
    LucideMoon,
    LucideSun,
    LucideChevronDown,
    LucideArrowRight,
    LucideArrowLeft,
    LucideArrowUpRight,
    LucideCircleCheck,
    LucideCircleX,
    LucideClock,
    LucideTimer,
    LucideSlidersHorizontal,
    LucideSearch,
    LucideEllipsis,
    LucideBraces,
    LucideCloud,
    LucideDatabase,
    LucideCreditCard,
    LucideBookOpen,
    LucideServer,
    LucidePause,
    LucidePlay,
    LucidePencil,
    LucideTrash2,
    LucideLogOut,
    LucideLogIn,
    LucideGripVertical,
    LucideCheck,
    LucideX,
    LucideRadio,
    LucideExternalLink,
    LucideCopy,
    LucideChartSpline,
    LucideRefreshCw,
    LucideInbox,
    LucideSettings,
    LucideChevronRight,
    LucideListFilter,
    LucidePanelsTopLeft,
    LucideWifiOff,
    LucideShieldCheck,
    LucideZap,
    LucideCircleAlert,
    LucideArrowUp,
    LucideArrowDown,
    LucideCalendarDays,
    LucideScanLine,
    LucideGauge,
  ),
];
@Component({
  selector: "pulse-badge",
  imports: [LucideDynamicIcon],
  template: `<span [class]="'badge ' + state()"
    ><svg [lucideIcon]="symbols[state()]"></svg>{{ text[state()] }}</span
  >`,
})
export class Badge {
  state = input.required<State>();
  text = statusText;
  symbols = {
    up: "circle-check",
    down: "circle-x",
    slow: "clock",
    pending: "clock",
    paused: "pause",
  };
}
@Component({
  selector: "pulse-bars",
  template: `@for (n of bars(); track $index) {
    <i
      [class.blank]="n === null"
      [class.partial]="n !== null && n < 100 && n >= 50"
      [class.failed]="n !== null && n < 50"
      [title]="
        (48 - $index) * 30 +
        '–' +
        (47 - $index) * 30 +
        ' хв тому · ' +
        (n === null ? 'Немає перевірок' : n + '%')
      "
    ></i>
  }`,
})
export class Bars {
  bars = input.required<(number | null)[]>();
}
