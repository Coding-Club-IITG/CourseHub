export function RejectionReason({ value, onChange }) {
  return (
    <label style={{ display: "block", marginTop: "1rem" }}>
      Optional feedback for the uploader
      <textarea
        value={value}
        rows={3}
        maxLength={500}
        onChange={(e) => onChange(e.target.value)}
        style={{
          display: "block",
          width: "100%",
          padding: "0.5rem",
          border: "1px solid currentColor",
          borderRadius: "0.5rem",
          margin: "0.5rem 0",
          color: "inherit",
          background: "transparent",
        }}
      />
      Visible only to the uploader for 30 days. Omit links.
    </label>
  );
}
