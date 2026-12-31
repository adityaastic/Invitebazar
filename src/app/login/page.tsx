"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Mail,
  Lock,
  User,
  Phone,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { useAppStore } from "@/lib/store";

function sanitizeRedirectPath(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  // Allow only relative same-origin paths (blocks https://evil.com, //evil.com, /\evil.com)
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  return trimmed;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = sanitizeRedirectPath(searchParams.get("redirect"));
  const { loginWithEmail, user, showToast } = useAppStore();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState(user?.email || "");
  const [name, setName] = useState(
    user ? `${user.firstName} ${user.lastName}`.trim() : ""
  );
  const [phone, setPhone] = useState(user?.phone || "");
  const [otpSent, setOtpSent] = useState(false);
  const [challengeToken, setChallengeToken] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const requestOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          name: mode === "signup" ? name.trim() : undefined,
          phone: mode === "signup" ? phone.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.challengeToken) {
        if (typeof data?.retryAfterSeconds === "number") {
          setResendCooldown(data.retryAfterSeconds);
        }
        setErrorMsg(data?.error || "Failed to send verification OTP. Please try again.");
        return;
      }

      setChallengeToken(data.challengeToken);
      setOtp("");
      setOtpSent(true);
      setResendCooldown(data.cooldownSeconds || 30);
      showToast(`6-digit OTP sent to ${cleanEmail}`, "success");
    } catch {
      setErrorMsg("Network error while sending OTP. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestOtp();
  };

  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, "").trim();
    if (cleanOtp.length !== 6) {
      setErrorMsg("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: cleanOtp,
          challengeToken,
          name: mode === "signup" ? name.trim() : undefined,
          phone: mode === "signup" ? phone.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.user) {
        setErrorMsg(data?.error || "Invalid or expired OTP. Please try again.");
        return;
      }

      loginWithEmail({
        email: data.user.email,
        firstName: data.user.firstName,
        lastName: data.user.lastName,
        phone: data.user.phone || "",
      });
      showToast("Signed in successfully!", "success");
      router.push(redirectUrl);
    } catch {
      setErrorMsg("Network error while verifying OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#f5f5f5] flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden">
        {/* Top Gradient Header */}
        <div className="brand-gradient-bg p-6 text-white text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm mb-3">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold">
            {mode === "login"
              ? "Welcome Back to InviteBazar"
              : "Create Your InviteBazar Account"}
          </h1>
          <p className="text-xs text-white/90 mt-1">
            Save drafts across devices, manage orders &amp; download Full HD video invites
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-gray-100 bg-gray-50/60 p-1.5 m-4 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setOtpSent(false);
              setErrorMsg("");
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              mode === "login"
                ? "bg-white text-[#ff5e62] shadow-sm"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setOtpSent(false);
              setErrorMsg("");
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              mode === "signup"
                ? "bg-white text-[#ff5e62] shadow-sm"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="px-6 pb-7 pt-2">
          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              {mode === "signup" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      WhatsApp Mobile Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl brand-gradient-bg text-white font-bold text-sm shadow-md hover:opacity-95 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending Verification OTP...
                  </>
                ) : (
                  <>
                    Continue with Email OTP
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyLogin} className="space-y-4">
              <div className="bg-orange-50 border border-orange-100 rounded-xl p-3.5 text-xs text-gray-700 leading-relaxed">
                A 6-digit verification code has been emailed to{" "}
                <span className="font-bold text-gray-900">{email}</span>. Check
                your inbox (or spam folder) and enter the code below.
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Enter 6-Digit Verification OTP
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="• • • • • •"
                    className="w-full pl-10 pr-4 py-3 text-center text-lg font-mono font-bold tracking-[0.45em] border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full py-3.5 rounded-xl brand-gradient-bg text-white font-bold text-sm shadow-md hover:opacity-95 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying OTP...
                  </>
                ) : (
                  <>
                    Verify &amp; Sign In
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setErrorMsg("");
                  }}
                  className="text-gray-500 hover:text-[#ff5e62] font-medium cursor-pointer"
                >
                  ← Change email
                </button>
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={requestOtp}
                  className="inline-flex items-center gap-1 font-semibold text-[#ff5e62] disabled:text-gray-400 hover:underline cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : "Resend OTP"}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-center gap-2 text-[11px] text-gray-500">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              By continuing, you agree to our{" "}
              <Link href="/terms" className="text-[#ff5e62] hover:underline">
                Terms
              </Link>{" "}
              &amp;{" "}
              <Link href="/privacy" className="text-[#ff5e62] hover:underline">
                Privacy Policy
              </Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-gray-500">
          Loading...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
