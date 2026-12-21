import "./loader.css";

export default function Loader({ text = "Loading…" }) {
  return (
    <span className="ch-loader" role="status">
      <span>{text}</span>
    </span>
  );
}
