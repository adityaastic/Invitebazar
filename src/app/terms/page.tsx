import React from "react";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f5] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-10 space-y-6 text-gray-700 text-sm leading-relaxed">
        <div className="border-b border-gray-100 pb-5">
          <h1 className="text-2xl sm:text-4xl font-bold text-[#212121]">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Last Updated: December 2026 • InviteBazar.in
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">1. Acceptance of Terms</h2>
          <p>
            By accessing and using InviteBazar.in, you agree to comply with and be bound by these Terms and Conditions. Our platform enables users to customize digital video invitations and business festival greetings for personal and commercial sharing.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">2. License &amp; Permitted Use</h2>
          <p>
            Upon purchasing a template or festival bundle, you are granted a non-exclusive, non-transferable license to download and share the rendered video/image invitation with your guests or customers via WhatsApp, Instagram, Email, or other social platforms. Reselling or redistributing the raw template files is strictly prohibited.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">3. User Content Responsibility</h2>
          <p>
            You are solely responsible for verifying the accuracy of names, dates, times, venues, and photographs entered in the invitation editor before finalizing your download. Use the free live preview to verify every scene before checkout.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">4. Support &amp; Assistance</h2>
          <p>
            For any technical support with rendering or downloading your video invitation, reach out to{" "}
            <a href="https://wa.me/918737029643" target="_blank" rel="noopener noreferrer" className="text-[#ff5e62] font-semibold hover:underline">
              WhatsApp (+91 87370 29643)
            </a>{" "}
            or{" "}
            <a href="mailto:adityaastic@gmail.com" className="text-[#ff5e62] font-semibold hover:underline">
              adityaastic@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
