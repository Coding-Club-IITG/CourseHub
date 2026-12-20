import {
  createContext,
  lazy,
  Suspense,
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
import "./styles.scss";

const Panel = lazy(() => import("./panel"));
const Inbox = createContext(null);

export function Notifications({ account, children }) {
  const api = useMemo(
    () => privateApi(server + "/api/notifications", account),
    [account],
  );
  const [count, setCount] = useState(0);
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
    <Inbox.Provider value={{ count, open, setOpen, close, api, accept }}>
      {children}
    </Inbox.Provider>
  );
}

export function Bell() {
  const { count, open, setOpen, close, api, accept } = useContext(Inbox);
  const trigger = useRef();
  const container = useRef();
  function dismiss() {
    close();
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!container.current?.contains(e.target)) close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, close]);
  return (
    <div
      className="notice-slot"
      ref={container}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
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
      {open && (
        <Suspense
          fallback={
            <span role="status" className="notice-panel">
              Loading…
            </span>
          }
        >
          <Panel api={api} accept={accept} dismiss={dismiss} />
        </Suspense>
      )}
    </div>
  );
}
