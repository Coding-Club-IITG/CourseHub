import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import CoursesWithoutBR from "./pages/courses-without-br";
import Students from "./pages/students";
import Courses from "./pages/courses";
import CourseLinking from "./pages/course-linking";
import PrivateRoute from "./router-utils/private-routes";
import Login from "./pages/login";
import { useSyncExternalStore } from "react";
import {
  notificationProps,
  isPhone,
  subscribeToWidth,
} from "../../ui/feedback";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../../ui/feedback.css";
import CourseDashboard from "./pages/course-dashboard";
import ExamDates from "./pages/exam-dates";
import PendingApprovals from "./pages/pending-contributions";

const adminPages = [
  ["/admin/", Students],
  ["/admin/students", Students],
  ["/admin/courses", Courses],
  ["/admin/courses/:code", CourseDashboard],
  ["/admin/course-linking", CourseLinking],
  ["/admin/courses-without-br", CoursesWithoutBR],
  ["/admin/exam-dates", ExamDates],
  ["/admin/pending-approvals", PendingApprovals],
];

function App() {
  const mobile = useSyncExternalStore(subscribeToWidth, isPhone);
  return (
    <Router>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
        <div className="mx-auto flex flex-col md:flex-row">
          <Routes>
            {adminPages.map(([path, Page]) => (
              <Route
                key={path}
                path={path}
                element={
                  <PrivateRoute>
                    <Page />
                  </PrivateRoute>
                }
              />
            ))}
            <Route
              path="/admin/login"
              element={
                <main className="flex-1">
                  <Login />
                </main>
              }
            />
            <Route
              path="*"
              element={
                <div className="p-10">
                  <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-200/60 p-10">
                    Page Not Found
                  </div>
                </div>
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
