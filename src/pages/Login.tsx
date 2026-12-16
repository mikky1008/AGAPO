import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, CheckCircle, Star } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";


// ── Inject login styles once ──────────────────────────────────────────────────
if (typeof document !== "undefined" && !document.getElementById("goldenreg-login-styles")) {
  const s = document.createElement("style");
  s.id = "goldenreg-login-styles";
  s.textContent = `
    @keyframes glowPulse {
      0%   { box-shadow: 0 8px 40px rgba(0,0,0,0.70),
                         0 0  20px rgba(138,95,10,0.20),
                         inset 0 1px 0 rgba(255,255,255,0.12); }
      50%  { box-shadow: 0 12px 60px rgba(0,0,0,0.75),
                         0 0  55px rgba(168,118,18,0.40),
                         0 0 100px rgba(201,147,58,0.15),
                         inset 0 1px 0 rgba(255,255,255,0.18); }
      100% { box-shadow: 0 8px 40px rgba(0,0,0,0.70),
                         0 0  20px rgba(138,95,10,0.20),
                         inset 0 1px 0 rgba(255,255,255,0.12); }
    }
    @keyframes borderBreath {
      0%   { border-color: rgba(255,255,255,0.15); }
      50%  { border-color: rgba(201,147,58,0.55); }
      100% { border-color: rgba(255,255,255,0.15); }
    }
    @keyframes shimmerSweep {
      0%   { transform: translateX(-100%); }
      100% { transform: translateX(400%); }
    }

    /* The glass login panel — char-furniture style */
    .gr-glass-login {
      background: rgba(12, 2, 2, 0.42);
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      border: 1px solid rgba(255,255,255,0.15);
      border-radius: 28px;
      position: relative;
      overflow: hidden;
      animation: glowPulse 5s ease-in-out infinite,
                 borderBreath 5s ease-in-out infinite;
    }
    .gr-glass-login::before {
      content: '';
      position: absolute;
      top: 0; left: 0;
      width: 30%;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(255,200,150,0.65), transparent);
      animation: shimmerSweep 4s linear infinite;
      pointer-events: none;
    }
    .gr-glass-login::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 28px;
      background: linear-gradient(
        135deg,
        rgba(255,255,255,0.06) 0%,
        rgba(255,255,255,0.00) 40%,
        rgba(180,80,20,0.05) 100%
      );
      pointer-events: none;
    }

    /* Input fields */
    .gr-input-glass {
      width: 100%;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      color: #ffffff;
      font-size: 14px;
      padding: 12px 16px 12px 40px;
      outline: none;
      transition: all 0.2s;
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .gr-input-glass::placeholder { color: rgba(255, 255, 255, 0.50); }
    .gr-input-glass:focus {
      background: rgba(255, 255, 255, 0.13);
      border-color: rgba(200, 80, 30, 0.65);
      box-shadow: 0 0 0 3px rgba(190, 50, 20, 0.20);
    }
    .gr-input-glass.has-error { border-color: rgba(248, 100, 100, 0.70); }
    .gr-input-glass.pr-icon { padding-right: 40px; }

  `;
  document.head.appendChild(s);
}

