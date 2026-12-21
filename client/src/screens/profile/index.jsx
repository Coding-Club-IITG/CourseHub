import FrontBanner from "./components/profile-banner";
import Contributions from "./components/contributions";
import NavBar from "../../components/nav-bar";
import PageContent from "../../components/page-content";
import Footer from "../../components/footer";

export default function ProfilePage() {
  return (
    <div className="main-wrapper">
      <div>
        <NavBar />
        <PageContent>
          <FrontBanner />
          <Contributions />
        </PageContent>
      </div>
      <Footer />
    </div>
  );
}
