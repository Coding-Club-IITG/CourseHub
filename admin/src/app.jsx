import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import Sidebar from "./components/sidebar";
import CoursesWithoutBR from "./pages/courses-without-br";
import Students from "./pages/students";
import Courses from "./pages/courses";
import CourseLinking from "./pages/course-linking";
import PrivateRoute from "./router-utils/private-routes";
import Login from "./pages/login";
import { ToastContainer } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import CourseDashboard from "./pages/course-dashboard";
import ExamDates from "./pages/exam-dates";
import PendingApprovals from "./pages/pending-contributions";

function App() {
    return (
        <Router>
            <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
                <div className="mx-auto flex">
                    <Sidebar />
                    <main className="flex-1 min-h-screen">
                        <Routes>
                            <Route path = "/admin/courses/:code" element = {
                                <PrivateRoute>
                                    <CourseDashboard/>
                                </PrivateRoute>
                            }/>
                            <Route path="/admin/login" element={<Login />} />
                            <Route
                                path="/admin/"
                                element={
                                    <PrivateRoute>
                                        <Students />
                                    </PrivateRoute>
                                }
                            />
                            <Route
                                path="/admin/students"
                                element={
                                    <PrivateRoute>
                                        <Students />
                                    </PrivateRoute>
                                }
                            />
                            <Route
                                path="/admin/courses"
                                element={
                                    <PrivateRoute>
                                        <Courses />
                                    </PrivateRoute>
                                }
                            />
                            <Route
                                path="/admin/course-linking"
                                element={
                                    <PrivateRoute>
                                        <CourseLinking />
                                    </PrivateRoute>
                                }
                            />
                            <Route
                                path="/admin/courses-without-br"
                                element={
                                    <PrivateRoute>
                                        <CoursesWithoutBR />
                                    </PrivateRoute>
                                }
                            />
                            <Route
                                path="/admin/exam-dates"
                                element={
                                    <PrivateRoute>
                                        <ExamDates />
                                    </PrivateRoute>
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
                            <Route
                                path = "/admin/pending-approvals"
                                element = {
                                    <PrivateRoute>
                                        <PendingApprovals/> 
                                    </PrivateRoute>
                                }
                            />
                        </Routes>
                    </main>
                </div>
                <ToastContainer position="bottom-right" autoClose={5000}/>
            </div>
        </Router>
    );
}

export default App;