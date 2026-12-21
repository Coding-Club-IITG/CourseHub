import Loader from "../../../../ui/loader";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./panel.scss";

const paths = {
  notice: "M3 8v8h5l12 4V4L8 8H3m5 8 2 5H7l-2-5",
  upload: "M3 16v5h18v-5M12 3v13M6 9l6-6 6 6",
  help: "M3 4h18v14H8l-5 4V4Zm5 5h8m-8 4h4",
  check: "M22 11v1a10 10 0 1 1-6-9M22 4 12 14l-3-3",
  back: "M20 12H4m7 7-7-7 7-7",
};
function Icon({ kind }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[kind]} />
    </svg>
  );
}
function description(item) {
  if (item.kind === "notice") return [item.title, "CourseHub admin"];
  if (item.kind === "upload")
    return [
      item.course + " · Upload",
      [
        item.approved && item.approved + " approved",
        item.rejected && item.rejected + " rejected",
      ]
        .filter(Boolean)
        .join(", "),
    ];
  return [
    item.status === "resolved"
      ? "Help request resolved"
      : item.status === "waiting"
        ? "CourseHub admin replied"
        : "Help request updated",
    "View conversation",
  ];
}
function stamp(date) {
  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export default function Panel({
  api,
  accept,
  dismiss,
  firstPage,
  setFirstPage,
}) {
  // Only the first page survives closing the panel
  const [older, setOlder] = useState(null);
  const items = [...(firstPage?.items ?? []), ...(older?.items ?? [])];
  const cursor = older ? older.cursor : firstPage?.cursor;
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("list");
  const busy = pending === "list" ? !firstPage : pending !== null;
  const live = useRef(0);
  const heading = useRef();
  const navigate = useNavigate();
  async function load(cursor) {
    const n = ++live.current;
    setError("");
    setPending(cursor ? "more" : "list");
    try {
      const result = await api("/list", { cursor });
      if (n !== live.current) return;
      accept(result.count);
      if (cursor) {
        const seen = new Set(items.map((item) => item._id));
        setOlder({
          cursor: result.cursor,
          items: [
            ...(older?.items ?? []),
            ...result.items.filter((row) => !seen.has(row._id)),
          ],
        });
      } else {
        setFirstPage(result);
        setOlder(null);
      }
    } catch (e) {
      if (n === live.current) fail(e);
    } finally {
      if (n === live.current) setPending(null);
    }
  }
  function fail(error) {
    if ([401, 403, 404].includes(error.status)) {
      setFirstPage(null);
      setOlder(null);
    }
    setError(error.message);
  }
  useEffect(() => {
    load();
    return () => {
      live.current++;
    };
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".notice-panel")?.scrollTo(0, 0);
  }, [notice]);
  async function open(item) {
    if (busy) return;
    const n = ++live.current;
    setPending("read");
    setError("");
    try {
      const result = item
        ? await api("/read", {
            id: item._id,
            kind: item.kind,
            revision: item.revision,
          })
        : await api("/read-all", { snapshot: firstPage.snapshot });
      if (n !== live.current) return;
      accept(result.count);
      const markRead = (page) =>
        page && {
          ...page,
          count: item ? result.count : 0,
          items: page.items.map((row) =>
            !item || row._id === item._id ? { ...row, unread: false } : row,
          ),
        };
      setFirstPage(markRead);
      setOlder(markRead);
      if (!item) return load();
      if (result.notice) {
        setNotice(result.notice);
      } else {
        dismiss();
        if (item.kind === "help")
          navigate("/help", { state: { request: item.source } });
        else navigate("/profile");
      }
    } catch (e) {
      if (n === live.current) fail(e);
    } finally {
      if (n === live.current) setPending(null);
    }
  }
  return (
    <section
      aria-label="Notifications"
      className="notice-panel"
      aria-busy={!!pending}
    >
      {notice ? (
        <div className="notice-detail">
          <button
            onClick={() => {
              setNotice(null);
              load();
            }}
          >
            <Icon kind="back" /> Notifications
          </button>
          <h2 ref={heading} tabIndex={-1}>
            {notice.title}
          </h2>
          <small>{stamp(notice.updated)}</small>
          <p>{notice.text}</p>
        </div>
      ) : (
        <>
          <header>
            <h2 tabIndex={-1} ref={heading}>
              Notifications
            </h2>
            <button disabled={!firstPage?.count || busy} onClick={() => open()}>
              <Icon kind="check" />
              Mark all as read
            </button>
          </header>
          {error && (
            <p role="alert">
              {error} <button onClick={() => load()}>Retry</button>
            </p>
          )}
          {items.map((item) => {
            const [title, body] = description(item);
            return (
              <button
                className="notice-item"
                key={item._id}
                onClick={() => open(item)}
              >
                <Icon kind={item.kind} />
                <span>
                  <strong>{title}</strong>
                  {body}
                  <small>{stamp(item.updated)}</small>
                </span>
                {item.unread && (
                  <span className="unread" role="img" aria-label="Unread" />
                )}
              </button>
            );
          })}
          {busy ? (
            <Loader
              text={
                pending === "read"
                  ? "Marking as read…"
                  : "Loading notifications…"
              }
            />
          ) : cursor ? (
            <button className="more" onClick={() => load(cursor)}>
              Show more
            </button>
          ) : firstPage && !items.length && !error ? (
            <p>No notifications yet.</p>
          ) : null}
        </>
      )}
    </section>
  );
}
