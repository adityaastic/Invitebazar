import nodemailer, { type Transporter } from "nodemailer";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export function getSmtpConfig(): SmtpConfig {
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === "true"
      ? true
      : secureEnv === "false"
        ? false
        : port === 465;

  const user = process.env.SMTP_USER?.trim() || "";
  // Gmail App Passwords are often copied with spaces ("xxxx xxxx xxxx xxxx") — strip whitespace safely
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "").trim();
  const from =
    process.env.SMTP_FROM?.trim() ||
    (user ? `"InviteBazar" <${user}>` : '"InviteBazar" <no-reply@invitebazar.in>');

  return { host, port, secure, user, pass, from };
}

export function isSmtpConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.user && cfg.pass);
}

let cachedTransporter: { key: string; transporter: Transporter } | null = null;

function getTransporter(): Transporter {
  const cfg = getSmtpConfig();
  if (!cfg.user || !cfg.pass) {
    throw new Error(
      "SMTP is not configured. Please set SMTP_USER and SMTP_PASS environment variables."
    );
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass.slice(0, 4)}`;
  if (cachedTransporter && cachedTransporter.key === key) {
    return cachedTransporter.transporter;
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });

  cachedTransporter = { key, transporter };
  return transporter;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderValue(s: string, maxLen = 180): string {
  return s.replace(/[\r\n]+/g, " ").trim().slice(0, maxLen);
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  name?: string;
}): Promise<void> {
  const cfg = getSmtpConfig();
  const transporter = getTransporter();
  const cleanName = params.name ? sanitizeHeaderValue(params.name, 80) : "";
  const greetingNameHtml = cleanName ? ` ${escapeHtml(cleanName)}` : "";
  const greetingNameText = cleanName ? ` ${cleanName}` : "";
  const safeOtp = escapeHtml(String(params.otp || "").replace(/\D/g, "").slice(0, 6));

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>InviteBazar Login OTP</title>
</head>
<body style="margin:0;padding:0;background-color:#f8f5f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.06);border:1px solid #f0e6e1;">
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#ff9966,#ff5e62);padding:28px 24px;">
              <div style="font-size:24px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">
                InviteBazar
              </div>
              <div style="font-size:13px;color:rgba(255,255,255,0.92);margin-top:4px;">
                Email Verification Code
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 24px 28px;color:#212121;">
              <p style="margin:0 0 12px 0;font-size:15px;line-height:1.5;">
                Hello${greetingNameHtml},
              </p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#555555;">
                Use the 6-digit verification code below to sign in to your <strong>InviteBazar</strong> account. This code is valid for <strong>10 minutes</strong>.
              </p>
              <div style="background:#fff6f2;border:1.5px dashed #ff7a64;border-radius:14px;padding:20px;text-align:center;margin:0 0 24px 0;">
                <div style="font-size:34px;font-weight:800;letter-spacing:10px;color:#ff5e62;font-family:'Courier New',Courier,monospace;padding-left:10px;">
                  ${safeOtp}
                </div>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#777777;">
                If you didn't request this code, you can safely ignore this email. Never share your OTP with anyone.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 24px 28px;border-top:1px solid #f3ece8;text-align:center;font-size:12px;color:#888888;">
              Need help? WhatsApp Support: <a href="https://wa.me/918737029643" style="color:#ff5e62;text-decoration:none;font-weight:600;">+91 87370 29643</a>
              <br />
              <span style="display:inline-block;margin-top:6px;">© ${new Date().getFullYear()} InviteBazar. All rights reserved.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = [
    `Hello${greetingNameText},`,
    "",
    `Your InviteBazar verification OTP is: ${safeOtp}`,
    "This code expires in 10 minutes. Do not share it with anyone.",
    "",
    "Need help? WhatsApp Support: https://wa.me/918737029643",
  ].join("\n");

  await transporter.sendMail({
    from: cfg.from,
    to: sanitizeHeaderValue(params.to, 254),
    subject: `${safeOtp} is your InviteBazar verification code`,
    text,
    html,
  });
}

export async function sendContactInquiryEmail(params: {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  ticketId: string;
}): Promise<void> {
  const cfg = getSmtpConfig();
  const transporter = getTransporter();
  const toAddress = process.env.CONTACT_TO_EMAIL?.trim() || cfg.user;
  const safeSubject = sanitizeHeaderValue(params.subject || "General Inquiry", 120);
  const safeName = sanitizeHeaderValue(params.name, 100);
  const safeEmail = sanitizeHeaderValue(params.email, 254);

  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #eee;border-radius:16px;overflow:hidden;">
  <div style="background:linear-gradient(135deg,#ff9966,#ff5e62);color:#fff;padding:20px 24px;">
    <div style="font-size:18px;font-weight:700;">New Contact Inquiry — InviteBazar</div>
    <div style="font-size:12px;opacity:0.9;margin-top:4px;">Ticket #${escapeHtml(params.ticketId)}</div>
  </div>
  <div style="padding:24px;color:#222;font-size:14px;line-height:1.6;">
    <p style="margin:0 0 8px 0;"><strong>Name:</strong> ${escapeHtml(params.name)}</p>
    <p style="margin:0 0 8px 0;"><strong>Email:</strong> ${escapeHtml(params.email)}</p>
    ${params.phone ? `<p style="margin:0 0 8px 0;"><strong>Phone / WhatsApp:</strong> ${escapeHtml(params.phone)}</p>` : ""}
    <p style="margin:0 0 16px 0;"><strong>Topic:</strong> ${escapeHtml(safeSubject)}</p>
    <div style="background:#f9f9f9;border-left:4px solid #ff5e62;padding:14px 16px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(params.message)}</div>
  </div>
</div>`.trim();

  const text = [
    `New InviteBazar Contact Inquiry (${params.ticketId})`,
    `Name: ${params.name}`,
    `Email: ${params.email}`,
    params.phone ? `Phone: ${params.phone}` : "",
    `Topic: ${safeSubject}`,
    "",
    params.message,
  ]
    .filter(Boolean)
    .join("\n");

  await transporter.sendMail({
    from: cfg.from,
    to: toAddress,
    replyTo: safeEmail,
    subject: `[InviteBazar Inquiry] ${safeSubject} — ${safeName}`,
    text,
    html,
  });
}
