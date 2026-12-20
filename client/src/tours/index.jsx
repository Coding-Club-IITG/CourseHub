import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { isPhone, subscribeToWidth } from "../../../ui/feedback";
import { toast } from "../feedback";

// Freeze the layout and eligible sections for this visit
export default function PageTour({ page, ...options }) {
  const { tours = [] } = useSelector((s) => s.user.user);
  const [mobile] = useState(isPhone);
  const [active, setActive] = useState(
    () => !tours.includes((mobile ? "mobile:" : "desktop:") + page),
  );
  const [Guide, setGuide] = useState(null);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const unsubscribe = subscribeToWidth(() => setActive(false));
    import("./guide")
      .then((module) => {
        if (
          !mounted ||
          document.querySelector(
            "dialog[open],.notice-panel,.course-search.open,.exam-schedule-overlay,.nav-menu:not([hidden])",
          )
        )
          return;
        setGuide(() => module.default);
      })
      .catch(() => {
        if (mounted)
          toast.warning("Couldn’t load the tour. You can try again in Help.");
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
      close={() => setActive(false)}
    />
  );
}
