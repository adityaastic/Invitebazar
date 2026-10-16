/**
 * End-to-End HTTP & Data Verification Script for InviteMaker.in Recreation
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

const ROUTES_TO_CHECK = [
  "/",
  "/category",
  "/category/wedding",
  "/category/birthday-anniversary",
  "/category/engagement",
  "/category/baby-kids",
  "/category/house-warming",
  "/category/save-the-date",
  "/template/im255-punjabi-wedding-invitation",
  "/videos/6ac809c026f6d270acd1e47d",
  "/festival-bundles",
  "/festival-bundles/general-business-bundle-2",
  "/contact",
  "/login",
  "/drafts",
  "/orders",
  "/profile",
  "/payment/response?orderId=ORD-TEST-01&status=success",
  "/blog",
  "/blog/best-save-the-date-wedding-invitation-ideas-for-couples",
  "/privacy",
  "/terms",
  "/refund-policy",
];

async function runVerification() {
  console.log(`Starting end-to-end route & API verification against ${BASE_URL}...`);
  let passed = 0;
  let failed = 0;

  for (const route of ROUTES_TO_CHECK) {
    try {
      const res = await fetch(`${BASE_URL}${route}`);
      const html = await res.text();
      if (res.status === 200 && html.length > 500) {
        console.log(`✅ [200 OK] ${route} (${html.length} bytes)`);
        passed++;
      } else {
        console.error(`❌ [FAIL] ${route} -> status ${res.status}, length ${html.length}`);
        failed++;
      }
    } catch (err) {
      console.error(`❌ [ERROR] ${route} -> ${err.message}`);
      failed++;
    }
  }

  // Test API Endpoints
  const apiChecks = [
    {
      url: "/api/user/templates?category=wedding",
      validate: (json) => json.success && Array.isArray(json.templates) && json.templates.length > 0,
    },
    {
      url: "/api/user/categories",
      validate: (json) => json.success && Array.isArray(json.categories) && json.categories.length >= 18,
    },
    {
      url: "/api/user/keywords",
      validate: (json) => json.success && Array.isArray(json.keywords) && json.keywords.length >= 100,
    },
  ];

  for (const check of apiChecks) {
    try {
      const res = await fetch(`${BASE_URL}${check.url}`);
      const json = await res.json();
      if (res.status === 200 && check.validate(json)) {
        console.log(`✅ [API OK] ${check.url}`);
        passed++;
      } else {
        console.error(`❌ [API FAIL] ${check.url}`);
        failed++;
      }
    } catch (err) {
      console.error(`❌ [API ERROR] ${check.url} -> ${err.message}`);
      failed++;
    }
  }

  // Test Contact POST API
  try {
    const res = await fetch(`${BASE_URL}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test User",
        email: "test@invitemaker.in",
        phone: "+91 9876543210",
        subject: "Custom Invitation Inquiry",
        message: "Testing contact form submission.",
      }),
    });
    const json = await res.json();
    if (res.status === 200 && json.success) {
      console.log(`✅ [API POST OK] /api/contact -> ticketId: ${json.ticketId}`);
      passed++;
    } else {
      console.error(`❌ [API POST FAIL] /api/contact`);
      failed++;
    }
  } catch (err) {
    console.error(`❌ [API POST ERROR] /api/contact -> ${err.message}`);
    failed++;
  }

  console.log(`\nVerification Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runVerification();
