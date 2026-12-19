import { useEffect, useRef, useState } from "react";

export function useReviewPages(loaded) {
  const [pages, setPages] = useState([null]);
  const cursor = pages.at(-1);
  const headingRef = useRef(null);
  const focusOnLoad = useRef(false);

  function navigate(next) {
    focusOnLoad.current = true;
    setPages(next);
  }

  // Wait for the requested page before moving keyboard focus
  useEffect(() => {
    if (!focusOnLoad.current || loaded?.cursor !== cursor || loaded.error)
      return;
    focusOnLoad.current = false;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "start" });
  }, [cursor, loaded]);

  return {
    headingRef,
    page: {
      cursor,
      number: pages.length,
      back: () => navigate(pages.slice(0, -1)),
      forward: (next) => navigate([...pages, next]),
    },
  };
}
