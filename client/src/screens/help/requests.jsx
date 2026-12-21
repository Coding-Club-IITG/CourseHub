import Loader from "../../../../ui/loader";
import { useState } from "react";
import {
  HelpStatus,
  LocationLabel,
  timeLabel,
  useRequests,
  useSubmission,
} from "../../../../ui/help";
import Action from "./action";
import Picker from "./picker";

export function RequestForm({ api, open }) {
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [reference, setReference] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const { submit, busy, error } = useSubmission(api);
  return (
    <form
      className="request-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(
          "/requests",
          {
            subject,
            text,
            ...(reference && {
              reference: { code: reference.code, path: reference.path },
            }),
          },
          ({ id }) => open(id),
        );
      }}
    >
      <h1>Ask for help</h1>
      <label>
        Subject
        <input
          required
          disabled={busy}
          maxLength={120}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </label>
      <label>
        What happened?
        <textarea
          required
          disabled={busy}
          rows={5}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <LocationLabel reference={reference} />
      <div>
        <Action
          secondary
          icon={reference ? "edit" : "folder"}
          disabled={busy}
          onClick={() => setChoosing(true)}
        >
          {reference ? "Change" : "Add course or folder"}
        </Action>
        {reference ? (
          <Action
            icon="close"
            secondary
            disabled={busy}
            onClick={() => setReference(null)}
          >
            Remove
          </Action>
        ) : (
          <span>Optional</span>
        )}
      </div>
      <p>Only you and CourseHub admins can see this request.</p>
      {error && <p role="alert">{error}</p>}
      <Action
        icon="send"
        type="submit"
        disabled={busy || !subject.trim() || !text.trim()}
      >
        Send request
      </Action>
      {choosing && (
        <Picker
          api={api}
          onClose={() => setChoosing(false)}
          choose={(value) => {
            setReference(value);
            setChoosing(false);
          }}
        />
      )}
    </form>
  );
}

export function Requests({ api, open }) {
  const { result, error, reload, pager } = useRequests(api);
  return (
    <section>
      <h2>My requests</h2>
      {error ? (
        <p role="alert">
          {error}{" "}
          <Action icon="back" secondary onClick={reload}>
            Retry
          </Action>
        </p>
      ) : !result ? (
        <Loader text="Loading requests…" />
      ) : !result.total ? (
        <p>No requests yet.</p>
      ) : (
        result.items.map((item) => (
          <button
            className="request-link"
            key={item._id}
            onClick={() => open(item._id)}
          >
            <span>
              <strong>{item.subject}</strong>
              <small>
                {item.lastBy === "admin" ? "CourseHub admin" : "You"} ·{" "}
                {timeLabel(item.updated)}
              </small>
            </span>
            <HelpStatus status={item.status} />
          </button>
        ))
      )}
      {pager}
    </section>
  );
}
