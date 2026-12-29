import Icon from "../../../../ui/icon";
import logo from "./assets/coding-club.svg";
import github from "@/assets/icons/github.svg";
import instagram from "@/assets/icons/instagram.svg";
import linkedin from "@/assets/icons/linkedin.svg";
import globe from "@/assets/icons/globe.svg";
import "./styles.scss";

const Footer = () => {
  return (
    <footer className="footer-container">
      <p className="footer-text">Designed, Developed and Maintained by</p>

      <div className="footer-content">
        <div className="social-links left-links">
          <a
            href="https://github.com/Coding-Club-IITG"
            aria-label="GitHub"
            target="_blank"
            rel="noopener noreferrer"
            className="link-item"
          >
            <span>GitHub</span>
            <Icon src={github} size={20} />
          </a>
          <a
            href="https://linkedin.com/company/coding-club-iitg"
            aria-label="LinkedIn"
            target="_blank"
            rel="noopener noreferrer"
            className="link-item"
          >
            <span>LinkedIn</span>
            <Icon src={linkedin} size={20} />
          </a>
        </div>

        <div className="lockup">
          <img
            src={logo}
            alt=""
            width="40"
            height="52"
            className="lockup-icon"
          />
          <div className="lockup-text">
            <span className="club-name">Coding Club</span>
            <span className="insti-name">IIT Guwahati</span>
          </div>
        </div>

        <div className="social-links right-links">
          <a
            href="https://instagram.com/codingclubiitg"
            aria-label="Instagram"
            target="_blank"
            rel="noopener noreferrer"
            className="link-item"
          >
            <Icon src={instagram} size={20} />
            <span>Instagram</span>
          </a>
          <a
            href="https://codingclub.in"
            aria-label="Coding Club website"
            target="_blank"
            rel="noopener noreferrer"
            className="link-item"
          >
            <Icon src={globe} size={20} />
            <span>Website</span>
          </a>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
