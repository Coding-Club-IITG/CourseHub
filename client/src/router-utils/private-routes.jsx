import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { getUser } from "../api/user";
import { LoginUser } from "../actions/user-actions";
import Loader from "../components/loader";
import LandingPage from "../screens/landing";
import { rememberDestination, takeDestination } from "./destination";

export default function PrivateRoutes() {
  const loggedIn = useSelector((state) => state.user.loggedIn);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [guest, setGuest] = useState(false);
  useEffect(() => {
    if (loggedIn) return;
    let active = true;
    async function check() {
      try {
        const { data } = await getUser();
        if (!active) return;
        if (!data) {
          setGuest(true);
          return;
        }
        const saved = takeDestination();
        const destination =
          pathname === "/dashboard" || pathname === "/" ? saved : pathname;
        if (data.needsCourseSync) {
          rememberDestination(destination);
          navigate("/loading", { replace: true });
          return;
        }
        dispatch(LoginUser(data));
        if (destination && destination !== pathname)
          navigate(destination, { replace: true });
      } catch {
        if (active) setGuest(true);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [loggedIn, pathname, dispatch, navigate]);
  if (!loggedIn)
    return guest ? (
      <LandingPage />
    ) : (
      <div className="session-loading" role="status">
        <Loader />
      </div>
    );
  return <Outlet />;
}
