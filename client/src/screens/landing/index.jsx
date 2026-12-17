import { ThemeButton } from "../../../../ui/navigation";
import MicrosoftSignIn from "./components/microsoft-sign-in";
import "./styles.scss";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { handleLogin } from "../../api/user";
import { rememberDestination } from "../../router-utils/destination";
import { clearLegacySessionLocalCoursesCache } from "../../utils/frontend-cache";

const LandingPage = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = "CourseHub";
    clearLegacySessionLocalCoursesCache();
  }, []);
  const signIn = () => {
    rememberDestination(pathname);
    handleLogin();
  };
  return (
    <section className="landing">
      <div className="top">
        <div
          className="right"
          role="img"
          aria-label="CourseHub by Coding Club IIT Guwahati"
        />
      </div>
      <div className="bottom">
        <div className="content">
          <div className="text">
            <p>
              Your go-to platform for all your academic needs. Get access to
              past papers, lecture slides, assignments, tutorials, notes and
              more to help you ace your exams
            </p>
          </div>
          <div className="btn-container">
            <MicrosoftSignIn setClicked={signIn} />
          </div>
        </div>
      </div>
      <ThemeButton placement="corner" />
    </section>
  );
};

export default LandingPage;
