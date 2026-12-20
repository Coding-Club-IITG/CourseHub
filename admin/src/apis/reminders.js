import { createContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { API_BASE_URL } from "./server";

export const Reminders = createContext(null);
export const semesterPath = "/admin/semester";

async function request(query, body, signal) {
  const res = await fetch(
    API_BASE_URL + "api/admin/semester/reminders?" + query,
    {
      credentials: "include",
      signal,
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Unable to load reminders.");
  return data;
}
export const changeReminder = (task, action, until) =>
  request("", {
    term: task.term,
    id: task.id,
    revision: task.revision,
    action,
    until,
  });

export function useReminderList() {
  const { pathname, search } = useLocation();
  const term = new URLSearchParams(search).get("term");
  const details = pathname.replace(/\/$/, "") === semesterPath;
  const query = details
    ? new URLSearchParams(term ? { term } : {}).toString()
    : "summary=1";
  const [state, setState] = useState({}),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let controller;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const data = await request(query, null, signal);
        if (!signal.aborted) setState({ query, data });
      } catch {
        if (!signal.aborted)
          setState((old) => ({
            query,
            data: old.query === query ? old.data : null,
            error: "Couldn't refresh reminders.",
          }));
      }
    }
    function refresh() {
      if (!document.hidden) load();
    }
    load();
    const interval = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      controller.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [query, revision]);
  return {
    ...(state.query === query ? state : {}),
    refresh: () => setRevision((r) => r + 1),
  };
}
