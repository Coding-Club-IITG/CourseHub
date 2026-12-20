import { takeDestination } from "./router-utils/destination";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUser } from "./api/user";
import { fetchUserCoursesData } from "./api/course";
import { toast } from "./feedback";
import Loader from "./components/loader";
import { LoginUser, UpdateCourseHistory } from "./actions/user-actions";
import { useDispatch } from "react-redux";

const LoadingPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  useEffect(() => {
    let active = true;
    async function loadData() {
      let user;
      try {
        const { data } = await getUser();
        if (!active) return;
        user = data;
      } catch (err) {
        if (!active) return;
        console.error("Failed to fetch user:", err);
        toast.error("Session expired. Please log in again.");
        return navigate("/", { replace: true });
      }

      if (!user || !user.rollNumber) {
        toast.error("Invalid user data. Please log in again.");
        return navigate("/", { replace: true });
      }

      const { current, history } = fetchUserCoursesData(user.refresh);
      const courses = await current;
      if (!active) return;
      dispatch(
        LoginUser({
          ...user,
          courses: courses ?? user.courses ?? [],
          refresh: courses ? { ...user.refresh, current: false } : user.refresh,
        }),
      );
      // The reducer checks the session if history arrives after navigation
      history.then((previous) => {
        if (previous) dispatch(UpdateCourseHistory(user.sessionTag, previous));
      });
      navigate(takeDestination() || "/dashboard", { replace: true });
    }

    loadData();
    return () => {
      active = false;
    };
  }, [dispatch, navigate]);

  return (
    <div className="loading-page session-loading" role="status">
      <Loader
        text={
          <>
            Fetching your courses
            <br />
            This may take up to a minute
          </>
        }
      />
    </div>
  );
};

export default LoadingPage;
