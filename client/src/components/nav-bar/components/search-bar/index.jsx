import "./styles.scss";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { courseOptions, matchCourses } from "../../../../utils/user-courses";

export default function SearchBar() {
  const [short, setShort] = useState(() => window.innerWidth < 1100);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1099px)");
    const change = () => setShort(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const user = useSelector((state) => state.user.user);
  const options = useMemo(() => courseOptions(user), [user]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef(null),
    trigger = useRef(null);
  const list = useId();
  const navigate = useNavigate();
  const matches = open ? matchCourses(options, query) : [];
  const selected = matches[active] ? active : 0;
  const term = query.trim();

  const show = () => {
    setOpen(true);
    requestAnimationFrame(() => input.current?.focus());
  };
  const dismiss = () => {
    if (trigger.current.offsetWidth) trigger.current.focus();
    else input.current.focus();
    setOpen(false);
  };

  useEffect(() => {
    const shortcut = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        show();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const choose = (course) => {
    setOpen(false);
    setQuery("");
    setActive(0);
    input.current.blur();
    navigate("/browse/" + encodeURIComponent(course.code));
  };
  const openCatalog = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
    navigate("/dashboard", { state: { catalogQuery: term } });
  };
  const onKeyDown = (e) => {
    // Enter may still be confirming a character in the search box
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      dismiss();
      return;
    }
    if (e.target !== input.current) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (!open) show();
      else if (matches[selected]) choose(matches[selected]);
      else openCatalog();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      if (!matches.length) return;
      const next =
        (selected + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
        matches.length;
      setActive(next);
      document
        .getElementById(list + "-" + next)
        ?.scrollIntoView({ block: "nearest" });
    }
  };
  return (
    <div
      role="search"
      className={`course-search ${open ? "open" : ""}`}
      data-tour="search"
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="phone-search"
        aria-label="Find course"
        aria-expanded={open}
        onClick={() => (open ? dismiss() : show())}
      />
      <div className="search-box">
        <input
          role="combobox"
          ref={input}
          value={query}
          aria-label="Find your courses"
          placeholder={short ? "Courses" : "Find by code or course name"}
          autoComplete="off"
          aria-expanded={open}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={
            matches.length ? list + "-" + selected : undefined
          }
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
        />
        <kbd>Ctrl K</kbd>
        <button
          type="button"
          className="close-search"
          aria-label="Close search"
          onClick={dismiss}
        >
          ×
        </button>
      </div>
      {open && (
        <div className="search-results">
          <div role="status">
            {!term
              ? "Your courses"
              : !matches.length
                ? "No match in your courses"
                : matches.length +
                  " matching course" +
                  (matches.length === 1 ? "" : "s")}
          </div>
          <div role="listbox" id={list} aria-label="Your courses">
            {matches.map(({ code, name, group }, i) => (
              <button
                key={code}
                type="button"
                className="search-match"
                id={list + "-" + i}
                role="option"
                tabIndex={-1}
                aria-selected={i === selected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(matches[i])}
              >
                <strong>{code}</strong>
                <span>{name}</span>
                <small>{group}</small>
              </button>
            ))}
          </div>
          <button
            className="search-match catalog-search"
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={openCatalog}
          >
            {term
              ? `Find “${term}” in Add Course`
              : "Search the course catalog"}
            <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
    </div>
  );
}
