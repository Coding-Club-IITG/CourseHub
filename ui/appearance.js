// Runs once in the head, before either app loads its styles or mounts React.
(() => {
  const key = "coursehub.appearance.v1";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const listeners = new Set();
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  document.head.append(meta);

  let preference;
  function readPreference() {
    try {
      const value = localStorage.getItem(key);
      preference = value === "light" || value === "dark" ? value : null;
    } catch {
      // Keep any in-memory choice when storage is blocked.
    }
    apply();
  }

  function syncColor() {
    meta.content = getComputedStyle(root).backgroundColor;
  }

  function apply() {
    const theme = preference ?? (system.matches ? "dark" : "light");
    if (theme === root.dataset.theme) return;
    root.dataset.theme = theme;
    if (document.readyState !== "loading") syncColor();
    listeners.forEach((notify) => notify());
  }

  function toggle() {
    preference = root.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(key, preference);
    } catch {
      // This tab can still switch without persistence.
    }
    apply();
  }

  readPreference();
  // Styles can finish before or after parsing, independently of React.
  document.addEventListener(
    "readystatechange",
    () => {
      for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
        if (!link.sheet)
          link.addEventListener("load", syncColor, { once: true });
      }
      syncColor();
    },
    { once: true },
  );
  system.addEventListener("change", apply);
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === key) readPreference();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) readPreference();
  });

  window.courseHubAppearance = {
    getSnapshot: () => root.dataset.theme,
    subscribe(notify) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    toggle,
    syncColor,
  };
})();
