// Synchronous and local so Spring's CSP can stay strict.
(function () {
  let preference;
  try {
    preference = localStorage.getItem("cloudforge.theme");
  } catch {}
  const theme =
    preference === "light" || preference === "dark"
      ? preference
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();
