import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import mongoose from "mongoose";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const uri = process.env.MONGODB_URI?.trim();
const dbName = process.env.MONGODB_DB_NAME?.trim() || "invitebazar";

if (!uri) {
  console.error("ERROR: MONGODB_URI is not set in environment or .env.local");
  process.exit(1);
}

const DEFAULT_COUPONS = [
  { code: "WELCOME50", type: "percentage", value: 50, active: true, minOrderInr: 0 },
  { code: "HALF50", type: "percentage", value: 50, active: true, minOrderInr: 0 },
  { code: "INVITE20", type: "percentage", value: 20, active: true, minOrderInr: 0 },
  { code: "SAVE20", type: "percentage", value: 20, active: true, minOrderInr: 0 },
  { code: "FLAT100", type: "flat", value: 100, active: true, minOrderInr: 199 },
];

async function run() {
  console.log(`Connecting to MongoDB database "${dbName}"...`);
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;

  // 1. Seed 211 templates from src/data/templates.json (non-destructive upsert)
  const templatesPath = path.join(process.cwd(), "src", "data", "templates.json");
  const templates = JSON.parse(fs.readFileSync(templatesPath, "utf8"));
  const tplCol = db.collection("templates");
  await tplCol.createIndex({ templateId: 1 }, { unique: true });
  await tplCol.createIndex({ slug: 1 }, { unique: true });
  await tplCol.createIndex({ status: 1 });
  await tplCol.createIndex({ isBestSeller: 1 });

  const now = new Date();
  const tplOps = templates.map((t) => ({
    updateOne: {
      filter: { templateId: t._id },
      update: {
        $setOnInsert: {
          templateId: t._id,
          creatomateTemplateId: t.creatomateTemplateId || "",
          title: t.title,
          slug: t.slug,
          description: t.description || "",
          category: t.category || [],
          price: Number(t.price) || 599,
          discountPrice: t.discountPrice ? Number(t.discountPrice) : undefined,
          keywords: t.keywords || [],
          thumbnailUrl: t.thumbnailUrl || "",
          status: t.status || "published",
          previewUrl: t.previewUrl ?? null,
          s3VideoUrl: t.s3VideoUrl || "",
          s3JsonUrl: t.s3JsonUrl || undefined,
          s3HDVideoUrl: t.s3HDVideoUrl || undefined,
          duration: String(t.duration || "25"),
          functionCount: t.functionCount || undefined,
          functions: t.functions || [],
          isBestSeller: Boolean(t.isBestSeller),
          createdAt: t.createdAt ? new Date(t.createdAt) : now,
          updatedAt: now,
        },
      },
      upsert: true,
    },
  }));
  const tplRes = await tplCol.bulkWrite(tplOps, { ordered: false });
  const tplCount = await tplCol.countDocuments();
  console.log(
    `Templates seeded: ${tplRes.upsertedCount} inserted, ${tplCount} total in DB.`
  );

  // 2. Seed default coupons
  const couponCol = db.collection("coupons");
  await couponCol.createIndex({ code: 1 }, { unique: true });
  for (const c of DEFAULT_COUPONS) {
    await couponCol.updateOne(
      { code: c.code },
      {
        $setOnInsert: {
          ...c,
          usedCount: 0,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }
  console.log(`Coupons ready: ${await couponCol.countDocuments()} total in DB.`);

  // 3. Seed Admin user & create indexes for users/drafts/orders/webhooks/inquiries
  const usersCol = db.collection("users");
  await usersCol.createIndex({ uid: 1 }, { unique: true });
  await usersCol.createIndex({ email: 1 }, { unique: true });

  const adminEmail = (
    process.env.ADMIN_EMAIL ||
    process.env.SMTP_USER ||
    "adityaastic@gmail.com"
  )
    .trim()
    .toLowerCase();
  const adminUid = `usr_${crypto.createHash("sha256").update(adminEmail).digest("hex").slice(0, 12)}`;
  await usersCol.updateOne(
    { email: adminEmail },
    {
      $set: { role: "admin", updatedAt: now },
      $setOnInsert: {
        uid: adminUid,
        email: adminEmail,
        firstName: "Admin",
        lastName: "InviteBazar",
        phone: "+91 87370 29643",
        lastLoginAt: now,
        createdAt: now,
      },
    },
    { upsert: true }
  );
  console.log(`Admin account ready: ${adminEmail}`);

  const draftsCol = db.collection("drafts");
  await draftsCol.createIndex({ draftId: 1 }, { unique: true });
  await draftsCol.createIndex({ userEmail: 1 });

  const ordersCol = db.collection("orders");
  await ordersCol.createIndex({ orderId: 1 }, { unique: true });
  await ordersCol.createIndex({ "customer.email": 1 });
  await ordersCol.createIndex({ dodoSessionId: 1 });
  await ordersCol.createIndex({ dodoPaymentId: 1 });

  const webhooksCol = db.collection("webhook_events");
  await webhooksCol.createIndex({ webhookId: 1 }, { unique: true });

  const inquiriesCol = db.collection("inquiries");
  await inquiriesCol.createIndex({ ticketId: 1 }, { unique: true });
  await inquiriesCol.createIndex({ email: 1 });

  console.log("All indexes created cleanly!");
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
