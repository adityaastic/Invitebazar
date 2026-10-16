"use client";

import React, { useState } from "react";
import Link from "next/link";
import { User, Mail, Phone, Save, LogOut, FileText, ShoppingBag } from "lucide-react";
import { useAppStore } from "@/lib/store";

export default function ProfilePage() {
  const { user, loggedIn, updateProfile, loginWithEmail, logout, drafts, orders, showToast } =
    useAppStore();

  const fullNameInitial = user
    ? `${user.firstName} ${user.lastName}`.trim()
    : "Aarav Sharma";
  const [name, setName] = useState(fullNameInitial);
  const [email, setEmail] = useState(user?.email || "demo@invitemaker.in");
  const [phone, setPhone] = useState(user?.phone || "+91 98765 43210");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = name.trim().split(" ");
    if (loggedIn) {
      updateProfile({
        firstName: parts[0] || "User",
        lastName: parts.slice(1).join(" "),
        email,
        phone,
      });
    } else {
      loginWithEmail({
        email,
        firstName: parts[0] || "User",
        lastName: parts.slice(1).join(" "),
        phone,
      });
    }
    showToast("Profile updated successfully!", "success");
  };

  const displayName = user
    ? `${user.firstName} ${user.lastName}`.trim()
    : name;

  return (
    <div className="min-h-[75vh] bg-[#f5f5f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl brand-gradient-bg text-white flex items-center justify-center text-2xl font-bold shadow">
              {(displayName || "U").charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#212121]">
                {displayName}
              </h1>
              <p className="text-xs sm:text-sm text-gray-500">
                {user?.email || email} • {loggedIn ? "Verified Account" : "Guest Session"}
              </p>
            </div>
          </div>

          {loggedIn && (
            <button
              onClick={logout}
              className="px-4 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          )}
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href="/drafts"
            className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:border-[#ff5e62] transition-all flex items-center justify-between"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-orange-50 text-[#ff5e62] flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Saved Invitation Drafts</p>
                <p className="text-2xl font-bold text-[#212121]">{drafts.length}</p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#ff5e62]">View Drafts →</span>
          </Link>

          <Link
            href="/orders"
            className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:border-[#ff5e62] transition-all flex items-center justify-between"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Completed HD Orders</p>
                <p className="text-2xl font-bold text-[#212121]">{orders.length}</p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#ff5e62]">View Orders →</span>
          </Link>
        </div>

        {/* Profile Edit Form */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#212121] mb-4">
            Account & Delivery Details
          </h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  WhatsApp Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-3 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow hover:opacity-95 transition-opacity inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              Save Profile Changes
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
