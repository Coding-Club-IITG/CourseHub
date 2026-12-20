import { lazy, Suspense } from "react";
import Loader from "./components/loader";
import { useEffect, useSyncExternalStore } from "react";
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
import ErrorScreen from "./screens/error";

const Help = lazy(() => import("./screens/help"));

const App = () => {
  const mobile = useSyncExternalStore(subscribeToWidth, isPhone);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("fresh")) {
      rememberDestination(window.location.pathname);
      window.location.replace("/loading");
    }
  }, []);

  return (
    <div className="App">
      <ToastContainer {...notificationProps(mobile)} />
      <Router>
        <Routes>
          <Route path="/loading" element={<LoadingPage />} />
          <Route element={<PrivateRoutes />}>
            <Route element={<Dashboard />} path="dashboard" exact />
            <Route element={<ProfilePage />} path="profile" exact />
            <Route
              path="help"
              element={
                <Suspense fallback={<Loader />}>
                  <Help />
                </Suspense>
              }
            />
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
