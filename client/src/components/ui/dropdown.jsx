import Icon from "../../../../ui/icon";
import chevron from "@/assets/icons/chevron-down.svg";
import { useEffect, useId, useRef, useState } from "react";
import "./dropdown.scss";

export default function Dropdown({
  label,
  value,
  onValueChange,
  options,
  disabled = false,
}) {
  const id = useId();
  const [active, setActive] = useState(null);
  const trigger = useRef(null);
  const selected = options.findIndex((item) => item.value === value);
  const unavailable = disabled || !options.length;
  const open = !unavailable && !!options[active];
  const close = () => setActive(null);
  useEffect(() => {
    if (open)
      document
        .getElementById(id + "-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, id, active]);
  const choose = (index) => {
    close();
    if (!unavailable && options[index]) onValueChange(options[index].value);
    trigger.current?.focus();
  };
  function onKeyDown(event) {
    if (unavailable) return;
    switch (event.key) {
      case "ArrowDown":
        setActive(open ? (active + 1) % options.length : 0);
        break;
      case "ArrowUp":
        setActive(
          open
            ? (active + options.length - 1) % options.length
            : options.length - 1,
        );
        break;
      case "Home":
        setActive(0);
        break;
      case "End":
        setActive(options.length - 1);
        break;
      case "Enter":
      case " ":
        if (open) choose(active);
        else setActive(Math.max(0, selected));
        break;
      case "Escape":
        close();
        break;
      case "Tab":
        close();
        return;
      default:
        return;
    }
    event.preventDefault();
  }
  const current = options[selected];
  return (
    <div className="coursehub-dropdown">
      <button
        type="button"
        role="combobox"
        ref={trigger}
        className="coursehub-dropdown__trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + "-" + active : undefined}
        disabled={unavailable}
        onBlur={close}
        onKeyDown={onKeyDown}
        onClick={() => (open ? close() : setActive(Math.max(0, selected)))}
      >
        <span>{current?.shortLabel || current?.label || label}</span>
        <Icon src={chevron} size={16} />
      </button>
      <div hidden={!open} role="listbox" aria-label={label} id={id}>
        {open &&
          options.map((option, i) => (
            <div
              role="option"
              key={option.value}
              id={id + "-" + i}
              aria-selected={selected === i}
              className={active === i ? "focused" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              {option.label}
            </div>
          ))}
      </div>
    </div>
  );
}
