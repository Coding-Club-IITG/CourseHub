import Loader from "../../../ui/loader";
import { Notifications } from "../components/notifications";
import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { getUser } from "../api/user";
import { UpdateCourses } from "../actions/file-browser-actions";
import { fetchUserCoursesData } from "../api/course";
import {
  LoginUser,
  UpdateCurrentCourses,
  UpdateCourseHistory,
} from "../actions/user-actions";
import LandingPage from "../screens/landing";
import { rememberDestination, takeDestination } from "./destination";

export default function PrivateRoutes() {
  const loggedIn = useSelector((state) => state.user.loggedIn);
  const user = useSelector((state) => state.user.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [guest, setGuest] = useState(false);
  const [hasVisitedPage, setHasVisitedPage] = useState(false);
  useEffect(() => {
    // The root route only redirects. Wait for the first actual student page.
    if (loggedIn && pathname !== "/") setHasVisitedPage(true);
  }, [loggedIn, pathname]);

  useEffect(() => {
    if (loggedIn) return;
    let active = true;
    async function check() {
      try {
        const code = pathname.match(
          /^\/browse\/([a-z0-9._+-]{1,64})(?:\/|$)/i,
        )?.[1];
        const { data } = await getUser(code);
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
        const { initialCourse, ...profile } = data;
        dispatch(LoginUser(profile));
        if (profile.refresh?.current || profile.refresh?.history) {
          const { current, history } = fetchUserCoursesData(profile.refresh);
          current.then((rows) => {
            if (rows) dispatch(UpdateCurrentCourses(profile.sessionTag, rows));
          });
          history.then((rows) => {
            if (rows) dispatch(UpdateCourseHistory(profile.sessionTag, rows));
          });
        }
        if (initialCourse)
          dispatch(UpdateCourses({ ...initialCourse, requestedCode: code }));
        if (
          initialCourse &&
          code &&
          code.toUpperCase() !== initialCourse.code.toUpperCase()
        )
          return navigate(
            pathname.replace(
              /^\/browse\/[^/]+/,
              "/browse/" + encodeURIComponent(initialCourse.code),
            ),
            { replace: true },
          );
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
      <div className="session-loading">
        <Loader />
      </div>
    );
  return (
    <Notifications key={user.sessionTag} account={user._id}>
      <Outlet context={hasVisitedPage} />
    </Notifications>
  );
}
