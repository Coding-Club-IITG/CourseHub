import Icon from "../../../../ui/icon";
import clock from "@/assets/icons/clock.svg";
import "./file-status.scss";
export function FileStatus({ verified, pill = false }) {
  return (
    <span
      className={`state-tag ${verified ? "approved" : "pending"}${pill ? " pill" : ""}`}
    >
      {pill && !verified && <Icon src={clock} size={14} />}
      {verified ? "Verified" : "Pending"}
    </span>
  );
}
