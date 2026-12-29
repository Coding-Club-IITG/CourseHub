import Icon from "./icon";
import moon from "./assets/icons/moon.svg";
import sun from "./assets/icons/sun.svg";
import { useLayoutEffect, useSyncExternalStore } from "react";
import "./navigation.css";

const appearance = window.courseHubAppearance;

export function LogOutButton({ onClick }) {
  return (
    <button type="button" className="nav-link" onClick={onClick}>
      Logout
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
      <Icon src={dark ? sun : moon} size={22} />
      {placement === "menu" && label}
    </button>
  );
}
