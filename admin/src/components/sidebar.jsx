import { useHelpCount } from "@/apis/help";
import { Reminders } from "@/apis/reminders";
import { toast } from "../feedback";
import { LogOutButton, ThemeButton } from "../../../ui/navigation";
import Masthead from "./masthead";
import { useContext, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "react-router-dom";
import { FaDiscord } from "react-icons/fa";
import { FiMenu, FiX } from "react-icons/fi";
import { adminLogout } from "@/apis/auth";

const groups = [
  [
    "Directory",
    [
      ["Operations", "operations"],
      ["Students", "students"],
      ["Courses", "courses"],
      ["Help requests", "help"],
      ["Announcements", "announcements"],
    ],
  ],
  [
    "Course tools",
    [
      ["Pending approvals", "pending-approvals"],
      ["Course linking", "course-linking"],
      ["Semester", "semester"],
    ],
  ],
];

function DiscordStatus({ online }) {
  return (
    <div className="mt-auto pt-3">
      <div role="status" className="webhook">
        <FaDiscord aria-hidden="true" />
        Discord
        <b className={online ? "online" : "offline"}>
          {online ? "Online" : "Offline"}
        </b>
      </div>
    </div>
  );
}

const Sidebar = () => {
  const helpCount = useHelpCount();
  const { data, error } = useContext(Reminders);
  const count = data?.counts.reduce((sum, t) => sum + t.count, 0) ?? 0;
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const activePath =
    pathname.replace(/\/$/, "") === "/admin" ? "/admin/operations" : pathname;

  const handleLogout = async () => {
    try {
      const result = await adminLogout();
      if (!result.success) throw new Error("Logout failed");
    } catch {
      toast.error("Couldn't confirm sign out. Please try again.");
      return;
    }
    window.location.replace("/admin/login");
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
        <div className="hidden md:contents">
          <ThemeButton />
          <div className="ml-auto">
            <LogOutButton onClick={handleLogout} />
          </div>
        </div>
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
                    {path === "help" && helpCount > 0 && (
                      <span
                        className="semester-count"
                        aria-label={helpCount + " requests need a reply"}
                      >
                        {helpCount}
                      </span>
                    )}
                    {path === "semester" && count > 0 && (
                      <span
                        className="semester-count"
                        aria-label={count + " reminders due"}
                      >
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="nav-menu md:hidden">
            <ThemeButton placement="menu" />
            <LogOutButton onClick={handleLogout} />
          </div>
          {(data || error) && <DiscordStatus online={!error && data?.online} />}
        </nav>
      </aside>
    </div>
  );
};

export default Sidebar;
