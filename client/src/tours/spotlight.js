import { driver } from "driver.js";
import "driver.js/dist/driver.css";

function icon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const stroke = document.createElementNS(svg.namespaceURI, "path");
  stroke.setAttribute("d", path);
  svg.append(stroke);
  return svg;
}
function button(label, path, action) {
  const el = document.createElement("button");
  el.type = "button";
  el.append(icon(path), label);
  el.onclick = action;
  return el;
}

// Use Driver for placement and keep the section controls inside its focus boundary
export function spotlight({
  target,
  step,
  brNext,
  index,
  length,
  back,
  next,
  leave,
  pause,
}) {
  const last = index === length - 1;
  const label = !last ? "Next" : brNext ? "BR tools" : "Done";
  const stop = () => leave(true);
  let card, primary;
  const tour = driver({
    animate: false,
    smoothScroll: false,
    allowClose: false,
    allowKeyboardControl: false,
    overlayClickBehavior: "none",
    overlayOpacity: 0.66,
    stageRadius: 10,
    stagePadding: 6,
    disableActiveInteraction: !step.safe,
    popoverClass: "coursehub-tour",
    showButtons: ["next"],
    onDoneClick: next,
    onNextClick: next,
    steps: [
      {
        element: target,
        popover: { title: step.title, description: step.text },
      },
    ],
    onPopoverRender(p) {
      card = p.wrapper;
      primary = p.nextButton;
      const top = document.createElement("div");
      top.className = "tour-top";
      const progress = document.createElement("span");
      for (let i = 0; i < length; i++) {
        const dot = document.createElement("i");
        if (i <= index) dot.className = "filled";
        progress.append(dot);
      }
      progress.append(index + 1 + " of " + length);
      top.append(
        progress,
        button(
          brNext ? "Skip intro" : "Skip tour",
          "M5 4l12 8-12 8zM20 4v16",
          stop,
        ),
      );
      p.title.before(top);
      if (step.sample) {
        const badge = document.createElement("strong");
        badge.className = "tour-example";
        badge.textContent = step.sample;
        p.title.before(badge);
      }
      if (index) p.footerButtons.prepend(button("Back", "m15 5-7 7 7 7", back));
      primary.replaceChildren(label);
      if (last && !brNext) primary.prepend(icon("m4 12 5 5L20 6"));
      else primary.append(icon("m9 5 7 7-7 7"));
      primary.setAttribute("aria-label", label);
      if (!step.safe) card.setAttribute("aria-modal", "true");
      card.removeAttribute("aria-labelledby");
      card.setAttribute(
        "aria-label",
        (step.sample ? step.sample + ". " : "") +
          step.title +
          ", " +
          (index + 1) +
          " of " +
          length,
      );
    },
  });

  // Block page shortcuts and activation even if focus was moved by another component
  function guard(event) {
    const inside = card?.contains(event.target);
    const safe = step.safe && target.contains(event.target);
    if (event.type === "keydown") {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        stop();
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const controls = [...card.querySelectorAll("button")].filter(
          (b) => b.offsetWidth && !b.disabled,
        );
        if (step.safe) controls.push(target);
        const i = controls.indexOf(document.activeElement);
        controls[
          (i + (event.shiftKey ? -1 : 1) + controls.length) % controls.length
        ]?.focus({ preventScroll: true });
        return;
      }
      if ((inside || safe) && ["Enter", " "].includes(event.key)) return;
    } else if (inside || safe) {
      if (safe && step.target === "exams" && event.type === "click") pause();
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
  }
  const events = [
    "keydown",
    "click",
    "auxclick",
    "submit",
    "contextmenu",
    "dragstart",
    "drop",
  ];
  for (const type of events) window.addEventListener(type, guard, true);
  const observer = new MutationObserver(() => {
    if (!target.isConnected) leave();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  target.scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: "instant",
  });
  tour.drive();
  // Keep background controls out of the accessibility tree during modal steps
  const root = document.getElementById("root");
  const blockPage = !step.safe && root && !root.inert;
  if (blockPage) root.inert = true;
  const frame = requestAnimationFrame(() =>
    primary?.focus({ preventScroll: true }),
  );
  return () => {
    cancelAnimationFrame(frame);
    if (blockPage) root.inert = false;
    observer.disconnect();
    for (const type of events) window.removeEventListener(type, guard, true);
    tour.destroy();
  };
}
