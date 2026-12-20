import AccessPage from "./components/access-page";
import { Button } from "./components/ui/button";
import { BrowserRouter as Router, Link, Route, Routes } from "react-router-dom";
import { Navigate } from "react-router-dom";
import Operations from "./pages/operations";
import Students from "./pages/students";
import Courses from "./pages/courses";
import CourseLinking from "./pages/course-linking";
import PrivateRoute from "./router-utils/private-routes";
import Login from "./pages/login";
import { lazy, Suspense, useSyncExternalStore } from "react";
import {
  notificationProps,
  isPhone,
  subscribeToWidth,
} from "../../ui/feedback";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../ui/feedback.css";
import CourseDashboard from "./pages/course-dashboard";
import Semester from "./pages/semester";
import { semesterPath } from "./apis/reminders";
import PendingApprovals from "./pages/pending-contributions";

const HelpQueue = lazy(() => import("./pages/help"));
const Announcements = lazy(() => import("./pages/announcements"));

const adminPages = [
  ["/admin/", Operations],
  ["/admin/operations", Operations],
  ["/admin/students", Students],
  ["/admin/help", HelpQueue],
  ["/admin/announcements", Announcements],
  ["/admin/courses", Courses],
  ["/admin/courses/:code", CourseDashboard],
  ["/admin/course-linking", CourseLinking],
  [
    "/admin/courses-without-br",
    () => <Navigate replace to="/admin/courses?br=missing" />,
  ],
  [semesterPath, Semester],
  ["/admin/pending-approvals", PendingApprovals],
];

function App() {
  const mobile = useSyncExternalStore(subscribeToWidth, isPhone);
  return (
    <Router>
      <div className="min-h-screen bg-(--ch-canvas)">
        <div className="mx-auto">
          <Routes>
            {adminPages.map(([path, Page]) => (
              <Route
                key={path}
                path={path}
                element={
                  <PrivateRoute>
                    <Suspense fallback={<p role="status">Loading…</p>}>
                      <Page />
                    </Suspense>
                  </PrivateRoute>
                }
              />
            ))}
            <Route path="/admin/login" element={<Login />} />
            <Route
              path="*"
              element={
                <AccessPage>
                  <div>
                    <span className="text-sm text-muted-foreground">
                      Error 404
                    </span>
                    <h1 className="text-3xl font-bold tracking-tight">
                      Page not found
                    </h1>
                    <p className="mt-1 text-muted-foreground">
                      Check the address or return to the student directory.
                    </p>
                  </div>
                  <Button asChild className="w-full">
                    <Link to="/admin/students" replace>
                      Back to Students
                    </Link>
                  </Button>
                </AccessPage>
              }
            />
          </Routes>
        </div>
        <ToastContainer {...notificationProps(mobile)} />
      </div>
    </Router>
  );
}

export default App;
