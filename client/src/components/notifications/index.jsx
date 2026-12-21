import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import { privateApi } from "../../../../ui/private-api";
import server from "../../api/server";
import Panel from "./panel";
import "./styles.scss";

const Inbox = createContext(null);

export function Notifications({ account, children }) {
  const api = useMemo(
    () => privateApi(server + "/api/notifications", account),
    [account],
  );
  const [count, setCount] = useState(0);
  // PrivateRoutes remounts this provider whenever the session changes.
  const [firstPage, setFirstPage] = useState(null);
  const [open, setOpen] = useState(false);
  const { pathname, key } = useLocation();
  const visited = useRef(null);
  const seq = useRef(0);
  const pending = useRef(null);
  const accept = useCallback((value) => {
    seq.current++;
    setCount(value);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const refresh = useCallback(() => {
    if (pending.current || document.hidden) return;
    const n = ++seq.current;
    pending.current = api("/count")
      .then((data) => {
        if (seq.current === n) setCount(data.count);
      })
      .catch(() => {})
      .finally(() => {
        pending.current = null;
      });
  }, [api]);
  useEffect(() => {
    if (!visited.current || pathname === "/profile" || pathname === "/help")
      refresh();
    visited.current = key;
    close();
  }, [key, pathname, refresh, close]);
  useEffect(() => {
    function visible() {
      if (document.hidden) close();
      else refresh();
    }
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [refresh, close]);
  return (
    <Inbox.Provider
      value={{
        count,
        open,
        setOpen,
        close,
        panel: { api, accept, firstPage, setFirstPage },
      }}
    >
      {children}
    </Inbox.Provider>
  );
}

export function Bell() {
  const { count, open, setOpen, close, panel } = useContext(Inbox);
  const trigger = useRef();
  const container = useRef();
  const dismiss = useCallback(() => {
    close();
    trigger.current?.focus({ preventScroll: true });
  }, [close]);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!container.current?.contains(e.target)) close();
    };
    // A pending action can disable or replace the focused button.
    const escape = (e) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, close, dismiss]);
  return (
    <div className="notice-slot" ref={container}>
      <button
        type="button"
        className="notification-bell"
        data-tour="bell"
        aria-expanded={open}
        aria-label={"Notifications, " + count + " unread"}
        onClick={() => setOpen(!open)}
        ref={trigger}
      >
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9m-4 13a2.3 2.3 0 0 1-4 0" />
        </svg>
        {count > 0 && <span>{count > 99 ? "99+" : count}</span>}
      </button>
      {open && <Panel {...panel} dismiss={dismiss} />}
    </div>
  );
}
