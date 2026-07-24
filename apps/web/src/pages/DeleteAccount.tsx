import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import FadeIn from "../components/FadeIn";
import { SUPPORT_EMAIL } from "../config";

type Status = "idle" | "submitting" | "success" | "error";

export default function DeleteAccount() {
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    if (data.get("bot-field")) {
      setStatus("success");
      return;
    }

    setStatus("submitting");
    setErrorMessage("");

    try {
      const body = new URLSearchParams();
      data.forEach((value, key) => {
        if (typeof value === "string") body.append(key, value);
      });

      const response = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });

      if (!response.ok) throw new Error("Submission failed");
      setStatus("success");
      form.reset();
    } catch {
      setStatus("error");
      setErrorMessage(
        `We could not submit the form automatically. Email ${SUPPORT_EMAIL} with subject “Account deletion request” and include the email on your StyleSense AI account.`,
      );
    }
  }

  return (
    <article className="section docsPage">
      <FadeIn>
        <p className="kicker">ACCOUNT</p>
        <h1 className="docsTitle">Delete your StyleSense AI account</h1>
        <p className="docsSubtitle">
          Request permanent deletion of your app account and associated data. This page is public and does not require
          installing the app.
        </p>
      </FadeIn>

      <section className="docsSection">
        <h2>Deactivate vs delete</h2>
        <p>
          <strong>Sign out</strong> in the app stops cloud sync on that device and limits further on-device processing
          until you sign in again. That is temporary deactivation of your session — it does not erase your account.
        </p>
        <p>
          <strong>Account deletion</strong> permanently removes your StyleSense AI account and associated personal data
          from our systems, subject to the retention notes below. Use the form on this page to request deletion.
        </p>
      </section>

      <section className="docsSection">
        <h2>What we delete</h2>
        <p>When we process a verified deletion request for StyleSense AI, we remove:</p>
        <ul>
          <li>Your authentication account (sign-in credentials)</li>
          <li>Profile details and profile / reference photos stored for the app</li>
          <li>Wardrobe items and related wardrobe images</li>
          <li>Saved outfit analyses and analysis photos</li>
          <li>In-app notification preferences and notification history tied to your user id</li>
          <li>AI credit / entitlement rows tied to your user id</li>
        </ul>
      </section>

      <section className="docsSection">
        <h2>What may be retained</h2>
        <p>We may retain limited records where required for legitimate purposes, for example:</p>
        <ul>
          <li>Payment, fraud-prevention, or tax records for Premium purchases (for the period required by law)</li>
          <li>Aggregated or de-identified analytics that no longer identify you</li>
          <li>Information we must keep under a legal hold or lawful request</li>
        </ul>
        <p>
          See our{" "}
          <Link to="/privacy" className="link">
            Privacy Policy
          </Link>{" "}
          for more detail.
        </p>
      </section>

      <section className="docsSection">
        <h2>Before you request deletion</h2>
        <ul>
          <li>
            If you have an active Premium subscription or in-app purchase managed by Google Play, cancel it in the Play
            Store subscription settings so billing stops.
          </li>
          <li>Deletion is permanent. You will need a new account to use StyleSense AI again.</li>
          <li>We aim to complete verified requests within 30 days.</li>
        </ul>
      </section>

      <section className="docsSection deleteFormSection" id="request">
        <h2>Request account deletion</h2>
        <p>
          Submit the form below. We will verify the request against the email on your StyleSense AI account and process
          deletion. Prefer email? Write to{" "}
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Account%20deletion%20request`} className="link">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>

        {status === "success" ? (
          <div className="formSuccess" role="status">
            <h3>Request received</h3>
            <p>
              Thanks — your deletion request was submitted. We will follow up at the email you provided if we need to
              verify ownership, and aim to complete deletion within 30 days.
            </p>
          </div>
        ) : (
          <form
            className="deleteForm"
            name="account-deletion"
            method="POST"
            data-netlify="true"
            data-netlify-honeypot="bot-field"
            onSubmit={handleSubmit}
          >
            <input type="hidden" name="form-name" value="account-deletion" />
            <p className="honeypot" aria-hidden="true">
              <label>
                Don’t fill this out: <input name="bot-field" tabIndex={-1} autoComplete="off" />
              </label>
            </p>

            <label className="formField">
              <span>Email on your StyleSense AI account</span>
              <input type="email" name="email" required autoComplete="email" placeholder="you@example.com" />
            </label>

            <label className="formField">
              <span>Name (optional)</span>
              <input type="text" name="name" autoComplete="name" placeholder="Your name" />
            </label>

            <label className="formField">
              <span>Additional details (optional)</span>
              <textarea
                name="details"
                rows={4}
                placeholder="Anything that helps us locate your account"
              />
            </label>

            <label className="formCheck">
              <input type="checkbox" name="confirm" value="yes" required />
              <span>
                I understand this request is for permanent deletion of my StyleSense AI account and associated data.
              </span>
            </label>

            {status === "error" ? (
              <p className="formError" role="alert">
                {errorMessage}
              </p>
            ) : null}

            <button className="btn btn-primary formSubmit" type="submit" disabled={status === "submitting"}>
              {status === "submitting" ? "Submitting…" : "Submit deletion request"}
            </button>
          </form>
        )}
      </section>
    </article>
  );
}
