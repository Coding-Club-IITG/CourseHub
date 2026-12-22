import { normalizeCode } from "../utils/user-courses";
import { useEffect, useState, useRef } from "react";
import { useSelector } from "react-redux";
import { isPhone, subscribeToWidth } from "../../../ui/feedback";
import { toast } from "../feedback";

// Freeze the layout and eligible sections for this visit
export default function PageTour({ page, course, replay, ...options }) {
  const user = useSelector((s) => s.user.user);
  const { tours = [] } = user;
  const [mobile] = useState(isPhone);

  const [visit] = useState(() => {
    if (replay)
      return { common: !options.br, extra: !!options.br, readOnly: false };
    const layout = mobile ? "mobile:" : "desktop:";
    const matches = (item) =>
      normalizeCode(item.code) === normalizeCode(course);
    const readOnly =
      !!course &&
      !user.courses?.some(matches) &&
      !user.previousCourses?.some((term) => term.courses?.some(matches));
    const common = !tours.includes(layout + page);
    const extra =
      options.br &&
      (page === "profile" || (!mobile && !readOnly)) &&
      !tours.includes(layout + "br-" + page);
    return { common, extra, readOnly };
  });
  const [active, setActive] = useState(visit.common || visit.extra);
  const finish = useRef();
  finish.current = () => {
    setActive(false);
    replay?.();
  };
  const [Guide, setGuide] = useState(null);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const unsubscribe = subscribeToWidth(() => finish.current());
    import("./guide")
      .then((module) => {
        if (
          !mounted ||
          document.querySelector(
            "dialog[open],.notice-panel,.course-search.open,.exam-schedule-overlay,.nav-menu:not([hidden])",
          )
        ) {
          if (mounted) finish.current();
          return;
        }
        setGuide(() => module.default);
      })
      .catch(() => {
        if (mounted) {
          finish.current();
          toast.warning("Couldn't load the tour. You can try again in Help.");
        }
      });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [active]);
  if (!active || !Guide) return null;
  return (
    <Guide
      page={page}
      mobile={mobile}
      {...options}
      {...visit}
      practice={!!replay}
      close={() => finish.current()}
    />
  );
}
