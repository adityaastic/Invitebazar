import fs from "node:fs";
import path from "node:path";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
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

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID?.trim();
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID?.trim();
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY?.trim();
const BUCKET = process.env.R2_BUCKET_NAME?.trim() || "invitemedia";
const PUBLIC_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ||
  "https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev"
).replace(/\/+$/, "");

if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
  console.error("Missing R2 credentials in .env.local");
  process.exit(1);
}

if (BUCKET !== "invitemedia") {
  console.error(`Refusing to run: R2_BUCKET_NAME must be "invitemedia", got "${BUCKET}"`);
  process.exit(1);
}

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
  },
});

const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
};

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "image/avif": ".avif",
};

const IMAGE_EXTS = new Set(Object.keys(EXT_TO_MIME));

async function existsInR2(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function putToR2(key, body, contentType) {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
}

function walkImages(dir, baseDir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkImages(full, baseDir));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXTS.has(ext)) {
        const rel = path.relative(baseDir, full).replace(/\\/g, "/");
        results.push({ full, key: rel, ext });
      }
    }
  }
  return results;
}

async function runWithConcurrency(items, limit, worker) {
  let idx = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  console.log(`Target R2 bucket: ${BUCKET}`);
  console.log(`Public base URL:  ${PUBLIC_URL}`);

  const publicDir = path.join(process.cwd(), "public");
  const localImages = walkImages(publicDir, publicDir);
  console.log(`\n1) Uploading ${localImages.length} local images from public/ ...`);

  let localUploaded = 0;
  let localSkipped = 0;
  await runWithConcurrency(localImages, 8, async (item) => {
    if (await existsInR2(item.key)) {
      localSkipped++;
      return;
    }
    const buf = fs.readFileSync(item.full);
    const mime = EXT_TO_MIME[item.ext] || "application/octet-stream";
    await putToR2(item.key, buf, mime);
    localUploaded++;
  });
  console.log(`Local public/ images: ${localUploaded} uploaded, ${localSkipped} already existed.`);

  // 2) Migrate all 211 template thumbnails in src/data/templates.json to R2
  const templatesPath = path.join(process.cwd(), "src", "data", "templates.json");
  const templates = JSON.parse(fs.readFileSync(templatesPath, "utf8"));
  console.log(`\n2) Syncing ${templates.length} template thumbnails to R2...`);

  let tplUploaded = 0;
  let tplSkipped = 0;
  let tplFailed = 0;

  await runWithConcurrency(templates, 8, async (tpl) => {
    const rawUrl = String(tpl.thumbnailUrl || "").trim();
    if (!rawUrl) return;

    // Already on our invitemedia R2 bucket
    if (rawUrl.startsWith(PUBLIC_URL + "/")) {
      tplSkipped++;
      return;
    }

    // Local relative path (already uploaded in step 1!)
    if (rawUrl.startsWith("/")) {
      const key = rawUrl.replace(/^\/+/, "");
      tpl.thumbnailUrl = `${PUBLIC_URL}/${key}`;
      tplSkipped++;
      return;
    }

    // External URL (e.g. CloudFront) -> download and upload to R2
    if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
      try {
        const parsed = new URL(rawUrl);
        let ext = path.extname(parsed.pathname).toLowerCase();
        if (!IMAGE_EXTS.has(ext)) ext = ".jpg";
        const safeId = String(tpl._id || tpl.slug).replace(/[^a-zA-Z0-9_-]/g, "");
        const key = `templates/thumbnails/${safeId}${ext}`;

        if (!(await existsInR2(key))) {
          const res = await fetch(rawUrl, {
            headers: { "User-Agent": "Mozilla/5.0 (InviteBazar R2 Sync)" },
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status} fetching ${rawUrl}`);
          }
          const ctHeader = (res.headers.get("content-type") || "")
            .split(";")[0]
            .trim()
            .toLowerCase();
          const finalMime =
            MIME_TO_EXT[ctHeader] ? ctHeader : EXT_TO_MIME[ext] || "image/jpeg";
          const arrBuf = await res.arrayBuffer();
          await putToR2(key, Buffer.from(arrBuf), finalMime);
          tplUploaded++;
        } else {
          tplSkipped++;
        }
        tpl.thumbnailUrl = `${PUBLIC_URL}/${key}`;
      } catch (err) {
        tplFailed++;
        console.error(`  Failed thumbnail for ${tpl._id} (${rawUrl}):`, err.message);
      }
    }
  });

  fs.writeFileSync(templatesPath, JSON.stringify(templates, null, 2) + "\n", "utf8");
  console.log(
    `Template thumbnails: ${tplUploaded} uploaded, ${tplSkipped} mapped/skipped, ${tplFailed} failed.`
  );

  // 3) Sync updated R2 thumbnailUrls into MongoDB templates collection (if configured)
  const mongoUri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim() || "invitebazar";
  if (mongoUri) {
    console.log(`\n3) Updating template thumbnailUrls in MongoDB (${dbName})...`);
    try {
      await mongoose.connect(mongoUri, { dbName, serverSelectionTimeoutMS: 10000 });
      const db = mongoose.connection.db;
      const tplCol = db.collection("templates");
      const ops = templates
        .filter((t) => t._id && t.thumbnailUrl)
        .map((t) => ({
          updateOne: {
            filter: { templateId: t._id },
            update: { $set: { thumbnailUrl: t.thumbnailUrl, updatedAt: new Date() } },
          },
        }));
      if (ops.length > 0) {
        const res = await tplCol.bulkWrite(ops, { ordered: false });
        console.log(
          `MongoDB templates updated: matched=${res.matchedCount}, modified=${res.modifiedCount}`
        );
      }
      await mongoose.disconnect();
    } catch (err) {
      console.warn("MongoDB thumbnail sync skipped/failed:", err.message);
    }
  }

  console.log("\nDone!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
