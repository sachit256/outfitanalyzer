import { Link } from "react-router-dom";
import FadeIn from "../components/FadeIn";
import { SUPPORT_EMAIL } from "../config";

export default function Privacy() {
  return (
    <article className="section docsPage">
      <FadeIn>
        <p className="kicker">LEGAL</p>
        <h1 className="docsTitle">Privacy Policy</h1>
        <p className="docsSubtitle">How we handle your information</p>
        <p className="docsMeta">
          Effective January 2026 · StyleSense AI (&quot;we&quot;, &quot;us&quot;, &quot;the App&quot;) —
          This policy supplements any in-app disclosures and storefront terms you agreed to when installing the App.
        </p>
      </FadeIn>

      <section className="docsSection">
        <h2>Overview</h2>
        <p>
          We build StyleSense AI to help you analyse style and try looks while respecting your data.
          By using the App with an account or cloud features, you confirm you have reviewed this Policy.
        </p>
      </section>

      <section className="docsSection">
        <h2>Information we may process</h2>
        <p>Depending how you use the App we may handle:</p>
        <ul>
          <li>Account details when you sign up (e.g. email, display name where collected).</li>
          <li>Profile photo and wardrobe / analysis images when you upload or analyse them.</li>
          <li>
            Cloud-hosted app data tied to your account when sync is enabled (e.g. wardrobe items or saved analyses you store).
          </li>
          <li>Device-related data typical of mobile SDKs — to keep the App secure and stable.</li>
          <li>In-app interactions; analytics may appear in aggregated form where configured.</li>
        </ul>
      </section>

      <section className="docsSection">
        <h2>How we use information</h2>
        <p>
          To deliver AI analysis, previews (e.g. try-on, hair try-on), syncing and saved results, authenticate you,
          enforce security, comply with law, communicate service updates where permitted, and improve the product in
          line with aggregated or de-identified usage.
        </p>
      </section>

      <section className="docsSection">
        <h2>AI &amp; third-party processors</h2>
        <p>
          Some features rely on inference and tooling partners (including image-edit routes where applicable).
          Your prompts/images may transit their systems solely to fulfil the requested feature — not sold for unrelated
          profiling in the absence of consent where required by law.
        </p>
      </section>

      <section className="docsSection">
        <h2>Retention &amp; your choices</h2>
        <p>
          You can replace or delete your profile photo from Profile in many setups, revoke permissions in device settings,
          and sign out — which limits future processing on-device unless you reconnect. Stored cloud records typically
          follow deletion when you delete your account or request erasure according to backend policies and legal holds.
        </p>
        <p>
          To request account and associated data deletion, use our{" "}
          <Link to="/delete-account" className="link">
            account deletion page
          </Link>
          .
        </p>
      </section>

      <section className="docsSection">
        <h2>Children</h2>
        <p>
          The App is not directed at children under 13 / below the age digital consent varies by region requires.
          Do not permit minors to submit personal data contrary to governing rules.
        </p>
      </section>

      <section className="docsSection">
        <h2>International transfers</h2>
        <p>
          Your data may be processed in countries where we or subprocessors operate. We use safeguards appropriate for
          those transfers as required where you live.
        </p>
      </section>

      <section className="docsSection">
        <h2>Updates</h2>
        <p>
          We may revise this Policy. Material changes should be signaled in-app when practical; continuing to use
          StyleSense AI after posting updates constitutes acknowledgement unless local law demands explicit consent steps.
        </p>
      </section>

      <section className="docsSection">
        <h2>Contact</h2>
        <p>
          For privacy-related enquiries, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="link">
            {SUPPORT_EMAIL}
          </a>{" "}
          or use Profile → Send Feedback in the App. Statutory contact details supplied in the storefront listing remain
          effective where applicable law requires them alongside this overview.
        </p>
      </section>

      <p className="docsMeta">
        Plain-language summary — not a waiver of storefront EULA/terms; read{" "}
        <Link to="/terms" className="link">
          Terms of Use
        </Link>{" "}
        for license and liability clauses.
      </p>
    </article>
  );
}
