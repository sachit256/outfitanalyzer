import { useEffect } from "react";
import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { APP_BRAND, APP_FEATURES } from "../../../../shared/brand";
import shotMain from "../../../../attached_assets/Simulator Screenshot - iPhone 16e - 2026-07-07 at 23.19.19.png";
import shotBack from "../../../../attached_assets/Simulator Screenshot - iPhone 16e - 2026-07-07 at 23.19.13.png";
import shotMini from "../../../../attached_assets/Simulator Screenshot - iPhone 16e - 2026-07-07 at 23.19.22.png";
import FadeIn from "../components/FadeIn";
import { APP_STORE_URL, PLAY_STORE_URL, SUPPORT_EMAIL, hasAppStoreUrl } from "../config";

const SCREENSHOTS = [shotMain, shotBack, shotMini] as const;

const FAQS = [
  {
    q: "What does StyleSense AI do?",
    a: "It analyzes outfits, suggests improvements, offers virtual try-ons, and helps you organize your wardrobe.",
  },
  {
    q: "Do I need to upload my photo every time?",
    a: "No. Add a Profile photo once and reuse it for hair, outfit, and face-preserving style tools. Older app builds that still show Avatar + AI Reference should update from the Play Store.",
  },
  {
    q: "Where can I download the app?",
    a: hasAppStoreUrl
      ? "StyleSense AI is available on Google Play and the App Store. Use the download buttons on this site."
      : "StyleSense AI is available on Google Play. Use Get it on Google Play on this site to install.",
  },
  {
    q: "Is my wardrobe saved?",
    a: "Yes. Wardrobe scans are synced with your account so your items stay available across sessions.",
  },
] as const;

const LIVE_STYLE_DATA = [
  { depth: "Top", value: "91", unit: "%", label: "Confidence", badge: "LIVE" },
  { depth: "Fit", value: "88", unit: "%", label: "Silhouette balance", badge: "STRONG" },
  { depth: "Color", value: "84", unit: "%", label: "Palette harmony", badge: "GOOD" },
  { depth: "Occasion", value: "93", unit: "%", label: "Context match", badge: "ON POINT" },
] as const;

const LIVE_RECOMMENDATIONS = [
  { label: "Swap sneakers for loafers", state: "instant upgrade" },
  { label: "Add structured outer layer", state: "recommended" },
  { label: "Use warm-gold accessory", state: "high impact" },
] as const;

const LIVE_METRICS = [
  { value: "130+", label: "Style checks weekly" },
  { value: "4", label: "Core scoring dimensions" },
  { value: "14", label: "Day look-planning signals" },
  { value: "Global", label: "Coverage with cloud sync" },
  { value: "Free", label: "Download on Google Play" },
] as const;

