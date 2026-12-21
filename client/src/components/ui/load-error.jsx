import { useId } from "react";
import "./load-error.scss";

export default function LoadError({ message, onRetry }) {
  const messageId = useId();
  return (
    <div className="load-error">
      <p id={messageId} role="alert">
        {message}
      </p>
      <button
        type="button"
        className="ch-action"
        aria-describedby={messageId}
        onClick={onRetry}
      >
        Retry
      </button>
    </div>
  );
}
