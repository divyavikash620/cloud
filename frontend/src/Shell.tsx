import {
  BookOpen,
  Workflow,
  History,
  FlaskConical,
  LoaderCircle,
} from "lucide-react";
import { ThemeToggle } from "./Theme";
import type { Capabilities } from "./model";
const links = [
  ["Campaigns", BookOpen],
  ["Playground", Workflow],
  ["CloudLab", FlaskConical],
  ["History", History],
] as const;
export type Page = (typeof links)[number][0];
export function Shell({
  page,
  go,
  caps,
  busy,
}: {
  page: Page;
  go: (page: Page) => void;
  caps?: Capabilities;
  busy: boolean;
}) {
  return (
    <header>
      <div className="shell">
        <div className="brand">
          <svg
            aria-hidden="true"
            width="34"
            height="36"
            viewBox="0 0 34 36"
            fill="currentColor"
          >
            <path d="M17 1 33 10 17 19 1 10Z" />
            <path d="M1 15 17 24 33 15V21L17 30 1 21Z" opacity=".7" />
            <path d="M1 25 17 34 33 25V28L17 37 1 28Z" opacity=".38" />
          </svg>
          CloudForge
        </div>
        <nav aria-label="Workspace">
          {links.map(([p, Icon]) => (
            <button
              key={p}
              aria-current={page === p ? "page" : undefined}
              disabled={busy || !caps}
              onClick={() => go(p)}
            >
              <Icon />
              {p}
            </button>
          ))}
        </nav>
        <div className="system">
          <span className="engine">
            {busy ? (
              <LoaderCircle className="spin" />
            ) : (
              <i
                className={
                  "dot " + (!caps || caps.engineError ? "danger" : "success")
                }
              />
            )}
            {!caps
              ? busy
                ? "Connecting"
                : "Disconnected"
              : caps.engineError
                ? "Engine offline"
                : "Engine online"}
          </span>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
