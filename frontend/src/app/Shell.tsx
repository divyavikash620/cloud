import {
  Home,
  BookOpen,
  Workflow,
  Container,
  ChartNoAxesCombined,
  Settings2,
  PanelLeft,
  Menu,
  ChevronRight,
  Server,
  Box,
  Layers3,
  Cpu,
} from "lucide-react";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Appearance, type Preferences } from "./preferences";
import type { Environment } from "./environment";

const links = {
  home: Home,
  academy: BookOpen,
  playground: Workflow,
  cloudlab: Container,
  experiments: ChartNoAxesCombined,
  settings: Settings2,
};
const labels = {
  home: "Home",
  academy: "Academy",
  playground: "Playground",
  cloudlab: "CloudLab",
  experiments: "Experiments",
  settings: "Settings",
};
type Page = keyof typeof links;
export function go(page: string) {
  location.hash = "/" + page;
}
function readRoute() {
  const [name, part] = location.hash.replace(/^#\/?/, "").split("/");
  const mission = name === "mission";
  const page: Page = mission
    ? "academy"
    : Object.hasOwn(links, name)
      ? (name as Page)
      : "home";
  return { page, mission, part };
}
export function useRoute() {
  const [route, set] = useState(readRoute);
  useEffect(() => {
    function changed() {
      set(readRoute());
      window.scrollTo(0, 0);
      document.getElementById("content")?.focus({ preventScroll: true });
    }
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(() => {
    document.title =
      (route.mission ? "Mission" : labels[route.page]) + " · CloudForge";
  }, [route]);
  return route;
}
export function Systems({
  env,
  detail = false,
}: {
  env: Environment;
  detail?: boolean;
}) {
  const { caps, checking, error, backend } = env;
  const services = [
    { name: "Backend", Icon: Server, issue: backend ? "" : error || undefined },
    { name: "Native engine", Icon: Cpu, issue: caps?.engineError },
    {
      name: "Docker",
      Icon: Box,
      issue: caps ? caps.dockerError || "" : undefined,
    },
  ];
  return (
    <div className="systems">
      {services.map(({ name, Icon, issue }) => {
        const status = checking
          ? "Checking"
          : issue === undefined
            ? "Unknown"
            : issue
              ? "Unavailable"
              : "Ready";
        return (
          <div key={name}>
            <div className="row">
              <Icon />
              {name}
              <span
                className={
                  "push row " +
                  (status === "Ready"
                    ? "success"
                    : status === "Unavailable"
                      ? "danger"
                      : "muted")
                }
              >
                <i className="dot" />
                {status}
              </span>
            </div>
            {detail && issue && <p className="muted">{issue}</p>}
          </div>
        );
      })}
    </div>
  );
}
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#ee7635" d="M3 12 20 2l17 10-6 3.5L20 9 9 15.5Z" />
      <path
        fill="var(--brand)"
        d="m3 15 6 3.5v6L20 31l11-6.5v-6l6-3.5v13L20 38 3 28Z"
      />
      <path fill="#f79c50" d="M12 17.5 20 13l8 4.5-8 4.6Z" />
      <path fill="#db591e" d="M12 19.3 19 23.4v4.8l-7-4Z" />
      <path fill="#f38930" d="m28 19.3-7 4.1v4.8l7-4Z" />
    </svg>
  );
}
export function Shell({
  route,
  env,
  prefs,
  labStatus,
  children,
}: {
  route: ReturnType<typeof useRoute>;
  env: Environment;
  prefs: Preferences;
  labStatus?: string;
  children: ReactNode;
}) {
  const [drawer, open] = useState(false);
  const mobile = useRef<HTMLDialogElement>(null);
  const compact = prefs.sidebar === "compact";
  const toggle = () => prefs.setSidebar(compact ? "expanded" : "compact");
  const side = (
    <>
      <a
        className="brand"
        href="#/home"
        aria-label="CloudForge home"
        onClick={() => open(false)}
      >
        <Logo />
        <strong>CloudForge</strong>
      </a>
      <nav aria-label="Workspace">
        {(Object.keys(links) as Page[]).map((p) => {
          const Icon = links[p];
          return (
            <a
              href={"#/" + p}
              key={p}
              title={labels[p]}
              aria-label={labels[p]}
              aria-current={route.page === p ? "page" : undefined}
              onClick={() => open(false)}
            >
              <Icon />
              <span>{labels[p]}</span>
              {p === "cloudlab" && labStatus && (
                <small title={labStatus} className="push lab-marker">
                  •
                </small>
              )}
            </a>
          );
        })}
      </nav>
      <a
        className="environment"
        href="#/settings"
        aria-label="Environment diagnostics"
        onClick={() => open(false)}
      >
        <strong>Environment</strong>
        <Systems env={env} />
      </a>
    </>
  );
  useEffect(() => {
    const el = mobile.current!;
    if (drawer) el.showModal();
    else el.close();
  }, [drawer]);
  return (
    <div className={"app " + (compact ? "compact" : "")}>
      <aside className="sidebar">{side}</aside>
      <dialog
        ref={mobile}
        className="drawer"
        aria-label="Navigation"
        onCancel={() => open(false)}
        onClick={(e) => {
          if (e.target === mobile.current) open(false);
        }}
      >
        <div>{side}</div>
      </dialog>
      <div className="stage">
        <header className="topbar row">
          <button
            title={compact ? "Expand sidebar" : "Collapse sidebar"}
            className="icon collapse"
            onClick={toggle}
          >
            <PanelLeft />
          </button>
          <button
            title="Open navigation"
            className="icon hamburger"
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <span className="crumb row">
            <Layers3 /> Workspace <ChevronRight />
          </span>
          <a href={"#/" + route.page}>{labels[route.page]}</a>
          {route.mission && (
            <>
              <ChevronRight />
              Mission
            </>
          )}
          <div className="push row">
            {labStatus && route.page !== "cloudlab" && (
              <a className="tag session-link" href="#/cloudlab">
                <Container />
                Lab · {labStatus}
              </a>
            )}
            <Appearance prefs={prefs} />
          </div>
        </header>
        <main id="content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
