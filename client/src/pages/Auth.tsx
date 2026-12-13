import { FormEvent, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Phone, ShieldCheck, Sparkles, Sprout } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { trpc } from "@/lib/trpc";

export default function Auth() {
  const { t, i18n } = useTranslation(["authentication", "navigation"]);
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode") || "signin";

  const [authMode, setAuthMode] = useState<"signin" | "register" | "reset" | "otp">(
    mode === "register" ? "register" : mode === "reset" ? "reset" : "signin",
  );
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [district, setDistrict] = useState("Kolar");
  const [resetToken, setResetToken] = useState("");
  const [resetRequested, setResetRequested] = useState(false);
  const [phone, setPhone] = useState("+91");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loginMutation = trpc.auth.login.useMutation();
  const registerMutation = trpc.auth.register.useMutation();
  const demoLoginMutation = trpc.auth.demoLogin.useMutation();
  const requestResetMutation = trpc.auth.requestPasswordReset.useMutation();
  const resetPasswordMutation = trpc.auth.resetPassword.useMutation();
  const sendOtpMutation = trpc.auth.phoneOtpSend.useMutation();
  const verifyOtpMutation = trpc.auth.phoneOtpVerify.useMutation();

  const langMap: Record<string, "English" | "Kannada" | "Hindi" | "Telugu" | "Tamil"> = {
    en: "English",
    kn: "Kannada",
    hi: "Hindi",
    te: "Telugu",
    ta: "Tamil",
  };
  const preferredLanguage = langMap[i18n.language] ?? "English";

  const switchMode = (next: "signin" | "register" | "reset" | "otp") => {
    setAuthMode(next);
    setError("");
    setNotice("");
    if (next === "signin" || next === "register") {
      setLocation(`/auth?mode=${next}`);
    }
  };

  const handleStandardAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!identifier.trim()) {
      setError(t("authentication:errors.missingIdentifier"));
      return;
    }
    if (password.length < (authMode === "register" ? 6 : 4)) {
      setError(t("authentication:errors.shortPassword"));
      return;
    }
    if (authMode === "register" && !name.trim()) {
      setError(t("authentication:errors.missingName"));
      return;
    }

    try {
      if (authMode === "register") {
        await registerMutation.mutateAsync({
          identifier: identifier.trim(),
          password,
          name: name.trim(),
          district: district.trim() || "Kolar",
          farmLocation: `${district.trim() || "Kolar"}, Karnataka`,
          preferredLanguage,
        });
      } else {
        await loginMutation.mutateAsync({
          identifier: identifier.trim(),
          password,
        });
      }
      window.location.href = "/app?welcome=1";
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("authentication:errors.signInFailed"));
    }
  };

  const handlePasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      if (!resetRequested) {
        const res = await requestResetMutation.mutateAsync({ identifier: identifier.trim() });
        setResetRequested(true);
        setNotice(res.devResetCode ? `${res.message} Dev verification code: ${res.devResetCode}` : res.message);
      } else {
        await resetPasswordMutation.mutateAsync({
          identifier: identifier.trim(),
          token: resetToken.trim(),
          newPassword: password,
        });
        setNotice("Password updated successfully. You can sign in now.");
        setResetRequested(false);
        setPassword("");
        setResetToken("");
        setAuthMode("signin");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Password reset failed.");
    }
  };

  const handlePhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      if (!otpSent) {
        const res = await sendOtpMutation.mutateAsync({ phone: phone.trim() });
        setOtpSent(true);
        setNotice(`Verification code sent to ${res.phoneMasked}`);
      } else {
        await verifyOtpMutation.mutateAsync({ phone: phone.trim(), code: otpCode.trim() });
        window.location.href = "/app?welcome=1";
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    }
  };

  const handleDemoAccess = async () => {
    setError("");
    try {
      await demoLoginMutation.mutateAsync();
      window.location.href = "/app?welcome=1";
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("authentication:errors.demoFailed"));
    }
  };

  const busy =
    loginMutation.isPending ||
    registerMutation.isPending ||
    demoLoginMutation.isPending ||
    requestResetMutation.isPending ||
    resetPasswordMutation.isPending ||
    sendOtpMutation.isPending ||
    verifyOtpMutation.isPending;

  return (
    <main className="auth-page">
      <div className="auth-split-shell">
        <aside className="auth-visual-panel">
          <img src="/images/indian-farmer-field.jpg" alt="Indian farmer checking crops with Namma Rytha" />
          <div className="auth-visual-overlay">
            <span className="micro-tag" style={{ width: "fit-content", background: "#84CC16", color: "#14532D" }}>NAMMA RYTHA PLATFORM</span>
            <h2>Smart Agriculture. Better Tomorrow.</h2>
            <p>
              Real-time ESP32 soil moisture sensors, live weather alerts, multilingual AI Crop Doctor, and transparent APMC mandi prices built for every farmer.
            </p>
          </div>
        </aside>

        <div className="auth-shell">
          <div className="auth-topline">
            <Link href="/" className="auth-back">
              <ArrowLeft size={16} /> {t("authentication:backHome")}
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <LanguageSwitcher compact />
              <ThemeToggle compact />
            </div>
          </div>

          <div className="auth-brand">
            <span className="landing-mark"><Sprout size={20} /></span>
            <span>
              <strong>{t("navigation:brandName")}</strong>
              <small>Smart Agriculture. Better Tomorrow.</small>
            </span>
          </div>

          <section className="auth-card">
            <div className="auth-heading">
              <span className="auth-kicker">
                {authMode === "register"
                  ? t("authentication:newFarmer")
                  : authMode === "reset"
                    ? "Password recovery"
                    : authMode === "otp"
                      ? "Mobile OTP access"
                      : t("authentication:farmerAccess")}
              </span>
              <h1>
                {authMode === "register"
                  ? t("authentication:createTitle")
                  : authMode === "reset"
                    ? "Reset your password"
                    : authMode === "otp"
                      ? "Sign in with mobile OTP"
                      : t("authentication:welcomeTitle")}
              </h1>
              <p>
                {authMode === "register"
                  ? t("authentication:createSubtitle")
                  : authMode === "reset"
                    ? "Verify your farmer email or phone identifier to set a new password."
                    : t("authentication:signinSubtitle")}
              </p>
            </div>

            <div className="auth-mode-tabs" role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 16 }}>
              <button type="button" className={authMode === "signin" ? "pill-active" : "pill-soft"} onClick={() => switchMode("signin")}>Sign in</button>
              <button type="button" className={authMode === "register" ? "pill-active" : "pill-soft"} onClick={() => switchMode("register")}>Register</button>
              <button type="button" className={authMode === "otp" ? "pill-active" : "pill-soft"} onClick={() => switchMode("otp")}>OTP</button>
              <button type="button" className={authMode === "reset" ? "pill-active" : "pill-soft"} onClick={() => switchMode("reset")}>Reset</button>
            </div>

            {(authMode === "signin" || authMode === "register") && (
              <form className="auth-form" onSubmit={handleStandardAuth} noValidate>
                {authMode === "register" && (
                  <>
                    <label htmlFor="auth-name">{t("authentication:fullName")}</label>
                    <input id="auth-name" type="text" placeholder={t("authentication:fullNamePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} required />
                    <label htmlFor="auth-district">District / Village</label>
                    <input id="auth-district" type="text" placeholder="Kolar, Karnataka" value={district} onChange={(e) => setDistrict(e.target.value)} />
                  </>
                )}

                <label htmlFor="auth-identifier">{t("authentication:usernameOrEmail")}</label>
                <input id="auth-identifier" type="text" autoComplete="username" placeholder={t("authentication:usernamePlaceholder")} value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />

                <label htmlFor="auth-password">{t("authentication:password")}</label>
                <input id="auth-password" type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} placeholder={t("authentication:passwordPlaceholder")} value={password} onChange={(e) => setPassword(e.target.value)} required />

                <button className="auth-submit" type="submit" disabled={busy}>
                  <span>{authMode === "register" ? t("authentication:createAccountBtn") : t("authentication:signInBtn")}</span>
                  <ArrowRight size={17} />
                </button>
              </form>
            )}

            {authMode === "reset" && (
              <form className="auth-form" onSubmit={handlePasswordReset} noValidate>
                <label htmlFor="reset-id">{t("authentication:usernameOrEmail")}</label>
                <input id="reset-id" type="text" placeholder={t("authentication:usernamePlaceholder")} value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
                {resetRequested && (
                  <>
                    <label htmlFor="reset-code">6-digit Reset Code</label>
                    <input id="reset-code" type="text" placeholder="Enter 6-digit code" value={resetToken} onChange={(e) => setResetToken(e.target.value)} required />
                    <label htmlFor="reset-pass">New Password (min 6 chars)</label>
                    <input id="reset-pass" type="password" placeholder="Enter new password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </>
                )}
                <button className="auth-submit" type="submit" disabled={busy}>
                  <KeyRound size={16} />
                  <span>{resetRequested ? "Update Password" : "Send Reset Code"}</span>
                </button>
              </form>
            )}

            {authMode === "otp" && (
              <form className="auth-form" onSubmit={handlePhoneOtp} noValidate>
                <label htmlFor="otp-phone">Mobile Number (E.164, e.g. +919876543210)</label>
                <input id="otp-phone" type="tel" placeholder="+919876543210" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                {otpSent && (
                  <>
                    <label htmlFor="otp-code">6-digit SMS Code</label>
                    <input id="otp-code" type="text" maxLength={6} placeholder="123456" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} required />
                  </>
                )}
                <button className="auth-submit" type="submit" disabled={busy}>
                  <Phone size={16} />
                  <span>{otpSent ? "Verify & Sign In" : "Send SMS OTP"}</span>
                </button>
              </form>
            )}

            <div className="auth-divider"><span>{t("authentication:orTryDemo")}</span></div>

            <button type="button" className="oauth-button" onClick={handleDemoAccess} disabled={busy}>
              <Sparkles size={16} />
              <span>{t("authentication:demoBtn")}</span>
            </button>

            {error && <p className="form-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
            {notice && <p className="form-notice" role="status" style={{ marginTop: 12 }}><CheckCircle2 size={16} /> {notice}</p>}

            <p className="auth-switch" style={{ marginTop: 16 }}>
              {authMode === "register" ? t("authentication:alreadyHaveAccount") : t("authentication:newToRytha")}{" "}
              <button type="button" onClick={() => switchMode(authMode === "register" ? "signin" : "register")}>
                {authMode === "register" ? t("authentication:signInLink") : t("authentication:registerLink")}
              </button>
            </p>
          </section>

          <div className="auth-trust"><ShieldCheck size={16} /> {t("authentication:dataProtected")}</div>
        </div>
      </div>
    </main>
  );
}
