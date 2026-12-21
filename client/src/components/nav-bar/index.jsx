import { Bell } from "../notifications";
import { toast } from "../../feedback";
import { takeDestination } from "../../router-utils/destination";
import { useState, useEffect, useRef, useId } from "react";
import { Link, NavLink } from "react-router-dom";
import { useDispatch } from "react-redux";
import { LogoutUser } from "../../actions/user-actions";
import server from "../../api/server";
import { LogOutButton, ThemeButton } from "../../../../ui/navigation";
import Logo from "../course-hub-logo";
import SearchBar from "./components/search-bar";
import "./styles.scss";
import "./course-hub-logo.scss";

export default function NavBar({ onShare }) {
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

  const logout = async () => {
    close();
    try {
      const response = await fetch(server + "/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok || !(await response.json()).success) {
        throw new Error("Logout failed");
      }
    } catch {
      toast.error("Couldn't confirm sign out. Please try again.");
      return;
    }
    takeDestination();
    dispatch(LogoutUser());
    window.location.replace("/");
  };
  const links = (mobile = false) => (
    <>
      <NavLink className="nav-link" to="/dashboard" onClick={close}>
        Dash<span className="dashboard-suffix">board</span>
      </NavLink>
      <NavLink className="nav-link" to="/profile" onClick={close}>
        Profile
      </NavLink>
      <NavLink data-tour="help" className="nav-link" to="/help" onClick={close}>
        Help
      </NavLink>
      {mobile && <ThemeButton placement="menu" />}
      <LogOutButton onClick={logout} />
    </>
  );
  return (
    <nav className="navbar" aria-label="Main">
      <div className="nav-content">
        <Link to="/dashboard" className="home-link" aria-label="CourseHub home">
          <Logo />
        </Link>
        <ThemeButton />
        <SearchBar />
        <Bell />
        <div className="navlinks desktop-nav">{links()}</div>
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
            data-tour="menu"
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
          <div className="mobile-menu nav-menu" hidden={!open} id={id}>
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
            {open && links(true)}
          </div>
        </div>
      </div>
    </nav>
  );
}
