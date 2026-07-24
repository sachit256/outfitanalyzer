import { Link } from "react-router-dom";
import FadeIn from "../components/FadeIn";
import { SUPPORT_EMAIL } from "../config";

export default function Terms() {
  return (
    <article className="section docsPage">
      <FadeIn>
        <p className="kicker">LEGAL</p>
        <h1 className="docsTitle">Terms of Use</h1>
        <p className="docsSubtitle">Licence · acceptable use · limitations</p>
        <p className="docsMeta">
          Effective January 2026. These Terms govern your use of StyleSense AI. Your app store licence may add further rules.
        </p>
      </FadeIn>

      <section className="docsSection">
        <h2>Acceptance</h2>
        <p>
          By installing or using the App (including signing in), you agree to these Terms and our{" "}
          <Link to="/privacy" className="link">
            Privacy Policy
          </Link>
          . If you disagree, stop using the App.
        </p>
      </section>

      <section className="docsSection">
        <h2>Licence</h2>
        <p>
          We grant you a personal, non-exclusive, non-transferable, revocable licence to install and run the officially
          distributed build on devices you own or control, for lawful personal styling and wardrobe-related use only.
        </p>
      </section>

      <section className="docsSection">
        <h2>Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>
            Bypass security, abuse automation against our servers, scrape beyond ordinary personal browsing, or reverse
            engineer the App beyond what compulsory law permits.
          </li>
          <li>Upload illegal, infringing, deceptive, sexually exploitative, hateful, or harassing material.</li>
          <li>Misrepresent identity or someone else’s likeness without permission where unlawful.</li>
          <li>
            Resell pooled access as an unauthorised API gateway, systematically harvest others’ content, or evade Premium
            or entitlement controls.
          </li>
        </ul>
      </section>

      <section className="docsSection">
        <h2>AI and generated output</h2>
        <p>
          Scores, images, captions, sliders, muse/DNA/coach commentary, previews (such as hairstyle or outfit try-on),
          dermatology/skin tools if surfaced, reminders, disclaimers neighbouring medical-style labels or percentages are
          illustrative and may be wrong — not medical, dermatological, legal, financial, or tailoring advice.
        </p>
      </section>

      <section className="docsSection">
        <h2>Intellectual property</h2>
        <p>
          You retain your photos and wording you originate. Aside from those materials needed to operate the Service,
          logos, onboarding content, codebase, integrations, default UI/branding assets, aggregated internal prompt
          scaffolding (excluding your verbatim input), and analogous materials belong to us or our licensors unless
          stated otherwise — subject only to licences you grant implicitly by uploading needed to operate the Service.
        </p>
      </section>

      <section className="docsSection">
        <h2>Disclaimers</h2>
        <p className="docsAllCaps">
          THE APP AND EVERYTHING IT PRODUCES ARE PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE.&quot; WE DISCLAIM
          IMPLIED WARRANTIES INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT WHERE LOCAL
          LAW LETS THOSE DISCLAIMER STAND.
        </p>
      </section>

      <section className="docsSection">
        <h2>Limitation of liability</h2>
        <p>
          To the fullest extent permitted by law, neither we nor our affiliates or suppliers shall be liable for
          indirect, incidental, consequential, punitive, special, or exemplary damages, or for lost profits, data,
          goodwill, or reliance losses tied to inaccurate AI outputs, outages, unauthorised access notwithstanding
          reasonable safeguards, or shopping-linked suggestions except where statutes forbid such exclusions. Aggregate
          liability capped at fees you paid for StyleSense-related subscriptions or one-time IAP to us within the
          preceding twelve months, or a small statutory nominal floor if no fees apply whichever is greater where
          required. Mandatory consumer protections in your country prevail over conflicting lines above where they
          conflict.
        </p>
      </section>

      <section className="docsSection">
        <h2>Indemnity</h2>
        <p>
          You will defend and indemnify StyleSense operators, affiliates, and personnel against reasonable third-party
          claims arising from your misuse of the Service, uploads that infringe or unlawfully misuse someone else’s
          likeness, or breach of these Terms excluding claims caused solely by our gross negligence or wilful misconduct
          where unlawful to waive.
        </p>
      </section>

      <section className="docsSection">
        <h2>Termination</h2>
        <p>
          We may suspend or terminate access after serious or repeated breaches. You may discontinue use anytime and sign
          out or{" "}
          <Link to="/delete-account" className="link">
            request account deletion
          </Link>
          . Survival sections (IP, disclaimers, limitations, indemnities where enforceable post-termination) persist as
          allowed.
        </p>
      </section>

      <section className="docsSection">
        <h2>Governing matters</h2>
        <p>
          Choice of venue and governing law follow your distributor storefront region unless otherwise published in
          storefront metadata; attempt good-faith resolution via{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="link">
            {SUPPORT_EMAIL}
          </a>{" "}
          before formal disputes where practical.
        </p>
      </section>

      <section className="docsSection">
        <h2>Changes</h2>
        <p>
          We may revise these Terms materially; continued use after in-app or storefront notice ordinarily signals
          acceptance absent stricter regimes (e.g. fresh click-through where required locally).
        </p>
      </section>

      <p className="docsMeta">
        Headings summarise topics only and have no independent legal effect beyond clarity. Questions?{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="link">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </article>
  );
}
