import axios from "axios";
import content from "../api/content-client";
import { LogoutUser } from "../actions/user-actions";

export function watchSession(store) {
  let current = null;
  let leaving = false;
  const key = "coursehub.sessionChanged";
  let channel;
  function reset() {
    if (leaving) return;
    leaving = true;
    store.dispatch(LogoutUser());
    window.location.reload();
  }

  const change = (tag) => {
    if (tag !== current) reset();
  };
  try {
    channel = new BroadcastChannel(key);
    channel.onmessage = ({ data }) => change(data);
  } catch {
    window.addEventListener("storage", (event) => {
      if (event.key === key && event.newValue) change(event.newValue);
    });
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) reset();
  });
  store.subscribe(() => {
    const { loggedIn, user } = store.getState().user;
    const next = loggedIn ? user.sessionTag : null;
    if (next === current || leaving) return;
    current = next;
    if (channel) channel.postMessage(next);
    else {
      try {
        localStorage.setItem(key, next || "logout");
        localStorage.removeItem(key);
      } catch {
        // Private browsing can block both storage and BroadcastChannel
      }
    }
  });

  for (const client of [axios, content]) {
    client.interceptors.response.use(
      (response) => {
        if (leaving) throw new Error("Session changed");
        return response;
      },
      (error) => {
        const response = error.response;
        if (
          current &&
          (response?.status === 401 ||
            (response?.status === 403 &&
              (response.data?.message === "Not Authenticated" ||
                response.data?.message === "Not authorized as BR")))
        )
          reset();
        return Promise.reject(error);
      },
    );
  }
}
