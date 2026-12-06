import { Link } from "react-router-dom";
import { getStoredAuthSession } from "../utils/auth.js";
import "../styles/privacyPolicy.css";

// Catch-all route: an unknown URL used to render a blank page.
const NotFoundPage = () => {
  const role = getStoredAuthSession()?.user?.role;
  const home = role === "admin" ? "/admin" : role ? "/client-dashboard" : "/";

  return (
    <div className="privacy-page">
      <main className="privacy-container">
        <header className="privacy-header">
          <h1>Page not found</h1>
          <p className="privacy-updated">The link may be broken, or the page may have moved.</p>
        </header>
        <Link to={home} className="privacy-back">
          &larr; {role ? "Back to your dashboard" : "Back to home"}
        </Link>
      </main>
    </div>
  );
};

export default NotFoundPage;
