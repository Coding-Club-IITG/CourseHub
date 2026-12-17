import { ThemeButton } from "../../../../ui/navigation";
import { Link } from "react-router-dom";
import "../../../../ui/missing-page.css";
import { useEffect } from "react";

const ErrorScreen = () => {
  useEffect(() => {
    document.title = "Page Not Found | CourseHub";
    return () => {
      document.title = "CourseHub";
    };
  }, []);

  return (
    <main className="missing-page">
      <strong>CourseHub · 404</strong>
      <h1>Page not found</h1>
      <p>Check the link or return to CourseHub.</p>
      <Link to="/" replace>
        Go home
      </Link>
      <ThemeButton placement="corner" />
    </main>
  );
};

export default ErrorScreen;
