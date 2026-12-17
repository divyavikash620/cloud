import { useState, useEffect, useLayoutEffect } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

function useLocal<T extends string>(key: string, options: readonly T[]) {
  const [value, set] = useState<T>(() => {
    try {
      const saved = localStorage.getItem("cloudforge." + key) as T;
      if (options.includes(saved)) return saved;
    } catch {}
    return options[0];
  });
  function change(v: T) {
    set(v);
    try {
      localStorage.setItem("cloudforge." + key, v);
    } catch {}
  }
  return [value, change] as const;
}
export const speeds = ["1", "0.5", "2", "4", "8"] as const;
export function usePreferences() {
  const [theme, setTheme] = useLocal("theme", [
    "system",
    "light",
    "dark",
  ] as const);
  const [sidebar, setSidebar] = useLocal("sidebar", [
    "expanded",
    "compact",
  ] as const);
  const [motion, setMotion] = useLocal("motion", ["system", "reduce"] as const);
  const [speed, setSpeed] = useLocal("speed", speeds);
  useLayoutEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      const value =
        theme === "system" ? (system.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = value;
      document.documentElement.style.colorScheme = value;
    }
    apply();
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.motion = motion;
  }, [motion]);
  return {
    theme,
    setTheme,
    sidebar,
    setSidebar,
    motion,
    setMotion,
    speed,
    setSpeed,
  };
}
export type Preferences = ReturnType<typeof usePreferences>;
export function Appearance({
  prefs,
  labels = false,
}: {
  prefs: Preferences;
  labels?: boolean;
}) {
  return (
    <div className="segmented appearance" role="group" aria-label="Appearance">
      {(["light", "dark", "system"] as const).map((v, i) => {
        const Icon = [Sun, Moon, Monitor][i],
          name = v[0].toUpperCase() + v.slice(1);
        return (
          <button
            type="button"
            key={v}
            title={name + " theme"}
            aria-pressed={prefs.theme === v}
            onClick={() => prefs.setTheme(v)}
          >
            <Icon />
            {labels && name}
          </button>
        );
      })}
    </div>
  );
}
