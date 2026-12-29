import "./icon.css";

export default function Icon({ src, size = 18, className = "" }) {
  if (!src) return null;
  return (
    <i
      aria-hidden="true"
      className={`ch-icon ${className}`.trim()}
      style={{ width: size, height: size, maskImage: `url("${src}")` }}
    />
  );
}
