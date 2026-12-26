// Before the app's own code is read: the remembered theme on <html>, so the first moment has the
// right colour (first-paint.css). lib/prefs.tsx does the same again, and user.db has the last word.
(() => {
  let theme = null;
  try {
    theme = localStorage.getItem("katabox-arch.theme");
  } catch {
    // No storage: the system's choice.
  }
  if (theme === "light") theme = "paper";
  if (theme === "dark") theme = "ink";
  if (!["paper", "ink", "blueprint"].includes(theme)) theme = matchMedia("(prefers-color-scheme: dark)").matches ? "ink" : "paper";
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme !== "paper");
})();
