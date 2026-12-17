import { useState } from "react";
import { Sun, Moon } from "lucide-react";
const key = "cloudforge.theme";
function readTheme() {
  try {
    return localStorage.getItem(key) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}
document.documentElement.dataset.theme = readTheme();
export function ThemeToggle() {
  const [theme, set] = useState(readTheme);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="icon theme"
      title={"Switch to " + next + " theme"}
      aria-label={"Switch to " + next + " theme"}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        set(next);
        try {
          localStorage.setItem(key, next);
        } catch {
          /* Storage can be disabled in private sessions. */
        }
      }}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}
