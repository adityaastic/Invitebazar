import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TEMPLATES_JSON = path.join(ROOT, "src", "data", "templates.json");
const STORAGE_DIR = path.join(ROOT, "storage", "templates");

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    slug: null,
    category: null,
    limit: 5,
    all: false,
    concurrency: 3,
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--all") opts.all = true;
    else if (a === "--slug" && args[i + 1]) opts.slug = args[++i];
    else if (a === "--category" && args[i + 1]) opts.category = args[++i];
    else if (a === "--limit" && args[i + 1]) opts.limit = parseInt(args[++i], 10);
    else if (a === "--concurrency" && args[i + 1])
      opts.concurrency = Math.max(1, parseInt(args[++i], 10));
  }
  return opts;
}

async function downloadFile(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 256) {
    return { skipped: true, bytes: fs.statSync(dest).size };
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.tmp`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (InviteBazar Downloader)" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dest);
  return { skipped: false, bytes: buf.length };
}

async function downloadTemplate(tpl, idx, total) {
  const dir = path.join(STORAGE_DIR, tpl._id);
  const jsonUrl =
    tpl.s3JsonUrl ||
    `https://d3u6p79xhaw6jk.cloudfront.net/templates/${tpl._id}/source.json`;
  const hdUrl =
    tpl.s3HDVideoUrl ||
    `https://d3u6p79xhaw6jk.cloudfront.net/templates/${tpl._id}/hd-video.mp4`;

  const jsonRes = await downloadFile(jsonUrl, path.join(dir, "source.json"));
  const vidRes = await downloadFile(hdUrl, path.join(dir, "hd-video.mp4"));
  const mb = (vidRes.bytes / (1024 * 1024)).toFixed(1);
  const status = vidRes.skipped && jsonRes.skipped ? "cached" : "downloaded";
  console.log(`[${idx + 1}/${total}] ${status} ${tpl.slug} (${mb} MB)`);
}

async function main() {
  const opts = parseArgs();
  const allTemplates = JSON.parse(fs.readFileSync(TEMPLATES_JSON, "utf-8"));
  let targets = allTemplates;

  if (opts.slug) {
    targets = allTemplates.filter(
      (t) => t.slug === opts.slug || t._id === opts.slug
    );
  } else if (opts.category) {
    const q = opts.category.toLowerCase();
    targets = allTemplates.filter((t) =>
      (t.category || []).some((c) =>
        String(c.categoryName || "")
          .toLowerCase()
          .includes(q)
      )
    );
  }

  if (!opts.all && !opts.slug) {
    targets = targets.slice(0, opts.limit);
  }

  console.log(
    `Downloading clean HD videos & source.json for ${targets.length} template(s) into ${STORAGE_DIR}...`
  );

  let cursor = 0;
  let failed = 0;

  async function worker() {
    while (cursor < targets.length) {
      const i = cursor++;
      try {
        await downloadTemplate(targets[i], i, targets.length);
      } catch (err) {
        failed++;
        console.error(`[${i + 1}/${targets.length}] FAILED ${targets[i].slug}:`, err.message);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(opts.concurrency, targets.length || 1) }, () =>
      worker()
    )
  );
  console.log(`Done. Completed: ${targets.length - failed}, Failed: ${failed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
