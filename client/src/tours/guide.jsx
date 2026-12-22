import { Dialog } from "../components/ui/dialog";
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
          Couldn't save tour progress.{" "}
          <button className="ch-action secondary" onClick={() => save(section)}>
            Retry
          </button>
        </div>,
      );
    }
  };
}

export default function Guide({
  page,
  mobile,
  common,
  extra,
  close,
  ...options
}) {
  const [phase, setPhase] = useState(common ? "common" : "br");
  const save = useProgress();
  const end = (skip) => {
    if (options.practice || skip === undefined) {
      close();
      return;
    }
    const section = phase === "common" ? page : "br-" + page;
    save((mobile ? "mobile:" : "desktop:") + section);
    if (phase === "common" && extra) setPhase(skip ? "offer" : "br");
    else close();
  };
  if (phase === "offer")
    return (
      <Dialog ignoreBackdrop titleId="br-tour-offer" onClose={() => end(true)}>
        <div className="ch-dialog-form">
          <h2 id="br-tour-offer">BR tools</h2>
          <p>
            {page === "profile"
              ? "See how to review contributions."
              : "See how to manage course material."}
          </p>
          <div className="ch-dialog-actions tour-offer">
            <button className="ch-action secondary" onClick={() => end(true)}>
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
              >
                <path d="M5 4l12 8-12 8zM20 4v16" />
              </svg>{" "}
              Skip
            </button>
            <button className="ch-action" onClick={() => setPhase("br")}>
              Show me <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
      </Dialog>
    );
  return (
    <Section
      key={phase}
      page={page}
      mobile={mobile}
      close={end}
      brNext={phase === "common" && extra}
      {...options}
      brSection={phase === "br"}
    />
  );
}

// On short screens the full row can leave no room for the tour card
function stepTarget(step) {
  const target = document.querySelector('[data-tour="' + step.target + '"]');
  if (!target) return null;
  const height = window.innerHeight;
  if (
    step.target === "courses" &&
    (step.sample || target.offsetHeight > height - 240)
  )
    return target.querySelector(".coursecard") || target;
  if (height <= 500) {
    const control = {
      years: '[data-tour-slot="year"]',
      name: ".editDiv",
      contribution: ".file-link",
      rejected: ".state-tag",
      pending: ".verify",
    }[step.target];
    if (control) return target.querySelector(control) || target;
  }
  if (step.target === "file" && height <= 760)
    return (
      target.querySelector(height <= 640 ? ".view span" : ".file-preview") ||
      target
    );
  return target;
}

function Section({ page, mobile, close, brNext, restorePrevious, ...options }) {
  const replay = options.practice && page !== "dashboard";
  const [list] = useState(() => {
    const items = steps(page, { mobile, ...options });
    return replay
      ? items.map((step) => ({
          ...step,
          sample: page === "profile" ? "Sample profile" : "Sample course",
        }))
      : items;
  });
  const [index, move] = useState(0);
  const step = list[index];
  const latest = useRef();
  latest.current = close;
  const [paused, pause] = useState(false);
  const leave = useCallback((skip) => latest.current(skip), []);
  useLayoutEffect(() => {
    if (replay) {
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const x = window.scrollX,
      y = window.scrollY,
      focus = document.activeElement;
    return () => {
      if (focus?.isConnected) focus.focus({ preventScroll: true });
      window.scrollTo({ top: y, left: x, behavior: "instant" });
    };
  }, [replay]);
  useLayoutEffect(() => {
    if (paused) {
      const watch = new MutationObserver(() => {
        if (!document.querySelector(".exam-schedule-overlay")) pause(false);
      });
      watch.observe(document.body, { childList: true, subtree: true });
      return () => watch.disconnect();
    }
    const target = stepTarget(step);
    if (!target?.getClientRects().length) {
      leave();
      return;
    }
    const previous =
      step.target === "previous" && !step.sample ? target.ariaExpanded : null;
    const cleanup = spotlight({
      target,
      step,
      brNext,
      index,
      length: list.length,
      leave,
      back: () => move(index - 1),
      next: () => (index + 1 === list.length ? leave(false) : move(index + 1)),
      pause: () => pause(true),
    });
    return () => {
      cleanup();
      if (previous !== null && target.isConnected)
        restorePrevious?.(previous === "true");
    };
  }, [index, step, paused, leave, list, restorePrevious, brNext]);
  return step.sample ? (
    <Sample
      page={page}
      mobile={mobile}
      target={step.target}
      replay={replay}
      {...options}
    />
  ) : null;
}
