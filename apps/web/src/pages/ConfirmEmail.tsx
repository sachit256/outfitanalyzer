import { useEffect, useMemo, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import FadeIn from "../components/FadeIn";
import { APP_STORE_URL, PLAY_STORE_URL, SUPPORT_EMAIL, hasAppStoreUrl } from "../config";
import { hasSupabaseConfig, supabase } from "../lib/supabase";
import { APP_BRAND } from "../../../../shared/brand";
import { AUTH_NATIVE_DEEP_LINK } from "../../../../shared/site";

type Status = "loading" | "success" | "error" | "awaiting" | "oauth";

function parseHashParams(): URLSearchParams {
  const hash = window.location.hash.replace(/^#/, "");
  return new URLSearchParams(hash);
}

function buildDeepLink(): string {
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

export default function ConfirmEmail() {
  const [status, setStatus] = useState<Status>("loading");
  const [detail, setDetail] = useState("");

  const deepLink = useMemo(() => buildDeepLink(), []);

  useEffect(() => {
    // OAuth return: prefer letting Expo openAuthSessionAsync capture this HTTPS URL.
    // Only deep-link to the installed app after a short delay (fallback).
    const query = new URLSearchParams(window.location.search);
    const hash = parseHashParams();
    const hasOAuthReturn =
      query.has("code") || hash.has("access_token") || hash.has("refresh_token");
    if (hasOAuthReturn && !query.get("token_hash")) {
      setStatus("oauth");
      // Immediate deep-link so Android Custom Tabs return to the app.
      window.location.replace(buildDeepLink());
      const t = window.setTimeout(() => {
        // keep oauth UI as fallback if deep link didn't leave this page
      }, 800);
      return () => window.clearTimeout(t);
    }

    let cancelled = false;

    async function confirmFromUrl() {
      if (!hasSupabaseConfig || !supabase) {
        setStatus("error");
        setDetail("Email verification is not configured on this site yet. Open the StyleSense AI app and sign in.");
        return;
      }

      const q = new URLSearchParams(window.location.search);
      const h = parseHashParams();

      const errorDescription =
        q.get("error_description") ?? h.get("error_description") ?? q.get("error") ?? h.get("error");

      if (errorDescription) {
        setStatus("error");
        setDetail(decodeURIComponent(errorDescription.replace(/\+/g, " ")));
        return;
      }

      const tokenHash = q.get("token_hash");
      const otpType = q.get("type") as EmailOtpType | null;

      if (tokenHash && otpType) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
        if (cancelled) return;
        if (error) {
          setStatus("error");
          setDetail(error.message);
          return;
        }
        setStatus("success");
        return;
      }

      setStatus("awaiting");
    }

    void confirmFromUrl();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <article className="section docsPage confirmPage">
      <FadeIn>
        <p className="kicker">ACCOUNT</p>

        {status === "loading" ? (
          <>
            <h1 className="docsTitle">Confirming your email…</h1>
            <p className="docsSubtitle">Hang tight — we are finishing verification for your {APP_BRAND.name} account.</p>
            <div className="confirmCard confirmCardNeutral" role="status">
              <p>This usually takes a few seconds.</p>
            </div>
          </>
        ) : null}

        {status === "oauth" ? (
          <>
            <h1 className="docsTitle">Returning to the app</h1>
            <p className="docsSubtitle">
              Google sign-in finished. If StyleSense AI did not open automatically, tap below.
            </p>
            <div className="cta-row confirmCtas">
              <a className="btn btn-primary" href={deepLink}>
                Open {APP_BRAND.name}
              </a>
            </div>
          </>
        ) : null}

        {status === "success" ? (
          <>
            <h1 className="docsTitle">Email verified</h1>
            <p className="docsSubtitle">Your account is ready. Head back to the app to sign in.</p>
            <div className="confirmCard confirmCardSuccess" role="status">
              <h2>What to do next</h2>
              <ol className="confirmSteps">
                <li>Open <strong>StyleSense AI</strong> on your phone.</li>
                <li>Tap <strong>Sign In</strong> and use the same email and password from signup.</li>
                <li>Start analyzing outfits, building your wardrobe, and trying AI looks.</li>
              </ol>
            </div>
            <div className="cta-row confirmCtas">
              <a className="btn btn-primary" href={PLAY_STORE_URL} target="_blank" rel="noreferrer">
                Get it on Google Play
              </a>
              {hasAppStoreUrl ? (
                <a className="btn btn-secondary" href={APP_STORE_URL} target="_blank" rel="noreferrer">
                  Download on App Store
                </a>
              ) : null}
            </div>
            <p className="muted confirmFootnote">
              You can close this browser tab — verification is complete on our side.
            </p>
          </>
        ) : null}

        {status === "awaiting" ? (
          <>
            <h1 className="docsTitle">Confirm your email</h1>
            <p className="docsSubtitle">
              We send a verification link when you create a {APP_BRAND.name} account.
            </p>
            <div className="confirmCard confirmCardNeutral">
              <h2>How it works</h2>
              <ol className="confirmSteps">
                <li>Check your inbox for a message from StyleSense AI.</li>
                <li>Tap <strong>Confirm your mail</strong> (or similar) in that email.</li>
                <li>You will land back here with a success message, then sign in inside the app.</li>
              </ol>
              <p className="confirmHint">
                Links open in your browser by design — the mobile app does not host this step.
              </p>
            </div>
          </>
        ) : null}

        {status === "error" ? (
          <>
            <h1 className="docsTitle">Could not verify email</h1>
            <p className="docsSubtitle">
              {detail || "This confirmation link may be expired, already used, or invalid."}
            </p>
            <div className="confirmCard confirmCardError" role="alert">
              <h2>Try this</h2>
              <ul>
                <li>Open StyleSense AI and sign in — your email may already be verified.</li>
                <li>If sign-in fails, sign up again or contact us for help.</li>
                <li>
                  Email{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}?subject=Email%20verification%20help`} className="link">
                    {SUPPORT_EMAIL}
                  </a>{" "}
                  if you are stuck.
                </li>
              </ul>
            </div>
            <div className="cta-row confirmCtas">
              <a className="btn btn-primary" href={PLAY_STORE_URL} target="_blank" rel="noreferrer">
                Open StyleSense AI
              </a>
            </div>
          </>
        ) : null}
      </FadeIn>
    </article>
  );
}
