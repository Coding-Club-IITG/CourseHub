import Loader from "../../ui/loader";
import { takeDestination } from "./router-utils/destination";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getUser } from "./api/user";
import { toast } from "./feedback";
import { LoginUser, refreshCourses } from "./actions/user-actions";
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

      dispatch(LoginUser(user));
      refreshCourses(dispatch, user);
      navigate(takeDestination() || "/dashboard", { replace: true });
    }

    loadData();
    return () => {
      active = false;
    };
  }, [dispatch, navigate]);

  return (
    <div className="loading-page session-loading">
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
