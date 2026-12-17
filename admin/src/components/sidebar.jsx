import Masthead from "./masthead";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "react-router-dom";
import {
  FaBars,
  FaBook,
  FaTimes,
  FaLink,
  FaUserGraduate,
  FaExclamationTriangle,
  FaCalendarAlt,
  FaClock,
} from "react-icons/fa";
import { adminLogout } from "@/apis/auth";

const navItems = [
  { label: "Students", to: "/admin/students", icon: FaUserGraduate },
  { label: "Courses", to: "/admin/courses", icon: FaBook },
  { label: "Course Linking", to: "/admin/course-linking", icon: FaLink },
  {
    label: "Courses Without BR",
    to: "/admin/courses-without-br",
    icon: FaExclamationTriangle,
  },
  { label: "Pending Approvals", to: "/admin/pending-approvals", icon: FaClock },
  { label: "Exam Dates", to: "/admin/exam-dates", icon: FaCalendarAlt },
];

const Sidebar = () => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const activePath =
    pathname.replace(/\/$/, "") === "/admin" ? "/admin/students" : pathname;

  const handleLogout = async () => {
    try {
      await adminLogout();
    } catch (err) {
      console.error("Logout failed", err);
    }
    window.location.href = "/admin/login";
  };

  return (
    <div
      className="sticky top-0 z-30 md:contents"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <Masthead>
        <Button
          variant="ghost"
          className="hidden md:inline-flex ml-auto bg-neutral-800"
          onClick={handleLogout}
        >
          Logout
        </Button>
        <Button
          ref={toggle}
          variant="ghost"
          className="md:hidden ml-auto bg-neutral-800 px-2"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <FaTimes aria-hidden="true" />
          ) : (
            <FaBars aria-hidden="true" />
          )}
          {open ? "Close" : "Menu"}
        </Button>
      </Masthead>
      <aside
        id="admin-menu"
        className={`bg-white border-r max-h-[calc(100dvh-4rem)] flex-col md:sticky md:top-0 md:max-h-dvh md:flex ${open ? "flex" : "hidden"}`}
      >
        {/* Nav */}
        <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1.5">
            {navItems.map(({ label, to, icon: Icon }) => {
              const isActive =
                activePath === to || activePath.startsWith(to + "/");
              return (
                <li key={to}>
                  <Link
                    to={to}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 min-h-11 px-3 py-2 rounded-lg ${isActive ? "bg-brand text-black font-bold" : "text-gray-700 hover:bg-gray-100"}`}
                  >
                    {" "}
                    <Icon aria-hidden="true" className="shrink-0 size-4" />
                    <span className="text-sm">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <Button
          className="md:hidden m-3"
          variant="outline"
          onClick={handleLogout}
        >
          Logout
        </Button>
      </aside>
    </div>
  );
};

export default Sidebar;
