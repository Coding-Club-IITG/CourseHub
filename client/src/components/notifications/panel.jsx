import Icon from "../../../../ui/icon";
import back from "../../../../ui/assets/icons/back.svg";
import check from "../../../../ui/assets/icons/check.svg";
import megaphone from "@/assets/icons/megaphone.svg";
import upload from "@/assets/icons/upload.svg";
import help from "@/assets/icons/help-request.svg";
import Loader from "../../../../ui/loader";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./panel.scss";

const icons = { notice: megaphone, upload, help };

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
            <Icon src={back} /> Notifications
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
              <Icon src={check} />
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
                <Icon src={icons[item.kind]} />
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
