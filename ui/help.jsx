import Icon from "./icon";
import add from "./assets/icons/add.svg";
import back from "./assets/icons/back.svg";
import check from "./assets/icons/check.svg";
import close from "./assets/icons/close.svg";
import dashboard from "./assets/icons/dashboard.svg";
import edit from "./assets/icons/edit.svg";
import file from "./assets/icons/file.svg";
import folder from "./assets/icons/folder.svg";
import message from "./assets/icons/message.svg";
import next from "./assets/icons/next.svg";
import profile from "./assets/icons/profile.svg";
import search from "./assets/icons/search.svg";
import send from "./assets/icons/send.svg";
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

const icons = {
  add,
  back,
  check,
  close,
  dashboard,
  edit,
  file,
  folder,
  message,
  next,
  profile,
  search,
  send,
};

export function HelpIcon({ name, size }) {
  return <Icon src={icons[name]} size={size} />;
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
