import FrontBanner from "./components/profile-banner";
import Contri_section from "./components/contributions";
import { Fragment } from "react";
import NavBar from "../../components/nav-bar";
import Footer from "../../components/footer";
import "./styles.scss";

const ProfilePage = () => {
    return (
        <Fragment>
            <div className={"main-wrapper"}>
                <div>
                    <NavBar />
                    <FrontBanner />
                    <Contri_section />
                </div>
                <div>
                    <Footer />
                </div>
            </div>
        </Fragment>
    );
};
export default ProfilePage;
