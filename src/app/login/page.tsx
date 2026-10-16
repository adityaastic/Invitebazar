"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, User, Phone, ArrowRight, Sparkles, ShieldCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/";
  const { loginWithEmail, user, showToast } = useAppStore();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState(user?.email || "");
  const [name, setName] = useState(
    user ? `${user.firstName} ${user.lastName}`.trim() : ""
  );
  const [phone, setPhone] = useState(user?.phone || "");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("123456");

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setOtpSent(true);
    showToast("Verification OTP sent to your email!", "info");
  };

  const handleVerifyLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = (name.trim() || email.split("@")[0] || "InviteMaker User").split(" ");
    loginWithEmail({
      email: email.trim(),
      firstName: parts[0],
      lastName: parts.slice(1).join(" "),
      phone: phone.trim() || "+91 98765 43210",
    });
    showToast("Signed in successfully!", "success");
    router.push(redirectUrl);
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
            {mode === "login" ? "Welcome Back to InviteMaker" : "Create Your InviteMaker Account"}
          </h1>
          <p className="text-xs text-white/90 mt-1">
            Save drafts across devices, manage orders & download Full HD video invites
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-gray-100 bg-gray-50/60 p-1.5 m-4 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setOtpSent(false);
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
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
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
              mode === "signup"
                ? "bg-white text-[#ff5e62] shadow-sm"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="px-6 pb-7 pt-2">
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
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl brand-gradient-bg text-white font-bold text-sm shadow-md hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
              >
                Continue with Email OTP
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-gray-200" />
                <span className="flex-shrink mx-3 text-[11px] text-gray-400 uppercase font-semibold">
                  Or Instant Demo Sign-In
                </span>
                <div className="flex-grow border-t border-gray-200" />
              </div>

              <button
                type="button"
                onClick={() => {
                  loginWithEmail({
                    email: email.trim() || "demo@invitemaker.in",
                    firstName: "Aarav",
                    lastName: "Sharma",
                    phone: phone.trim() || "+91 98765 43210",
                  });
                  showToast("Signed in as Demo User!", "success");
                  router.push(redirectUrl);
                }}
                className="w-full py-3 rounded-xl border border-gray-200 hover:border-[#ff5e62] text-gray-700 hover:text-[#ff5e62] font-semibold text-xs transition-all flex items-center justify-center gap-2"
              >
                Continue as Guest / Demo User
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyLogin} className="space-y-4">
              <div className="bg-orange-50 border border-orange-100 rounded-xl p-3 text-xs text-gray-700">
                Verification code sent to <span className="font-bold">{email}</span>.
                (Demo OTP pre-filled: <span className="font-mono font-bold">123456</span>)
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Enter 6-Digit Verification OTP
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tracking-widest border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl brand-gradient-bg text-white font-bold text-sm shadow-md hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
              >
                Verify & Sign In
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full text-center text-xs text-gray-500 hover:text-[#ff5e62] font-medium"
              >
                ← Change email address
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-center gap-2 text-[11px] text-gray-500">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              By continuing, you agree to our{" "}
              <Link href="/terms" className="text-[#ff5e62] hover:underline">
                Terms
              </Link>{" "}
              &{" "}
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
    <Suspense fallback={<div className="min-h-[70vh] flex items-center justify-center text-gray-500">Loading...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