// ── Sub-components ────────────────────────────────────────────────────────────
const PwToggle = ({ show, toggle }: { show: boolean; toggle: () => void }) => (
  <button
    type="button" onClick={toggle}
    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white/90 transition-colors z-10"
  >
    {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
  </button>
);

const FieldError = ({ msg }: { msg?: string }) =>
  msg ? <p className="text-xs text-red-300/90 mt-1 pl-1">{msg}</p> : null;

const PrimaryBtn = ({
  children, type = "button", disabled, onClick,
}: {
  children: React.ReactNode;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
}) => (
  <button
    type={type} disabled={disabled} onClick={onClick}
    className="w-full py-3 rounded-[14px] font-bold text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
    style={{ background: "var(--gradient-button)", boxShadow: "var(--shadow-button)" }}
  >
    {children}
  </button>
);

/**
 * Background: Filipino senior citizens in a warm, community setting
 * Multi-layer overlay for drama + brand crimson/golden palette
 */
const PageWrapper = ({ children }: { children: React.ReactNode }) => (
  <div
    className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden"
    style={{
      backgroundImage:
        "url('https://images.unsplash.com/photo-1537735319956-df7db4b6a4e9?w=1920&q=90&fit=crop&crop=faces,center')",
      backgroundSize: "cover",
      backgroundPosition: "center 35%",
    }}
  >
    {/* Layer 1: Warm golden-crimson Philippine sunset tint */}
    <div className="absolute inset-0" style={{
      background: "linear-gradient(135deg, rgba(80,20,5,0.75) 0%, rgba(40,10,0,0.48) 45%, rgba(70,25,0,0.80) 100%)",
    }} />
    {/* Layer 2: Bottom-up warm dark gradient */}
    <div className="absolute inset-0" style={{
      background: "linear-gradient(to top, rgba(10,0,0,0.65) 0%, rgba(60,20,0,0.20) 40%, transparent 65%)",
    }} />
    {/* Layer 3: Top cinematic shadow */}
    <div className="absolute inset-0" style={{
      background: "linear-gradient(to bottom, rgba(0,0,0,0.40) 0%, transparent 30%)",
    }} />
    {/* Layer 4: Warm amber edge vignette */}
    <div className="absolute inset-0" style={{
      background: "radial-gradient(ellipse 80% 80% at 50% 50%, transparent 35%, rgba(20,5,0,0.65) 100%)",
    }} />
    {/* Layer 5: Subtle warm golden top-left glow */}
    <div className="absolute inset-0" style={{
      background: "radial-gradient(ellipse 50% 40% at 15% 10%, rgba(200,120,20,0.12) 0%, transparent 70%)",
    }} />
    <div className="relative z-10 w-full flex justify-center">{children}</div>
  </div>
);

// ── Main ──────────────────────────────────────────────────────────────────────
const Login = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    if (user) navigate("/dashboard", { replace: true });
  }, [user, navigate]);

  /* ── Sign In state ── */
  const [loginEmail,    setLoginEmail]    = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw,   setShowLoginPw]   = useState(false);
  const [signingIn,     setSigningIn]     = useState(false);
  const [loginSuccess,  setLoginSuccess]  = useState(false);
  const [loginErrs,     setLoginErrs]     = useState<Record<string,string>>({});

  /* ── Forgot password ── */
  const [forgotMode,   setForgotMode]   = useState(false);
  const [forgotEmail,  setForgotEmail]  = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string,string> = {};
    if (!loginEmail.trim())  errs.email    = "Please enter your email.";
    if (!loginPassword)      errs.password = "Please enter your password.";
    setLoginErrs(errs);
    if (Object.keys(errs).length) return;
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password: loginPassword });
    setSigningIn(false);
    if (error) {
      setLoginErrs({ general: "Invalid email or password." });
    } else {
      // Record the sign-in in the audit log (never block login if it fails)
      try {
        // Staff sign-ins are logged after they enter their name (OperatorGate)
        const { data: access } = await (supabase as any).rpc("get_my_access");
        if (access?.role !== "staff") {
          await (supabase as any).rpc("log_auth_event", { _event: "LOGIN" });
        }
      } catch {
        /* ignore */
      }
      setLoginSuccess(true);
      setTimeout(() => navigate("/dashboard"), 800);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setSendingReset(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSendingReset(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Reset Link Sent", description: "Check your email for the password reset link." });
      setForgotMode(false);
    }
  };



  return (
    <PageWrapper>
      <div className="gr-glass-login p-8 w-full max-w-md space-y-6">

        {/* Brand */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{
              background: "linear-gradient(135deg, #6B4A05 0%, #C9933A 100%)",
              boxShadow: "0 8px 28px rgba(138,95,10,0.60)",
            }}>
            <Star className="w-8 h-8 text-white drop-shadow" fill="white" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight text-white" style={{ fontFamily: "Sora, sans-serif" }}>
              GoldenReg
            </h1>
            <p className="text-xs text-white/50 mt-0.5" style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}>
              OSCA of Mainit Municipality
            </p>
          </div>
        </div>

        {/* Forgot password mode */}
        {forgotMode ? (
          <div className="space-y-4">
            <div className="text-center">
              <h2 className="text-base font-semibold text-white">Reset Password</h2>
              <p className="text-xs text-white/50 mt-1">Enter your email to receive a reset link</p>
            </div>
            <form onSubmit={handleForgotPassword} className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none z-10" />
                <input
                  type="email" placeholder="Email address"
                  value={forgotEmail} onChange={e => setForgotEmail(e.target.value)}
                  className="gr-input-glass" required
                />
              </div>
              <PrimaryBtn type="submit" disabled={sendingReset}>
                {sendingReset ? "Sending…" : "Send Reset Link"}
              </PrimaryBtn>
              <button type="button" onClick={() => setForgotMode(false)}
                className="w-full text-xs text-white/45 hover:text-white/80 transition-colors text-center pt-1">
                ← Back to Sign In
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {loginSuccess && (
              <div className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-red-300"
                style={{ background: "rgba(201,147,58,0.14)", border: "1px solid rgba(201,147,58,0.28)" }}>
                <CheckCircle className="w-4 h-4 shrink-0" /> Login successful. Redirecting…
              </div>
            )}
            {loginErrs.general && (
              <p className="text-sm text-red-300 font-medium text-center drop-shadow">{loginErrs.general}</p>
            )}
            <form onSubmit={handleLogin} className="space-y-3" noValidate>
              <div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none z-10" />
                  <input type="email" placeholder="Email address" value={loginEmail}
                    onChange={e => { setLoginEmail(e.target.value); setLoginErrs(p => ({...p, email: "", general: ""})); }}
                    className={`gr-input-glass ${loginErrs.email ? "has-error" : ""}`} />
                </div>
                <FieldError msg={loginErrs.email} />
              </div>
              <div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none z-10" />
                  <input type={showLoginPw ? "text" : "password"} placeholder="Password" value={loginPassword}
                    onChange={e => { setLoginPassword(e.target.value); setLoginErrs(p => ({...p, password: "", general: ""})); }}
                    className={`gr-input-glass pr-icon ${loginErrs.password ? "has-error" : ""}`} />
                  <PwToggle show={showLoginPw} toggle={() => setShowLoginPw(p => !p)} />
                </div>
                <FieldError msg={loginErrs.password} />
              </div>
              <PrimaryBtn type="submit" disabled={signingIn}>
                {signingIn ? "Signing in…" : "Sign In to GoldenReg"}
              </PrimaryBtn>
              <button type="button" onClick={() => setForgotMode(true)}
                className="w-full text-xs text-white/40 hover:text-white/75 transition-colors text-center pt-0.5">
                Forgot your password?
              </button>
            </form>
          </div>
        )}
      </div>
    </PageWrapper>
  );
};

export default Login;
