import { useState } from "react";
import { ArrowRight, Check, Cpu, Droplets, Leaf, Menu, Phone, ShieldCheck, Sprout, TrendingUp, X } from "lucide-react";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";

function track(event: string, properties?: Record<string, string>) {
  const payload = { event, properties, path: window.location.pathname, timestamp: new Date().toISOString() };
  try {
    const key = "namma-rytha-funnel";
    const events = JSON.parse(localStorage.getItem(key) || "[]");
    events.push(payload);
    localStorage.setItem(key, JSON.stringify(events.slice(-100)));
  } catch {}
}

export default function Landing() {
  const { t, i18n } = useTranslation(["dashboard", "navigation"]);
  const [menuOpen, setMenuOpen] = useState(false);

  const begin = (source: string) => {
    track("landing_cta_click", { source, language: i18n.language });
    window.location.href = "/auth?mode=register";
  };

  return (
    <main className="landing-page">
      <nav className="landing-nav" aria-label="Primary navigation">
        <Link href="/" className="landing-brand" onClick={() => track("brand_click")}>
          <span className="landing-mark"><Sprout size={20} /></span>
          <span>
            <strong>{t("navigation:brandName")}</strong>
            <small>Smart Agriculture. Better Tomorrow.</small>
          </span>
        </Link>
        <div className={`landing-links ${menuOpen ? "is-open" : ""}`}>
          <a href="#features" onClick={() => track("nav_features_click")}>{t("dashboard:landing.navFeatures")}</a>
          <a href="#field-gallery">Field Systems</a>
          <a href="#how-it-works" onClick={() => track("nav_how_click")}>{t("dashboard:landing.navHow")}</a>
          <button
            className="landing-signin mobile-signin"
            onClick={() => {
              track("signin_click", { source: "nav" });
              window.location.href = "/auth?mode=signin";
            }}
          >
            {t("dashboard:landing.navSignIn")}
          </button>
        </div>
        <div className="landing-actions">
          <ThemeToggle compact />
          <LanguageSwitcher compact onChanged={(lang) => track("language_change", { language: lang })} />
          <button
            className="landing-signin desktop-signin"
            onClick={() => {
              track("signin_click", { source: "nav" });
              window.location.href = "/auth?mode=signin";
            }}
          >
            {t("dashboard:landing.navSignIn")}
          </button>
          <button
            className="menu-toggle"
            aria-label={menuOpen ? t("dashboard:landing.closeMenu") : t("dashboard:landing.openMenu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>

      <section className="landing-hero">
        <div className="hero-copy">
          <span className="landing-eyebrow"><span className="eyebrow-dot" /> Smart Agriculture. Better Tomorrow.</span>
          <h1>{t("dashboard:landing.heroTitle")}</h1>
          <p>{t("dashboard:landing.heroBody")}</p>
          <div className="hero-actions">
            <button className="landing-primary" onClick={() => begin("hero")}>{t("dashboard:landing.start")} <ArrowRight size={17} /></button>
            <a className="landing-secondary" href="#how-it-works" onClick={() => track("how_it_works_click")}>{t("dashboard:landing.see")}</a>
          </div>
          <div className="hero-trust">
            <span><ShieldCheck size={16} /> {t("dashboard:landing.data")}</span>
            <span><Phone size={15} /> {t("dashboard:landing.lowBandwidth")}</span>
          </div>
        </div>

        <div className="hero-visual" aria-label={t("dashboard:landing.previewTitle")}>
          <div style={{ position: "relative", borderRadius: 22, overflow: "hidden", border: "1px solid var(--border)", boxShadow: "var(--shadow-soft)", background: "var(--card)" }}>
            <img
              src="/images/hero-farm-field.jpg"
              alt="Irrigated Indian green agricultural field at golden sunrise"
              style={{ width: "100%", height: 220, objectFit: "cover", display: "block" }}
            />
            <div style={{ padding: 18 }}>
              <div className="preview-top">
                <span><Sprout size={15} /> {t("navigation:brandName")}</span>
                <span className="micro-tag">LIVE ECOSYSTEM</span>
              </div>
              <div className="preview-grid" style={{ marginTop: 12 }}>
                <div className="preview-card preview-green"><Droplets size={17} /><small>Precision Moisture</small><strong>46%</strong><span>Drip Active</span></div>
                <div className="preview-card preview-blue"><Cpu size={17} /><small>ESP32 Nodes</small><strong>Online</strong><span className="up">Real-time WS</span></div>
              </div>
              <div className="preview-advisory" style={{ marginTop: 12 }}>
                <span className="advisory-icon"><Leaf size={16} /></span>
                <span><small>AI Crop Doctor + Mandi Intelligence</small><strong>Multilingual voice &amp; leaf screening</strong></span>
                <ArrowRight size={16} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-proof" aria-label={t("dashboard:landing.what")}>
        <div><strong>{t("dashboard:landing.proofOne")}</strong><span>{t("dashboard:landing.proofOneText")}</span></div>
        <div><strong>{t("dashboard:landing.proofTwo")}</strong><span>{t("dashboard:landing.proofTwoText")}</span></div>
        <div><strong>{t("dashboard:landing.proofThree")}</strong><span>{t("dashboard:landing.proofThreeText")}</span></div>
      </section>

      <section className="landing-section" id="field-gallery">
        <div className="section-heading">
          <span className="landing-eyebrow">CONNECTED INDIAN FARMING</span>
          <h2>Built for real plots, sensors, vegetables, grains, and farmers</h2>
          <p>Every tool connects live field sensors, weather forecasts, disease inspection, and mandi prices into clear daily decisions.</p>
        </div>
        <div className="agri-media-grid">
          <article className="agri-photo-card">
            <img src="/images/indian-farmer-field.jpg" alt="Indian farmer checking crops with tablet" />
            <div className="agri-photo-card-body">
              <strong>Farmer-First Multilingual UI</strong>
              <small>Kannada, Hindi, English, Telugu &amp; Tamil with voice assistance</small>
            </div>
          </article>
          <article className="agri-photo-card">
            <img src="/images/iot-sensor-node.jpg" alt="Smart solar ESP32 soil moisture sensor in field" />
            <div className="agri-photo-card-body">
              <strong>Live ESP32 &amp; Soil Telemetry</strong>
              <small>Hardware sensor gateway + clearly labeled development simulator</small>
            </div>
          </article>
          <article className="agri-photo-card">
            <img src="/images/tomato-farm.jpg" alt="Healthy ripening tomato crop rows" />
            <div className="agri-photo-card-body">
              <strong>Vegetables &amp; Cash Crops</strong>
              <small>AI Crop Doctor blight screening &amp; mandi price negotiation</small>
            </div>
          </article>
          <article className="agri-photo-card">
            <img src="/images/agri-drone-field.jpg" alt="Agricultural scouting drone flying over farm fields" />
            <div className="agri-photo-card-body">
              <strong>Satellite &amp; NDVI Zone Maps</strong>
              <small>Multi-plot boundaries, moisture overlays &amp; yield risk alerts</small>
            </div>
          </article>
        </div>
      </section>

      <section className="landing-section" id="features">
        <div className="section-heading">
          <span className="landing-eyebrow">{t("dashboard:landing.what")}</span>
          <h2>{t("dashboard:landing.sectionTitle")}</h2>
          <p>{t("dashboard:landing.sectionBody")}</p>
        </div>
        <div className="feature-cards">
          <Feature icon={Droplets} title={t("dashboard:landing.irrigateTitle")} text={t("dashboard:landing.irrigateText")} tone="green" fieldUse={t("dashboard:landing.fieldUse")} />
          <Feature icon={Leaf} title={t("dashboard:landing.cropTitle")} text={t("dashboard:landing.cropText")} tone="amber" fieldUse={t("dashboard:landing.fieldUse")} />
          <Feature icon={TrendingUp} title={t("dashboard:landing.sellTitle")} text={t("dashboard:landing.sellText")} tone="blue" fieldUse={t("dashboard:landing.fieldUse")} />
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div>
          <span className="landing-eyebrow light">{t("dashboard:landing.startKicker")}</span>
          <h2>{t("dashboard:landing.howTitle")}</h2>
          <p>{t("dashboard:landing.howBody")}</p>
          <button className="landing-primary light-button" onClick={() => begin("how_it_works")}>{t("dashboard:landing.start")} <ArrowRight size={17} /></button>
        </div>
        <ol className="steps">
          <li><span>01</span><div><strong>{t("dashboard:landing.stepOne")}</strong><p>{t("dashboard:landing.stepOneText")}</p></div></li>
          <li><span>02</span><div><strong>{t("dashboard:landing.stepTwo")}</strong><p>{t("dashboard:landing.stepTwoText")}</p></div></li>
          <li><span>03</span><div><strong>{t("dashboard:landing.stepThree")}</strong><p>{t("dashboard:landing.stepThreeText")}</p></div></li>
        </ol>
      </section>

      <section className="landing-cta">
        <div><span className="landing-eyebrow">{t("dashboard:landing.ready")}</span><h2>{t("dashboard:landing.ctaTitle")}</h2></div>
        <button className="landing-primary" onClick={() => begin("footer")}>{t("dashboard:landing.start")} <ArrowRight size={17} /></button>
      </section>

      <footer className="landing-footer">
        <span>© 2026 {t("navigation:brandName")} · Smart Agriculture. Better Tomorrow.</span>
        <span>{t("dashboard:landing.footer")}</span>
        <span><a href="/auth?mode=reset">{t("dashboard:landing.restore")}</a> · <a href="mailto:support@namma-rytha.example">{t("dashboard:landing.support")}</a></span>
      </footer>
    </main>
  );
}

function Feature({ icon: Icon, title, text, tone, fieldUse }: { icon: typeof Droplets; title: string; text: string; tone: string; fieldUse: string }) {
  return (
    <article className={`landing-feature ${tone}`}>
      <span className="feature-icon-large"><Icon size={21} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      <span className="feature-check"><Check size={14} /> {fieldUse}</span>
    </article>
  );
}
