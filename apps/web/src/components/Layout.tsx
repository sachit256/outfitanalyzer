import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { APP_BRAND } from "../../../../shared/brand";
import { APP_STORE_URL, PLAY_STORE_URL, SUPPORT_EMAIL, hasAppStoreUrl } from "../config";

export default function Layout({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === "/";

  const closeMenu = () => setMobileMenuOpen(false);

  const homeSection = (hash: string) => (isHome ? hash : `/${hash}`);

  return (
    <div className="page">
      <div className="bg-orb bg-orb-a" />
      <div className="bg-orb bg-orb-b" />

      <header className="navWrap">
        <div className="nav section">
          <Link to="/" className="brand" onClick={closeMenu}>
            <img className="brandIcon" src="/app-icon.png" alt="" width={28} height={28} />
            {APP_BRAND.name}
          </Link>

          <button
            type="button"
            className="menuBtn"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? "Close" : "Menu"}
          </button>

          <nav className={`navLinks ${mobileMenuOpen ? "open" : ""}`}>
            {isHome ? (
              <>
                <a href="#features" onClick={closeMenu}>Features</a>
                <a href="#live-data" onClick={closeMenu}>Live Data</a>
                <a href="#faq" onClick={closeMenu}>FAQ</a>
                <a href="#download" onClick={closeMenu}>Download</a>
              </>
            ) : (
              <>
                <Link to={homeSection("#features")} onClick={closeMenu}>Features</Link>
                <Link to={homeSection("#download")} onClick={closeMenu}>Download</Link>
                <NavLink to="/privacy" onClick={closeMenu}>Privacy</NavLink>
                <NavLink to="/delete-account" onClick={closeMenu}>Delete account</NavLink>
              </>
            )}
            <a
              className="btn btn-primary navStoreBtn"
              href={hasAppStoreUrl ? APP_STORE_URL : PLAY_STORE_URL}
              target="_blank"
              rel="noreferrer"
              onClick={closeMenu}
            >
              {hasAppStoreUrl ? "App Store" : "Google Play"}
            </a>
          </nav>
        </div>
      </header>

      <main>{children}</main>

      <footer className="footer">
        <div className="footerBrand">
          <span>{APP_BRAND.name}</span>
          <span className="footerMuted">AI personal stylist</span>
        </div>
        <nav className="footerLinks" aria-label="Legal">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/delete-account">Delete account</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>Contact</a>
        </nav>
      </footer>
    </div>
  );
}
