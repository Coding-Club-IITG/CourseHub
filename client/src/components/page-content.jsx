import { useState } from "react";
import { useOutletContext } from "react-router-dom";

export default function PageContent({ children, className, enter = "page" }) {
  const hasVisitedPage = useOutletContext();
  // A later update shouldn't animate an open view
  const [motion, setMotion] = useState(() => {
    if (
      hasVisitedPage &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return enter;
  });

  return (
    <main
      className={className}
      data-enter={motion}
      onAnimationEnd={(event) => {
        if (event.animationName === "page-enter") setMotion(undefined);
      }}
    >
      {children}
    </main>
  );
}
