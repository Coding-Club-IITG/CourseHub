import { takeDestination } from "../../router-utils/destination";
import { useState, useEffect, useRef, useId } from "react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { LogoutUser } from "../../actions/user-actions";
import server from "../../api/server";
import Logo from "../course-hub-logo";
import SearchBar from "./components/search-bar";
import "./styles.scss";
import "./course-hub-logo.scss";
import "./components/nav-link/styles.scss";

export default function NavBar({ browse = false, onShare }) {
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const toggle = useRef(null);
  const id = useId();
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!menu.current?.contains(event.target)) close();
    };
    const phone = window.matchMedia("(max-width: 768px)");
    document.addEventListener("pointerdown", outside);
    phone.addEventListener("change", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      phone.removeEventListener("change", close);
    };
  }, [open]);

  const logout = () => {
    close();
    takeDestination();
    dispatch(LogoutUser());
    window.location.href = `${server}/api/auth/logout`;
  };
  const links = (
    <>
      <Link className="nav-link" to="/dashboard" onClick={close}>
        Dashboard
      </Link>
      <Link className="nav-link" to="/profile" onClick={close}>
        Profile
      </Link>
      <button type="button" className="nav-link" onClick={logout}>
        Log Out
      </button>
    </>
  );
  return (
    <nav className={browse ? "nav-browse" : "navbar"} aria-label="Main">
      <div className="nav-content">
        <Link to="/dashboard" className="home-link" aria-label="CourseHub home">
          <Logo />
        </Link>
        {!browse && <SearchBar />}
        <div className="navlinks desktop-nav">{links}</div>
        <div
          className="phone-nav"
          ref={menu}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) close();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) {
              close();
              toggle.current.focus();
            }
          }}
        >
          <button
            type="button"
            className="mobile-menu-toggle"
            ref={toggle}
            aria-label="Navigation menu"
            aria-controls={id}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span
              className={open ? "three-dots cross" : "three-dots"}
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </span>
          </button>
          <div className="mobile-menu" hidden={!open} id={id}>
            {open && onShare && (
              <button
                className="nav-link"
                type="button"
                onClick={() => {
                  close();
                  toggle.current.focus();
                  onShare();
                }}
              >
                Share
              </button>
            )}
            {open && links}
          </div>
        </div>
      </div>
    </nav>
  );
}
