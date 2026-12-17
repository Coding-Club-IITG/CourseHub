import "./load-error.scss";
export default function LoadError({ message, onRetry }) {
  return (
    <div className="load-error">
      <p role="alert">{message}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
