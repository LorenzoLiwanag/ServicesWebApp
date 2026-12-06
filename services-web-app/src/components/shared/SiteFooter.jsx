import { Link, useLocation } from "react-router-dom";
import "../../styles/shared/siteFooter.css";

// Minimal footer on every public and customer page (audit S9). Admin has its own shell.
const SiteFooter = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith("/admin")) return null;

  return (
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} Works For You</span>
      <nav aria-label="Footer">
        <Link to="/privacy-policy">Privacy policy</Link>
        <Link to="/#contact">Contact us</Link>
      </nav>
    </footer>
  );
};

export default SiteFooter;
