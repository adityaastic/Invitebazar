import React from "react";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f5] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-10 space-y-6 text-gray-700 text-sm leading-relaxed">
        <div className="border-b border-gray-100 pb-5">
          <h1 className="text-2xl sm:text-4xl font-bold text-[#212121]">
            Privacy Policy
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Last Updated: December 2026 • InviteBazar.in
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">1. Information We Collect</h2>
          <p>
            When you create or customize an invitation on InviteBazar.in, we collect the information you voluntarily provide—such as your name, email address, phone number, event details (bride/groom names, event dates, venue addresses), and personal photographs uploaded for template customization.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">2. How We Use Your Information</h2>
          <p>
            Your event text and uploaded photos are used strictly to render your customized video or image invitation, save your drafts so you can resume editing later, process your orders, and deliver your Full HD download link via email/WhatsApp.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">3. Data Security & Payment Processing</h2>
          <p>
            All payments on InviteBazar.in are processed through secure, PCI-DSS compliant payment gateways (Dodo Payments). We do not store your credit/debit card numbers or UPI PINs on our servers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#212121]">4. Contact Us</h2>
          <p>
            If you have any questions about this Privacy Policy or wish to request deletion of your saved drafts and uploaded media, please contact us at{" "}
            <a href="https://wa.me/918737029643" target="_blank" rel="noopener noreferrer" className="text-[#ff5e62] font-semibold hover:underline">
              WhatsApp (+91 87370 29643)
            </a>{" "}
            or email{" "}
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
