import { useEffect, useMemo, useState } from "react";
import FadeIn from "../components/FadeIn";
import { APP_BRAND } from "../../../../shared/brand";
import { AUTH_NATIVE_DEEP_LINK } from "../../../../shared/site";

function buildTargetDeepLink(): string {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || "";
  let app = params.get("app");
  if (app) {
    try {
      app = decodeURIComponent(app);
    } catch {
      // keep raw
    }
  }
  const targetBase = app || AUTH_NATIVE_DEEP_LINK;
  params.delete("app");
  const q = params.toString();
  const join = targetBase.includes("?") ? "&" : "?";
  return targetBase + (q ? join + q : "") + hash;
}

/**
 * Mobile Google OAuth bridge.
 * Supabase lands here with ?code=&app=<exp:// or rork-app://…>; we immediately
 * deep-link into the app so Android Custom Tabs can return control.
 */
export default function AuthNative() {
  const [showFallback, setShowFallback] = useState(false);
  const deepLink = useMemo(() => buildTargetDeepLink(), []);

  useEffect(() => {
    window.location.replace(deepLink);
    const t = window.setTimeout(() => setShowFallback(true), 800);
    return () => window.clearTimeout(t);
  }, [deepLink]);

  return (
    <article className="section docsPage confirmPage">
      <FadeIn>
        <p className="kicker">SIGN IN</p>
        <h1 className="docsTitle">Returning to the app</h1>
        <p className="docsSubtitle">
          {showFallback
            ? "If StyleSense AI did not open, tap the button below."
            : "Opening StyleSense AI…"}
        </p>
        {showFallback ? (
          <div className="cta-row confirmCtas">
            <a className="btn btn-primary" href={deepLink}>
              Open {APP_BRAND.name}
            </a>
          </div>
        ) : null}
      </FadeIn>
    </article>
  );
}
