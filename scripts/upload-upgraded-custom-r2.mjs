import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import mongoose from "mongoose";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const eq = l.indexOf("=");
    if (eq === -1) continue;
    const k = l.slice(0, eq).trim();
    const v = l.slice(eq + 1).trim();
    if (k && !process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID?.trim();
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID?.trim();
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY?.trim();
const BUCKET = process.env.R2_BUCKET_NAME?.trim() || "invitemedia";
const PUBLIC_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ||
  "https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev"
).replace(/\/+$/, "");

if (BUCKET !== "invitemedia") {
  throw new Error(`Expected invitemedia bucket, got ${BUCKET}`);
}

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: ACCESS_KEY_ID, secretAccessKey: SECRET_ACCESS_KEY },
});

const templatesPath = path.join(process.cwd(), "src", "data", "templates.json");
const templates = JSON.parse(fs.readFileSync(templatesPath, "utf8"));
const custom = templates.filter((t) => String(t._id).startsWith("custom_"));

let idx = 0;
let uploaded = 0;
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (idx < custom.length) {
      const tpl = custom[idx++];
      const slug = tpl.slug;
      const localPath = path.join(
        process.cwd(),
        "public",
        "templates",
        "custom",
        slug,
        "thumbnail-hd.webp"
      );
      if (!fs.existsSync(localPath)) {
        throw new Error(`Missing upgraded thumbnail: ${localPath}`);
      }
      const buf = fs.readFileSync(localPath);
      const shortHash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8);
      const key = `templates/custom/${slug}/thumb-${shortHash}.webp`;
      let exists = false;
      try {
        await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
        exists = true;
      } catch {
        exists = false;
      }
      if (!exists) {
        await s3.send(
          new PutObjectCommand({
            Bucket: BUCKET,
            Key: key,
            Body: buf,
            ContentType: "image/webp",
            CacheControl: "public, max-age=31536000, immutable",
          })
        );
        uploaded++;
      }
      tpl.thumbnailUrl = `${PUBLIC_URL}/${key}`;
    }
  })
);

fs.writeFileSync(templatesPath, JSON.stringify(templates, null, 2) + "\n", "utf8");
console.log(`Uploaded ${uploaded} HD illustrated thumbnails to invitemedia R2 and updated templates.json!`);

const uri = process.env.MONGODB_URI?.trim();
const dbName = process.env.MONGODB_DB_NAME?.trim() || "invitebazar";
if (uri) {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  const tplCol = mongoose.connection.db.collection("templates");
  const ops = custom.map((t) => ({
    updateOne: {
      filter: { templateId: t._id },
      update: {
        $set: {
          thumbnailUrl: t.thumbnailUrl,
          s3VideoUrl: t.s3VideoUrl,
          s3HDVideoUrl: t.s3HDVideoUrl,
          duration: t.duration,
          updatedAt: new Date(),
        },
      },
    },
  }));
  const res = await tplCol.bulkWrite(ops, { ordered: false });
  console.log(`Synced MongoDB custom templates: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
  await mongoose.disconnect();
}
