import { HelpIcon } from "../../../../ui/help";
export default function Action({ icon, secondary, children, ...props }) {
  return (
    <button
      type="button"
      className={"ch-action help-button" + (secondary ? " secondary" : "")}
      {...props}
    >
      <HelpIcon name={icon} />
      {children}
    </button>
  );
}
