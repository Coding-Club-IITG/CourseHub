import { takeDestination } from "./router-utils/destination";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUser } from "./api/user";
import { fetchUserCoursesData } from "./api/course";
import { toast } from "./feedback";
import Loader from "./components/loader";
import { LoginUser } from "./actions/user-actions";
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

      try {
        const { courses, previousCourses } = await fetchUserCoursesData(user);
        user.courses = courses;
        user.previousCourses = previousCourses;
      } catch (err) {
        console.error("Failed to fetch courses:", err);
        user.courses = user.courses || [];
        user.previousCourses = user.previousCourses || [];
      }

      if (!active) return;
      dispatch(LoginUser(user));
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
