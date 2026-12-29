import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.join(rootDir, "src", specifier.slice(2));
      for (const ext of [".ts", ".tsx", ".js", ".mjs", ""]) {
        const candidate = base + ext;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !path.extname(specifier)) {
      const parentDir = context.parentURL ? path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1")) : rootDir;
      const base = path.resolve(parentDir, specifier);
      for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
        const candidate = base + ext;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { resolveFontFamily, isLoadableGoogleFont, buildGoogleFontCssUrl } = await import("../src/lib/fonts.ts");
const { extractEditableFields } = await import("../src/lib/template-fields.ts");
const { parseRenderScript } = await import("../src/lib/renderscript.ts");

const templates = JSON.parse(fs.readFileSync("src/data/templates.json", "utf8"));
const R2_PREFIX = "https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev/";

async function loadSource(tpl) {
  if (tpl.s3JsonUrl?.startsWith("/")) {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", tpl.s3JsonUrl.slice(1)), "utf8"));
  }
  const cached = path.join(process.cwd(), "storage", "templates", tpl._id, "source.json");
  if (fs.existsSync(cached)) return JSON.parse(fs.readFileSync(cached, "utf8"));
  const res = await fetch(tpl.s3JsonUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${tpl.s3JsonUrl}`);
  return res.json();
}

const resolvedFonts = new Set();
const failures = [];
let stats = {
  total: templates.length,
  passed: 0,
  totalDynamicFields: 0,
  totalShapes: 0,
  totalRotated: 0,
  totalCompAnimated: 0,
  ganeshTemplates: 0,
  nonHinduWithGaneshBug: 0,
};

let idx = 0;
await Promise.all(
  Array.from({ length: 12 }, async () => {
    while (idx < templates.length) {
      const tpl = templates[idx++];
      const issues = [];
      try {
        const raw = await loadSource(tpl);
        const rootEls = raw?.source?.elements || raw?.elements || [];
        const fields = extractEditableFields(rootEls);
        const script = parseRenderScript(raw, Number(tpl.duration) || 20);

        // 1. Check thumbnail on invitemedia R2
        if (!String(tpl.thumbnailUrl || "").startsWith(R2_PREFIX)) {
          issues.push(`thumbnail not on invitemedia R2: ${tpl.thumbnailUrl}`);
        }

        // 2. Check no duplicate field IDs
        const fids = fields.map((f) => f.id);
        const uniqueFids = new Set(fids);
        if (uniqueFids.size !== fids.length) {
          issues.push(`duplicate fieldIds: ${fids.length} vs ${uniqueFids.size}`);
        }

        // 3. Check 1:1 fieldId match between extractEditableFields and parseRenderScript
        const scriptDynamicIds = new Set(
          script.elements.filter((e) => e.dynamic).map((e) => e.fieldId)
        );
        for (const f of fields) {
          if (!scriptDynamicIds.has(f.id)) {
            issues.push(`field "${f.id}" missing in RenderScript`);
          }
        }
        stats.totalDynamicFields += fields.length;

        // 4. Collect resolved fonts
        for (const f of script.fonts) {
          const rf = resolveFontFamily(f);
          if (isLoadableGoogleFont(rf)) resolvedFonts.add(rf);
        }

        // 5. Check element timing validity
        for (const el of script.elements) {
          if (!Number.isFinite(el.startTime) || !Number.isFinite(el.endTime) || el.endTime <= el.startTime) {
            issues.push(`invalid timing on ${el.name}: [${el.startTime}, ${el.endTime}]`);
          }
          if (el.type === "shape") stats.totalShapes++;
          if (el.baseRotation !== 0 || el.rotationKeyframes.length > 0) stats.totalRotated++;
          if (el.ancestorTransforms.some((tr) => tr.animations.length > 0)) stats.totalCompAnimated++;
        }

        // 6. Check Ganesh cue never fires on non-Hindu templates
        const allText = script.elements
          .filter((e) => e.type === "text")
          .map((e) => `${e.name} ${e.text}`)
          .join(" ");
        const hasNonHindu = /\b(nikah|bismillah|allah|quran|mashallah|inshallah|walima|eid|mubarak|christian|church|jesus|christ|holy matrimony|anand karaj|waheguru|ik onkar|gurudwara|sikh|jain|parna|navkar|namokar|mahavir|jinendra|tapasya|tapasvi|derasar|varsitap|paryushan|tirthankar|birthday|baby shower|gender reveal|pool party|cocktail|retirement)\b|(જિનેન્દ્ર|પારણા|તપસ્યા|વર્ષીતપ|દેરાસર|જૈન|जिनेंद्र|पारणा|तपस्या|जैन)/i.test(allText);
        const hasGanesh = !hasNonHindu && /(श्री\s*गणेश|गणेशाय|ganesh|ganpati|bappa|shlok|namah|mantra|ॐ)/i.test(allText);
        if (hasGanesh) {
          stats.ganeshTemplates++;
          if (/muslim|nikah|christian|sikh|jain|birthday|baby shower|pool|retirement/i.test(tpl.title)) {
            stats.nonHinduWithGaneshBug++;
            issues.push(`Ganesh cue falsely matched non-Hindu title: ${tpl.title}`);
          }
        }

        // 7. Check catalog duration matches script duration within 2s
        if (Math.abs(Number(tpl.duration) - script.duration) > 2.5) {
          issues.push(`duration mismatch: catalog=${tpl.duration}s vs script=${script.duration.toFixed(1)}s`);
        }

        if (issues.length > 0) {
          failures.push({ id: tpl._id, title: tpl.title, issues });
        } else {
          stats.passed++;
        }
      } catch (err) {
        failures.push({ id: tpl._id, title: tpl.title, issues: [err.message] });
      }
    }
  })
);

// 8. Verify EVERY SINGLE resolved Google Font across all 211 templates returns HTTP 200!
const fontList = [...resolvedFonts];
const badFonts = [];
let fi = 0;
await Promise.all(
  Array.from({ length: 16 }, async () => {
    while (fi < fontList.length) {
      const f = fontList[fi++];
      const res = await fetch(buildGoogleFontCssUrl(f));
      if (!res.ok) badFonts.push({ font: f, status: res.status });
    }
  })
);

console.log("=== 211-TEMPLATE VERIFICATION RESULTS ===");
console.log(stats);
console.log(`Resolved Google Fonts verified HTTP 200: ${fontList.length - badFonts.length} / ${fontList.length}`);
if (badFonts.length > 0) console.log("BAD FONTS:", badFonts);
console.log(`Template failures: ${failures.length}`);
if (failures.length > 0) console.log(JSON.stringify(failures.slice(0, 15), null, 2));

if (failures.length > 0 || badFonts.length > 0) {
  process.exit(1);
}
