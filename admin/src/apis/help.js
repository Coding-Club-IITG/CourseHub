import { useEffect, useState } from "react";
import { privateApi } from "../../../ui/private-api";
import { API_BASE_URL } from "./server";

export const helpApi = privateApi(API_BASE_URL + "api/admin/help");
const changed = "help-queue-changed";
export const refreshCount = () => window.dispatchEvent(new Event(changed));

export function useHelpCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let seq = 0;
    function refresh() {
      if (document.hidden) return;
      const n = ++seq;
      helpApi("/count")
        .then((data) => {
          if (n === seq) setCount(data.count);
        })
        .catch(() => {});
    }
    refresh();
    window.addEventListener(changed, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      seq++;
      window.removeEventListener(changed, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return count;
}
