import { useLayoutEffect, useSyncExternalStore } from "react";
import "./navigation.css";

const appearance = window.courseHubAppearance;

export function LogOutButton({ onClick }) {
  return (
    <button type="button" className="nav-link" onClick={onClick}>
      Log Out
    </button>
  );
}

function keepDraftFocus(event) {
  // Keep focus in the search box or editor when switching themes
  if (document.activeElement.matches("input, textarea")) {
    event.preventDefault();
  }
}

export function ThemeButton({ placement = "header" }) {
  // Keep navigation working if the browser blocks the theme script
  return appearance ? <ThemeAction placement={placement} /> : null;
}

function ThemeAction({ placement }) {
  const theme = useSyncExternalStore(
    appearance.subscribe,
    appearance.getSnapshot,
  );
  const dark = theme === "dark";
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  const style = placement === "corner" ? "corner" : "nav-link";

  // Match the browser color to the new page background
  useLayoutEffect(appearance.syncColor, []);

  return (
    <button
      type="button"
      className={`theme-button ${style}`}
      title={label}
      aria-label={label}
      onPointerDown={keepDraftFocus}
      onClick={appearance.toggle}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        stroke="currentColor"
        fill="none"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        ) : (
          <path d="M20.8 14A9.1 9.1 0 0 1 10 3a9.1 9.1 0 1 0 10.8 11Z" />
        )}
      </svg>
      {placement === "menu" && label}
    </button>
  );
}
