import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "../feedback";
import { privateApi } from "../../../ui/private-api";
import server from "../api/server";
import { steps } from "./steps";
import { spotlight } from "./spotlight";
import Sample from "./sample";
import "./styles.scss";

function useProgress() {
  const dispatch = useDispatch();
  const { _id, sessionTag } = useSelector((s) => s.user.user);
  return async function save(section) {
    try {
      await privateApi(server + "/api/user", _id)("/tours", { section }, "PUT");
      dispatch({ type: "TOUR_SEEN", payload: { section, sessionTag } });
    } catch {
      toast.error(
        <div>
          Couldn’t save tour progress.{" "}
          <button className="ch-action secondary" onClick={() => save(section)}>
            Retry
          </button>
        </div>,
      );
    }
  };
}

export default function Guide({ page, mobile, close, ...options }) {
  const [list] = useState(() => steps(page, { mobile, ...options }));
  const [index, move] = useState(0);
  const step = list[index];
  const save = useProgress();
  const latest = useRef();
  latest.current = { close, save };
  const [paused, pause] = useState(false);
  const leave = useCallback(
    (skip) => {
      const { save, close } = latest.current;
      if (skip !== undefined) save((mobile ? "mobile:" : "desktop:") + page);
      close();
    },
    [page, mobile],
  );
  useLayoutEffect(() => {
    const x = window.scrollX,
      y = window.scrollY,
      focus = document.activeElement;
    return () => {
      if (focus?.isConnected) focus.focus({ preventScroll: true });
      window.scrollTo({ top: y, left: x, behavior: "instant" });
    };
  }, []);
  useLayoutEffect(() => {
    if (paused) {
      const watch = new MutationObserver(() => {
        if (!document.querySelector(".exam-schedule-overlay")) pause(false);
      });
      watch.observe(document.body, { childList: true, subtree: true });
      return () => watch.disconnect();
    }
    const root = step.sample
      ? document.querySelector(".tour-sample")
      : document;
    const target = root?.querySelector('[data-tour="' + step.target + '"]');
    if (!target?.getClientRects().length) {
      leave();
      return;
    }
    const previous = step.target === "previous" ? target.ariaExpanded : null;
    const cleanup = spotlight({
      target,
      step,
      index,
      length: list.length,
      leave,
      back: () => move(index - 1),
      next: () => (index + 1 === list.length ? leave(false) : move(index + 1)),
      pause: () => pause(true),
    });
    return () => {
      cleanup();
      if (
        previous !== null &&
        target.isConnected &&
        target.ariaExpanded !== previous
      )
        target.click();
    };
  }, [index, step, paused, leave, list]);
  return step.sample ? (
    <Sample page={page} mobile={mobile} {...options} />
  ) : null;
}