function FeatureVisual({ id }: { id: string }) {
  if (id === "wardrobe") {
    return (
      <div className="featureVisual wardrobeVisual" aria-hidden>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span
            key={i}
            className="wardrobeTile"
            animate={{ opacity: [0.35, 1, 0.35], scale: [0.94, 1, 0.94] }}
            transition={{
              duration: 2.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.18,
            }}
          />
        ))}
      </div>
    );
  }

  if (id === "hair") {
    return (
      <div className="featureVisual hairVisual" aria-hidden>
        <div className="hairFace" />
        <motion.div
          className="hairWipe"
          animate={{ x: ["-8%", "108%"] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.6 }}
        />
        <motion.span
          className="hairBadge"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        >
          TRY-ON
        </motion.span>
      </div>
    );
  }

  if (id === "analysis") {
    return (
      <div className="featureVisual analysisVisual" aria-hidden>
        <motion.div
          className="scanLine"
          animate={{ top: ["8%", "78%"] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="scoreChip"
          animate={{ scale: [0.96, 1.04, 0.96] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          9.1
        </motion.span>
      </div>
    );
  }

  return (
    <div className="featureVisual editsVisual" aria-hidden>
      <div className="editHalf editBefore" />
      <motion.div
        className="editDivider"
        animate={{ x: ["-20%", "20%", "-20%"] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="editHalf editAfter" />
    </div>
  );
}

export default function Home() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace("#", "");
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  return (
    <>
      <section id="top" className="hero section">
        <div className="heroCopy">
          <FadeIn>
            <div className="heroPills">
              <span>AI ANALYSIS</span>
              <span>WARDROBE</span>
              <span>TRY-ON</span>
            </div>
            <p className="kicker">{APP_BRAND.name.toUpperCase()}</p>
            <h1 className="heroTitle">
              Stop Guessing.
              <br />
              Dress by Style.
            </h1>
            <p className="subtitle heroSub">
              Before you post, buy, or head out, check what your style is saying.
              StyleSense AI gives live outfit analysis, confidence score, fit and
              color feedback, and practical suggestions in seconds.
            </p>
            <div className="cta-row heroCtas">
              <a
                className="btn btn-primary"
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noreferrer"
              >
                Get it on Google Play
              </a>
              {hasAppStoreUrl ? (
                <a
                  className="btn btn-secondary"
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download on App Store
                </a>
              ) : null}
            </div>
            <div className="heroMeta">
              <span>Free download</span>
              <span>Cloud synced</span>
              <span>{hasAppStoreUrl ? "iOS + Android" : "Android"}</span>
            </div>
          </FadeIn>
        </div>

        <div className="heroVisual">
          <motion.div
            className="heroVisualStage"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
          >
            <motion.div
              className="phone phoneBack"
              animate={{ y: [0, -7, 0], rotate: [-9, -8, -9] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <img src={SCREENSHOTS[1]} alt="StyleSense Analyze screen" />
            </motion.div>

            <motion.div
              className="phone phoneMain"
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            >
              <img src={SCREENSHOTS[0]} alt="StyleSense Style DNA dashboard" />
            </motion.div>

            <motion.div
              className="phone phoneMini"
              animate={{ y: [0, -5, 0], rotate: [8, 7, 8] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            >
              <img src={SCREENSHOTS[2]} alt="StyleSense Wardrobe screen" />
            </motion.div>
          </motion.div>
        </div>
      </section>

      <section id="features" className="section sectionPad">
        <FadeIn>
          <h2>What the app does</h2>
        </FadeIn>
        <div className="feature-grid">
          {APP_FEATURES.map((f, i) => (
            <motion.article
              key={f.id}
              className={`feature-card feature-card-${f.id}`}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, delay: i * 0.08 }}
              whileHover={{ y: -6 }}
            >
              <FeatureVisual id={f.id} />
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section id="live-data" className="section sectionPad liveDataSection">
        <FadeIn>
          <div className="heroPills">
            <span>LIVE STYLE DATA</span>
          </div>
          <h2>What’s your style doing right now?</h2>
          <p className="muted liveDataIntro">
            View confidence, fit, color, and occasion-readiness in one glance.
            The same style engine powers these live signals and recommendations.
          </p>
        </FadeIn>

        <div className="liveDataGrid">
          <div className="liveCards">
            {LIVE_STYLE_DATA.map((item, i) => (
              <motion.article
                key={item.depth}
                className="liveCard"
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.32, delay: i * 0.06 }}
              >
                <div className="liveCardTop">
                  <span>{item.depth}</span>
                  <span className="liveBadge">{item.badge}</span>
                </div>
                <p className="liveValue">
                  {item.value}
                  <span>{item.unit}</span>
                </p>
                <p className="liveLabel">{item.label}</p>
                <div className="liveBar">
                  <div style={{ width: `${Number(item.value)}%` }} />
                </div>
              </motion.article>
            ))}
          </div>

          <div className="liveList">
            {LIVE_RECOMMENDATIONS.map((row, i) => (
              <motion.div
                key={row.label}
                className="liveRow"
                initial={{ opacity: 0, x: -10 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
              >
                <span className="liveDot" />
                <span className="liveRowLabel">{row.label}</span>
                <span className="liveRowState">{row.state}</span>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="liveMetricStrip">
          {LIVE_METRICS.map((m) => (
            <div key={m.value + m.label} className="liveMetricItem">
              <p>{m.value}</p>
              <span>{m.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="section sectionPad">
        <FadeIn>
          <h2>Frequently asked questions</h2>
        </FadeIn>
        <div className="faqGrid">
          {FAQS.map((item, i) => (
            <motion.article
              key={item.q}
              className="faqCard"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: i * 0.06 }}
            >
              <h3>{item.q}</h3>
              <p>{item.a}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section id="download" className="section sectionPad final-cta">
        <FadeIn>
          <h2>Ready to upgrade your style?</h2>
          <p className="muted centerText">
            Download StyleSense AI and start with outfit analysis, wardrobe scanning, and virtual try-ons.
          </p>
          <div className="cta-row center">
            <a className="btn btn-primary" href={PLAY_STORE_URL} target="_blank" rel="noreferrer">
              Android Download
            </a>
            {hasAppStoreUrl ? (
              <a className="btn btn-secondary" href={APP_STORE_URL} target="_blank" rel="noreferrer">
                iOS Download
              </a>
            ) : null}
          </div>
        </FadeIn>
      </section>

      <section className="section sectionPad contactCard">
        <FadeIn>
          <h2>Need help or want to collaborate?</h2>
          <p className="muted centerText">
            Reach us at{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="link">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </FadeIn>
      </section>
    </>
  );
}
