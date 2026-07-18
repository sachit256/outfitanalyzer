import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { APP_BRAND, APP_COLORS, APP_FEATURES } from "../../../shared/brand";

const APP_STORE_URL =
  import.meta.env.VITE_APP_STORE_URL ?? "https://apps.apple.com/";
const PLAY_STORE_URL =
  import.meta.env.VITE_PLAY_STORE_URL ??
  "https://play.google.com/store/apps/details?id=com.example.app";

const SCREENSHOTS = [
  "/Screenshot_2026-05-10_at_4.50.03_PM_1778412005644.png",
  "/Screenshot_2026-05-10_at_4.27.23_PM_1778410648593.png",
  "/Screenshot_2026-05-10_at_4.48.13_PM_1778411896234.png",
  "/Screenshot_2026-05-09_at_4.05.09_PM_1778322913169.png",
  "/Screenshot_2026-05-10_at_12.59.37_AM_1778354979529.png",
  "/Screenshot_2026-05-10_at_12.19.29_AM_1778352571012.png",
];

const FAQS = [
  {
    q: "What does StyleSense AI do?",
    a: "It analyzes outfits, suggests improvements, offers virtual try-ons, and helps you organize your wardrobe.",
  },
  {
    q: "Do I need to upload my photo every time?",
    a: "No. Add an AI Reference photo once and reuse it for hair, outfit, and face-preserving style tools.",
  },
  {
    q: "Can I use the app on both iOS and Android?",
    a: "Yes. The app is available for both platforms and this website links to both stores.",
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
  { value: "Free", label: "Download on both stores" },
] as const;

function FadeIn({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.55, ease: "easeOut", delay }}
    >
      {children}
    </motion.div>
  );
}

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <main className="page">
      <div className="bg-orb bg-orb-a" />
      <div className="bg-orb bg-orb-b" />

      <header className="navWrap">
        <div className="nav section">
          <a href="#top" className="brand" onClick={closeMenu}>
            <img className="brandIcon" src="/app-icon.png" alt="" width={28} height={28} />
            {APP_BRAND.name}
          </a>

          <button
            className="menuBtn"
            aria-label="Toggle menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? "Close" : "Menu"}
          </button>

          <nav className={`navLinks ${mobileMenuOpen ? "open" : ""}`}>
            <a href="#features" onClick={closeMenu}>Features</a>
            <a href="#live-data" onClick={closeMenu}>Live Data</a>
            <a href="#faq" onClick={closeMenu}>FAQ</a>
            <a href="#download" onClick={closeMenu}>Download</a>
            <a
              className="btn btn-primary navStoreBtn"
              href={APP_STORE_URL}
              target="_blank"
              rel="noreferrer"
              onClick={closeMenu}
            >
              App Store
            </a>
          </nav>
        </div>
      </header>

      <section id="top" className="hero section">
        <div className="heroCopy">
          <FadeIn>
            <div className="heroPills">
              <span>AI ANALYSIS</span>
              <span>WARDROBE</span>
              <span>TRY-ON</span>
            </div>
            <p className="kicker">STYLESENSE AI</p>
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
                href={APP_STORE_URL}
                target="_blank"
                rel="noreferrer"
              >
                Download on App Store
              </a>
              <a
                className="btn btn-secondary"
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noreferrer"
              >
                Get it on Google Play
              </a>
            </div>
            <div className="heroMeta">
              <span>Free download</span>
              <span>Cloud synced</span>
              <span>iOS + Android</span>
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
              <img src={SCREENSHOTS[1]} alt="StyleSense app screen secondary" />
            </motion.div>

            <motion.div
              className="phone phoneMain"
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            >
              <img src={SCREENSHOTS[0]} alt="StyleSense app screen primary" />
            </motion.div>

            <motion.div
              className="phone phoneMini"
              animate={{ y: [0, -5, 0], rotate: [8, 7, 8] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            >
              <img src={SCREENSHOTS[2]} alt="StyleSense app screen tertiary" />
            </motion.div>
          </motion.div>
        </div>
      </section>

      <section id="features" className="section sectionPad">
        <FadeIn>
          <h2>What the app does</h2>
          <div className="feature-grid">
            {APP_FEATURES.map((f, i) => (
              <motion.article
                key={f.title}
                className="feature-card"
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.4, delay: i * 0.07 }}
              >
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </motion.article>
            ))}
          </div>
        </FadeIn>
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
            <a className="btn btn-primary" href={APP_STORE_URL} target="_blank" rel="noreferrer">
              iOS Download
            </a>
            <a className="btn btn-secondary" href={PLAY_STORE_URL} target="_blank" rel="noreferrer">
              Android Download
            </a>
          </div>
        </FadeIn>
      </section>

      <section className="section sectionPad contactCard">
        <FadeIn>
          <h2>Need help or want to collaborate?</h2>
          <p className="muted centerText">
            Reach us at{" "}
            <a href="mailto:hello@stylesense.ai" className="link">
              hello@stylesense.ai
            </a>
          </p>
        </FadeIn>
      </section>

      <footer className="footer">
        <span>{APP_BRAND.name}</span>
        <span>Dark luxury theme · {APP_COLORS.primary}</span>
      </footer>
    </main>
  );
}
