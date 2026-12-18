import { useEffect, useState } from "react";
import { getRejections } from "../../../../api/contribution";
import LoadError from "../../../../components/ui/load-error";

export default function Rejections() {
  const [rows, setRows] = useState([]);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    getRejections()
      .then(({ data }) => {
        if (active) setRows(Array.isArray(data) ? data : null);
      })
      .catch(() => {
        if (active) setRows(null);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (!rows)
    return (
      <LoadError
        message="Couldn’t load private feedback."
        onRetry={() => retry((v) => v + 1)}
      />
    );
  if (!rows.length) return null;
  return (
    <details className="contribution-hint">
      <summary>
        Private review feedback · {rows.length} rejected in the last 30 days
      </summary>
      <ul>
        {rows.map(({ at, reason }, i) => (
          <li key={at + i}>
            <time dateTime={at}>
              {new Date(at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </time>{" "}
            · Rejected{reason && " · " + reason}
          </li>
        ))}
      </ul>
    </details>
  );
}
