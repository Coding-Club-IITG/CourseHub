import Masthead from "./masthead";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "react-router-dom";
import { FiMenu, FiX } from "react-icons/fi";
import { adminLogout } from "@/apis/auth";

const groups = [
  [
    "Directory",
    [
      ["Students", "students"],
      ["Courses", "courses"],
      ["Courses Without BR", "courses-without-br"],
    ],
  ],
  [
    "Course tools",
    [
      ["Pending approvals", "pending-approvals"],
      ["Course linking", "course-linking"],
      ["Exam dates", "exam-dates"],
    ],
  ],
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
          className="hidden md:inline-flex ml-auto bg-neutral-800 text-white hover:bg-neutral-700"
          onClick={handleLogout}
        >
          Log out
        </Button>
        <Button
          ref={toggle}
          variant="ghost"
          className="md:hidden ml-auto bg-neutral-800 text-white hover:bg-neutral-700 px-3"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? <FiX aria-hidden="true" /> : <FiMenu aria-hidden="true" />}
          {open ? "Close" : "Menu"}
        </Button>
      </Masthead>
      <aside
        id="admin-menu"
        className={`admin-sidebar ${open ? "open" : ""}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <nav aria-label="Admin">
          {groups.map(([group, items]) => (
            <div key={group}>
              <h2 className="px-3.5 pt-6 pb-2.5 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                {group}
              </h2>
              {items.map(([label, path]) => {
                const to = "/admin/" + path;
                const active =
                  activePath === to || activePath.startsWith(to + "/");
                return (
                  <Link
                    key={path}
                    to={to}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          ))}
          <Button
            variant="ghost"
            className="md:hidden justify-start w-full"
            onClick={handleLogout}
          >
            Log out
          </Button>
        </nav>
      </aside>
    </div>
  );
};

export default Sidebar;
