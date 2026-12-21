import Loader from "./loader";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReviewPages } from "./review-pages";
import "./help.css";

export const statuses = {
  needs: "Needs reply",
  waiting: "Waiting for student",
  resolved: "Resolved",
};
export function timeLabel(at) {
  return new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const paths = {
  dashboard: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h8",
  profile:
    "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0",
  folder:
    "M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z",
  send: "M22 2 2 10l9 3 3 9 8-20Zm0 0L11 13",
  check: "M22 11v1a10 10 0 1 1-6-9M22 4 12 14l-3-3",
  message: "M21 15a2 2 0 0 1-2 2H7l-5 5V5a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2Z",
  back: "M20 12H4m7 7-7-7 7-7",
  close: "M6 6l12 12M6 18 18 6",
  search: "M17 17l5 5M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0",
  edit: "m15 5 4 4M3 21l5-1L21 7l-4-4L4 16Z",
  next: "m9 5 7 7-7 7",
  add: "M12 5v14M5 12h14",
};
export function HelpIcon({ name }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function LocationLabel({ reference }) {
  if (!reference) return null;
  return (
    <div className="help-location">
      <HelpIcon name="folder" />
      <div>
        <strong>
          {reference.code} · {reference.name}
        </strong>
        {reference.labels.map((label, i) => (
          <span key={i}> › {label}</span>
        ))}
        {reference.unavailable && <p>This location is no longer available.</p>}
      </div>
    </div>
  );
}
export function HelpStatus({ status }) {
  return <span className={"help-status " + status}>{statuses[status]}</span>;
}

// An unchanged retry after a lost response must reuse the same key
export function useSubmission(api) {
  const attempt = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(path, body, onSuccess, onConflict) {
    if (busy) return;
    const data = JSON.stringify([path, body]);
    if (attempt.current?.data !== data)
      attempt.current = { data, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const result = await api(path, { ...body, key: attempt.current.key });
      attempt.current = null;
      await onSuccess(result);
    } catch (e) {
      setError(e.message);
      if (e.status === 409) await onConflict?.();
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

export function useRequests(api, status, search) {
  const [page, setPage] = useState(1);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    setResult(null);
    const timer = setTimeout(
      () =>
        api("/requests/list", { page, status, search })
          .then((rows) => {
            if (!active) return;
            if (!rows.items.length && page > 1) setPage(page - 1);
            else setResult(rows);
          })
          .catch((e) => {
            if (active) setError(e.message);
          }),
      search ? 240 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, page, status, search, version]);
  const pager = result && (
    <ReviewPages
      page={{
        number: page,
        back: () => setPage(page - 1),
        forward: () => setPage(page + 1),
      }}
      next={page * result.pageSize < result.total}
      label="Help requests"
    />
  );
  return {
    result,
    error,
    pager,
    reload: () => refresh((n) => n + 1),
    reset: () => setPage(1),
  };
}

export function Conversation({ id, api, student, Action, onChange, onNew }) {
  const [thread, setThread] = useState(null);
  const [text, setText] = useState("");
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(false);
  const { busy, error, submit } = useSubmission(api);
  const sequence = useRef(0);
  const load = useCallback(
    async (before) => {
      const current = ++sequence.current;
      setLoading(true);
      setFailure("");
      try {
        const result = await api("/requests/detail", { id, before });
        if (current !== sequence.current) return;
        setThread((prev) =>
          before
            ? {
                ...prev,
                more: result.more,
                messages: [...result.messages, ...prev.messages],
              }
            : result,
        );
      } catch (e) {
        if (current === sequence.current) {
          if (e.status === 404) setThread(null);
          setFailure(e.message);
        }
      } finally {
        if (current === sequence.current) setLoading(false);
      }
    },
    [id, api],
  );
  useEffect(() => {
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  const retry = failure && (
    <div role="alert">
      {failure}{" "}
      <Action icon="back" secondary onClick={() => load()}>
        Retry
      </Action>
    </div>
  );
  if (!thread) return retry || <Loader text="Loading request…" />;
  const resolved = thread.status === "resolved";
  const disabled = busy || loading || !!failure;
  function update(action) {
    submit(
      "/requests/" + action,
      { id, revision: thread.revision, ...(action === "reply" && { text }) },
      async () => {
        setText("");
        if (student) onChange();
        else await load();
      },
      () => load(),
    );
  }
  return (
    <div className="help-thread" aria-busy={busy || loading}>
      {!student && (
        <>
          <h1>{thread.subject}</h1>
          <HelpStatus status={thread.status} />
        </>
      )}
      <LocationLabel reference={thread.reference} />
      {thread.more && (
        <Action
          icon="back"
          secondary
          disabled={disabled}
          onClick={() => load(thread.messages[0].revision)}
        >
          Earlier messages
        </Action>
      )}
      <div aria-live="polite">
        {thread.messages.map((m) => (
          <article key={m.revision}>
            <div>
              <strong>{m.admin || student || "You"}</strong>
              <time dateTime={m.at}>{timeLabel(m.at)}</time>
            </div>
            <p>{m.action === "resolve" ? "Marked as resolved" : m.text}</p>
          </article>
        ))}
      </div>
      {retry}
      {error && <p role="alert">{error}</p>}
      {thread.closed ? (
        <>
          <p>This request is closed.</p>
          {onNew && (
            <Action icon="message" onClick={onNew}>
              Ask for help
            </Action>
          )}
        </>
      ) : (
        <>
          {resolved && <p>Replying will reopen this request.</p>}
          <textarea
            rows={student ? 2 : 3}
            maxLength={2000}
            disabled={busy}
            placeholder="Write a reply"
            aria-label="Write a reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="help-controls">
            {!resolved && (
              <Action
                icon="check"
                secondary
                disabled={disabled}
                onClick={() => update("resolve")}
              >
                {student ? "Resolve" : "Mark as resolved"}
              </Action>
            )}
            <Action
              icon="send"
              disabled={disabled || !text.trim()}
              onClick={() => update("reply")}
            >
              {resolved ? "Reopen and reply" : student ? "Send reply" : "Reply"}
            </Action>
          </div>
        </>
      )}
    </div>
  );
}
