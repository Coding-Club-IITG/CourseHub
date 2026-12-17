import { useState, useEffect, useSyncExternalStore } from "react";
import BrowseScreen from "./screens/browse";
import Dashboard from "./screens/dashboard";
import { rememberDestination } from "./router-utils/destination";
import LoadingPage from "./loading.jsx";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import PrivateRoutes from "./router-utils/private-routes";
import ProfilePage from "./screens/profile";

import {
  notificationProps,
  isPhone,
  subscribeToWidth,
} from "../../ui/feedback";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../ui/feedback.css";
import { useSelector, useDispatch } from "react-redux";
import ErrorScreen from "./screens/error";
import { LoadLocalCourses } from "./actions/user-actions";
import {
  migrateLegacyLocalCoursesFromSession,
  readLocalCoursesCache,
} from "./utils/frontend-cache";

const App = () => {
  const mobile = useSyncExternalStore(subscribeToWidth, isPhone);
  const [initial, setInitial] = useState(true);
  const isLoggedIn = useSelector((state) => state.user.loggedIn);
  const dispatch = useDispatch();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("fresh")) {
      rememberDestination(window.location.pathname);
      window.location.replace("/loading");
      return;
    }

    if (!initial) return;

    try {
      const cleanedCourses = migrateLegacyLocalCoursesFromSession();
      const fromLocal = readLocalCoursesCache();
      const bootstrapCourses =
        cleanedCourses.length > 0 ? cleanedCourses : fromLocal;
      if (bootstrapCourses.length > 0) {
        dispatch(LoadLocalCourses(bootstrapCourses));
      }
    } catch (error) {
      console.error("Error loading local courses:", error);
    }
  }, [initial, dispatch]);

  useEffect(() => {
    if (initial && isLoggedIn) {
      setInitial(false);
    }
  }, [isLoggedIn, initial]);

  return (
    <div className="App">
      <ToastContainer {...notificationProps(mobile)} />
      <Router>
        <Routes>
          <Route path="/loading" element={<LoadingPage />} />
          <Route element={<PrivateRoutes />}>
            <Route element={<Dashboard />} path="dashboard" exact />
            <Route element={<ProfilePage />} path="profile" exact />
            <Route element={<BrowseScreen isMobile={mobile} />} path="browse" />
            <Route
              element={<BrowseScreen isMobile={mobile} />}
              path="browse/:code"
            />
            <Route
              element={<BrowseScreen isMobile={mobile} />}
              path="browse/:code/:folderId"
            />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
          </Route>
          <Route element={<ErrorScreen />} path="*" />
        </Routes>
      </Router>
    </div>
  );
};

export default App;
