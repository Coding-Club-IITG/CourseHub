import MicrosoftSignIn from "./components/microsoft-sign-in";
import SearchCourseButton from "./components/search-course-button";
import "./styles.scss";
import { useDispatch } from "react-redux";
import { useEffect } from "react";
import { LoginUser, LogoutUser } from "../../actions/user-actions";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { getUser, handleLogin } from "../../api/user";
import AddCourseModal from "./components/search-course-modal";
import Loader from "../../components/loader";
import { clearLegacySessionLocalCoursesCache } from "../../utils/frontend-cache";

const LandingPage = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        document.title = "CourseHub";
    }, []);
    useEffect(() => {
        clearLegacySessionLocalCoursesCache();
    }, []);

    const searchCourseShowModalHandler = (event) => {
        const collection = document.getElementsByClassName("add_modal");
        const contributionSection = collection[0];
        contributionSection.classList.add("show");
    };
    useEffect(() => {
        async function getAuth() {
            try {
                const { data } = await getUser();
                if (!data) {
                    dispatch(LogoutUser());
                    setLoading(false);
                    return;
                }
                if (data.needsCourseSync) {
                    setLoading(false);
                    return navigate("/loading");
                }
                dispatch(LoginUser(data));
                setLoading(false);
                navigate(`/dashboard`);
            } catch (error) {
                dispatch(LogoutUser());
                setLoading(false);
            }
        }
        getAuth();
    }, []);

    return loading ? (
        <div
            style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: "100vh",
                backgroundColor: "#f5f5f5",
            }}
        >
            <Loader text="Loading..." />
        </div>
    ) : (
        <>
            <section className="landing">
                <div className="top">
                    <div className="right"></div>
                </div>
                <div className="bottom">
                    <div className="content">
                        <div className="text">
                            <p>
                                Your go-to platform for all your academic needs. Get access to past
                                papers, lecture slides, assignments, tutorials, notes and more to
                                help you ace your exams
                            </p>
                        </div>
                        <div className="btn-container">
                            <MicrosoftSignIn setClicked={handleLogin} />
                            
                        </div>
                    </div>
                </div>
            </section>
            <AddCourseModal />
        </>
    );
};

export default LandingPage;
