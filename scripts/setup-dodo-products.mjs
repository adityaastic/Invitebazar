/**
 * Helper script to list or create fixed-price INR digital products in Dodo Payments
 * for every unique price tier in InviteBazar's catalog.
 *
 * Usage:
 *   node scripts/setup-dodo-products.mjs            # dry-run (lists existing + planned tiers, no writes)
 *   node scripts/setup-dodo-products.mjs --apply    # creates missing INR tier products & prints DODO_PRODUCT_ID_MAP
 */
import fs from "node:fs";
import path from "node:path";
import DodoPayments from "dodopayments";

// Load .env.local if present
const envLocalPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const apply = process.argv.includes("--apply");
const env =
  process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "live_mode"
    : "test_mode";
const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();

if (!apiKey) {
  console.error("Missing DODO_PAYMENTS_API_KEY in environment or .env.local");
  process.exit(1);
}

const client = new DodoPayments({
  bearerToken: apiKey,
  environment: env,
});

// Gather all unique INR prices from templates.json + Festival Bundles
const templates = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "src", "data", "templates.json"),
    "utf8"
  )
);
const tierSet = new Set([299, 349, 399, 449, 499]); // Festival bundle + base tiers
for (const t of templates) {
  const p = t.discountPrice && t.discountPrice > 0 ? t.discountPrice : t.price;
  if (typeof p === "number" && p > 0) tierSet.add(p);
}
const tiers = [...tierSet].sort((a, b) => a - b);

async function main() {
  console.log(`Environment: ${env}`);
  console.log(`Mode: ${apply ? "APPLY (will create missing products)" : "DRY-RUN (read-only)"}`);
  console.log(`Required INR price tiers: ${tiers.map((t) => `₹${t}`).join(", ")}\n`);

  const existingByPaise = new Map();
  for await (const p of client.products.list()) {
    if (String(p.currency || "").toUpperCase() === "INR" && !p.is_recurring && typeof p.price === "number") {
      existingByPaise.set(p.price, p);
    }
  }

  console.log(`Found ${existingByPaise.size} existing INR one-time product(s) in Dodo Payments.`);

  const productMap = {};
  for (const inr of tiers) {
    const paise = Math.round(inr * 100);
    const existing = existingByPaise.get(paise);
    if (existing) {
      console.log(`  [EXISTS] ₹${inr} -> ${existing.product_id} (${existing.name})`);
      productMap[String(inr)] = existing.product_id;
      continue;
    }

    if (!apply) {
      console.log(`  [WOULD CREATE] InviteBazar HD Invitation (₹${inr}) — ${paise} paise, tax_category: digital_products`);
    } else {
      const created = await client.products.create({
        name: `InviteBazar HD Video Invitation (₹${inr})`,
        description:
          "Full HD 1080p watermark-free customized video invitation with instant download & free WhatsApp support.",
        tax_category: "digital_products",
        price: {
          type: "one_time_price",
          currency: "INR",
          price: paise,
          discount: 0,
          purchasing_power_parity: false,
          tax_inclusive: true,
        },
        metadata: {
          brand: "InviteBazar",
          tier_inr: String(inr),
        },
      });
      console.log(`  [CREATED] ₹${inr} -> ${created.product_id}`);
      productMap[String(inr)] = created.product_id;
    }
  }

  if (Object.keys(productMap).length > 0) {
    console.log("\nPaste this into your Hostinger / .env.local environment variables:");
    console.log(`DODO_PRODUCT_ID_MAP=${JSON.stringify(productMap)}`);
  } else if (!apply) {
    console.log("\nRun `node scripts/setup-dodo-products.mjs --apply` to create these products in Dodo Payments.");
  }
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
