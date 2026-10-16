import React from "react";

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f5] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-10 space-y-6 text-gray-700 text-sm leading-relaxed">
        <div className="border-b border-gray-100 pb-5">
          <h1 className="text-2xl sm:text-4xl font-bold text-[#212121]">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Last Updated: January 2026 • InviteMaker.in
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">1. Digital Product Nature</h2>
          <p>
            Because InviteMaker.in provides instant digital video invitations and downloadable Full HD files, all users are provided a free watermarked live preview before payment to inspect the design, music, and text alignment.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">2. Eligibility for Refund or Free Re-render</h2>
          <p>
            If your downloaded Full HD video contains a technical rendering defect, corrupted frames, or failed to generate after payment deduction, our support team will either re-render your video free of cost within 4 hours or issue a 100% full refund to your original payment method within 5–7 business days.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">3. How to Request a Refund</h2>
          <p>
            Please email{" "}
            <a href="mailto:support@invitemaker.in" className="text-[#ff5e62] font-semibold hover:underline">
              support@invitemaker.in
            </a>{" "}
            with your Order ID and registered email address within 48 hours of purchase.
          </p>
        </section>
      </div>
    </div>
  );
}
