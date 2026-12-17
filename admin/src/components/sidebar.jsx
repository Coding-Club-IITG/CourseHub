import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "react-router-dom";
import {
  FaBars,
  FaBook,
  FaTimes,
  FaLayerGroup,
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
    <aside
      className="sticky top-0 z-30 flex max-h-dvh shrink-0 flex-col border-r border-gray-200/60 bg-white shadow-lg md:h-screen md:w-72 md:bg-white/80 md:backdrop-blur-sm"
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
      {/* Brand */}
      <div className="flex items-center justify-between px-4 py-3 md:px-6 md:py-5 border-b border-gray-200/60">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-md">
            <FaLayerGroup className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text text-transparent">
              Admin
            </div>
            <div className="text-xs text-gray-500">CourseHub</div>
          </div>
        </div>
        <Button
          ref={toggle}
          variant="outline"
          className="md:hidden"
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
      </div>
      <div
        id="admin-menu"
        className={`min-h-0 flex-1 flex-col md:flex ${open ? "flex" : "hidden"}`}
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
                    className={`group flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 border ${
                      isActive
                        ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white border-blue-600 shadow-md"
                        : "bg-white/70 hover:bg-blue-50/80 text-gray-700 border-gray-200/60"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        isActive
                          ? "text-white"
                          : "text-blue-700/70 group-hover:text-blue-800"
                      }`}
                    />
                    <span className="text-sm font-medium">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200/60 text-xs text-gray-500 flex items-center justify-between">
          <span>© {new Date().getFullYear()} CourseHub</span>
          <button
            onClick={handleLogout}
            className="text-blue-600 hover:text-blue-800 text-sm"
          >
            Logout
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
