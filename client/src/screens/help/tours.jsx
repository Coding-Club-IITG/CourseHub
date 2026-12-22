import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { isPhone, subscribeToWidth } from "../../../../ui/feedback";
import { HelpIcon } from "../../../../ui/help";
import PageTour from "../../tours";
import { courseListsReady } from "../../utils/user-courses";
import { toast } from "../../feedback";

const pages = [
  ["dashboard", "Dashboard", "dashboard"],
  ["browse", "Browse", "folder"],
  ["files", "Files", "file"],
  ["profile", "Profile", "profile"],
];
const tools = [
  ["br-browse", "Years and folders", "folder"],
  ["br-files", "Publishing files", "file"],
  ["br-profile", "Reviewing contributions", "check"],
];

export default function Tours() {
  const mobile = useSyncExternalStore(subscribeToWidth, isPhone);
  const br = useSelector((s) => s.user.user.isBR);
  const ready = useSelector((s) => courseListsReady(s.user.user));
  const [practice, setPractice] = useState(null);
  const navigate = useNavigate();
  const { state } = useLocation();
  const dashboard = useRef();
  const launch = useRef();
  useEffect(() => {
    if (state?.fromPractice) dashboard.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (practice || !launch.current) return;
    const { button, top } = launch.current;
    launch.current = null;
    window.scrollTo({ top, behavior: "instant" });
    button.focus({ preventScroll: true });
  }, [practice]);
  function go(event, id) {
    if (id === "dashboard") {
      if (!ready) {
        toast.warning(
          "Your courses aren't ready yet. Try again or reload the page.",
        );
        return;
      }
      navigate("/dashboard", {
        replace: true,
        state: { practice: performance.timeOrigin },
      });
      return;
    }
    launch.current = { button: event.currentTarget, top: window.scrollY };
    setPractice(id);
  }
  function finish() {
    setPractice(null);
  }
  function row([id, label, icon]) {
    return (
      <button
        key={id}
        ref={id === "dashboard" ? dashboard : null}
        className="tour-link"
        aria-label={"Go to " + label + " tour"}
        onClick={(event) => go(event, id)}
      >
        <HelpIcon name={icon} />
        <strong>{label}</strong>Go
        <HelpIcon name="next" />
      </button>
    );
  }
  const extra = practice?.startsWith("br-");
  return (
    <div>
      <section>
        <h2>Tours</h2>
        {pages.map(row)}
      </section>
      {br && (
        <section>
          <h2>BR tours</h2>
          {tools.slice(mobile ? 2 : 0).map(row)}
        </section>
      )}
      {practice && (
        <PageTour
          page={practice.replace(/^br-/, "")}
          br={extra}
          replay={finish}
          empty
        />
      )}
    </div>
  );
}
