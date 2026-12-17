import "./file-status.scss";
export function FileStatus({ verified }) {
  return (
    <span className={verified ? "state-tag approved" : "state-tag pending"}>
      {verified ? "Verified" : "Pending"}
    </span>
  );
}
