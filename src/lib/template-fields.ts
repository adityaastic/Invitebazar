import type { TemplateItem } from "./constants";

export interface EditableField {
  id: string;
  label: string;
  type: "text" | "image";
  value: string;
  elementName: string;
  aspectRatio?: number;
  sceneIndex?: number;
  sceneTime?: number;
  sceneDuration?: number;
  // Visual layout properties from source.json
  x?: string;
  y?: string;
  width?: string;
  height?: string;
  fillColor?: string;
  fontFamily?: string;
  fontWeight?: string;
  xAlignment?: string;
  yAlignment?: string;
  shadowColor?: string;
}

export interface SceneDefinition {
  id: string;
  name: string;
  time: number;
  duration: number;
  elements: EditableField[];
}

const DEFAULT_DIMENSIONS = { width: 1080, height: 1920 };

function parseDimension(val: unknown, total: number): number | null {
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val !== "string") return null;
  const pct = /^(-?[\d.]+)\s*%$/.exec(val.trim());
  if (pct) {
    const n = parseFloat(pct[1]);
    return Number.isFinite(n) ? (n / 100) * total : null;
  }
  const px = /^(-?[\d.]+)\s*(?:px)?$/.exec(val.trim());
  if (px) {
    const n = parseFloat(px[1]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseScale(val: unknown): number {
  if (val == null) return 1;
  if (typeof val === "number") return Number.isFinite(val) && val > 0 ? val : 1;
  if (typeof val !== "string") return 1;
  const pct = /^(-?[\d.]+)\s*%$/.exec(val.trim());
  if (pct) {
    const n = parseFloat(pct[1]) / 100;
    return Number.isFinite(n) && n > 0 ? n : 1;
  }
  const num = parseFloat(val);
  return Number.isFinite(num) && num > 0 ? num : 1;
}

function parseAspectRatioFromName(name: unknown): number | undefined {
  if (typeof name !== "string") return undefined;
  if (/\(\s*square\s*\)/i.test(name)) return 1;
  const m = /\(\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)/i.exec(name);
  if (!m) return undefined;
  const w = parseFloat(m[1]);
  const h = parseFloat(m[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return undefined;
  const r = w / h;
  return r >= 0.1 && r <= 10 ? r : undefined;
}

function computeAspectRatio(
  el: Record<string, unknown>,
  dims = DEFAULT_DIMENSIONS
): number | undefined {
  const w = parseDimension(el.width, dims.width);
  const h = parseDimension(el.height, dims.height);
  if (w == null || h == null || w <= 0 || h <= 0) {
    return parseAspectRatioFromName(el.name);
  }
  const ratio = (w * parseScale(el.x_scale)) / (h * parseScale(el.y_scale));
  return Number.isFinite(ratio) && ratio > 0 ? ratio : parseAspectRatioFromName(el.name);
}

export function formatFieldLabel(label: string): string {
  const parts = label.split("›");
  const raw = (parts[parts.length - 1] || label).trim();
  const dedupMatch = /^(.*)#(\d+)$/.exec(raw);
  if (dedupMatch) {
    return `${dedupMatch[1].trim()} (${dedupMatch[2]})`;
  }
  return raw;
}

export function getMaxCharLimit(elementName: string): number {
  if (/initial/i.test(elementName)) return 2;
  if (/name/i.test(elementName)) return 100;
  return 80;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveColor(fillColor: unknown): string {
  if (typeof fillColor === "string") return fillColor;
  if (Array.isArray(fillColor) && fillColor.length > 0) {
    const first = fillColor[0] as Record<string, unknown>;
    if (first && typeof first.color === "string") return first.color;
  }
  return "#ffffff";
}

export function extractEditableFields(
  elements: Record<string, unknown>[] = [],
  parentPath = "",
  dims = DEFAULT_DIMENSIONS,
  parentTime = 0,
  parentDuration = 8,
  seenFieldIds = new Map<string, number>()
): EditableField[] {
  const result: EditableField[] = [];

  const allocateUniqueFieldId = (rawName: string, suffix: "text" | "source") => {
    const baseKey = `${rawName}.${suffix}`;
    const count = (seenFieldIds.get(baseKey) || 0) + 1;
    seenFieldIds.set(baseKey, count);
    return count === 1 ? baseKey : `${rawName}#${count}.${suffix}`;
  };

  for (const el of elements) {
    const rawName = String(el.name ?? el.id ?? "");
    const cleanName = rawName.replace(/^[a-z0-9-]+$/, "").trim() || rawName;
    const fullLabel = parentPath ? `${parentPath} › ${cleanName}` : cleanName;
    const elTime = typeof el.time === "number" ? parentTime + el.time : parentTime;
    const elDuration = typeof el.duration === "number" ? el.duration : parentDuration;

    if (el.dynamic) {
      if (el.type === "image" || (el.source !== undefined && el.source !== null && el.type !== "video")) {
        const fieldId = allocateUniqueFieldId(rawName, "source");
        const count = seenFieldIds.get(`${rawName}.source`) || 1;
        const displayName = count === 1 ? rawName : `${rawName}#${count}`;
        const displayLabel = count === 1 ? fullLabel : `${fullLabel}#${count}`;
        result.push({
          id: fieldId,
          label: displayLabel,
          type: "image",
          value: typeof el.source === "string" && el.source.startsWith("http") ? el.source : "",
          elementName: displayName,
          aspectRatio: computeAspectRatio(el, dims),
          sceneTime: parentTime,
          sceneDuration: parentDuration,
          x: typeof el.x === "string" ? el.x : "50%",
          y: typeof el.y === "string" ? el.y : "35%",
          width: typeof el.width === "string" ? el.width : "45%",
          height: typeof el.height === "string" ? el.height : "35%",
        });
      } else {
        const fieldId = allocateUniqueFieldId(rawName, "text");
        const count = seenFieldIds.get(`${rawName}.text`) || 1;
        const displayName = count === 1 ? rawName : `${rawName}#${count}`;
        const displayLabel = count === 1 ? fullLabel : `${fullLabel}#${count}`;
        result.push({
          id: fieldId,
          label: displayLabel,
          type: "text",
          value: typeof el.text === "string" ? el.text : "",
          elementName: displayName,
          sceneTime: parentTime,
          sceneDuration: parentDuration,
          x: typeof el.x === "string" ? el.x : "10%",
          y: typeof el.y === "string" ? el.y : "20%",
          width: typeof el.width === "string" ? el.width : "80%",
          height: typeof el.height === "string" ? el.height : "6%",
          fillColor: resolveColor(el.fill_color),
          fontFamily: typeof el.font_family === "string" ? el.font_family : "Space Grotesk",
          fontWeight: typeof el.font_weight === "string" ? el.font_weight : "600",
          xAlignment: typeof el.x_alignment === "string" ? el.x_alignment : "50%",
          yAlignment: typeof el.y_alignment === "string" ? el.y_alignment : "50%",
          shadowColor: typeof el.shadow_color === "string" ? el.shadow_color : "rgba(0,0,0,0.45)",
        });
      }
    }

    if (Array.isArray(el.elements)) {
      const nextDims = {
        width: parseDimension(el.width, dims.width) ?? dims.width,
        height: parseDimension(el.height, dims.height) ?? dims.height,
      };
      result.push(
        ...extractEditableFields(
          el.elements as Record<string, unknown>[],
          fullLabel,
          nextDims,
          elTime,
          typeof el.duration === "number" ? Number(el.duration) : elDuration,
          seenFieldIds
        )
      );
    }
  }

  return result;
}

export function buildFallbackTemplateSource(template: TemplateItem) {
  const catName = template.category?.[0]?.categoryName || "Wedding";
  const isBaby = /baby|naming|mundan|annaprashan|jalwa/i.test(catName + " " + template.title);
  const isBirthday = /birthday/i.test(catName + " " + template.title);
  const isHouse = /house|griha|inauguration|opening/i.test(catName + " " + template.title);
  const isReligious = /ganpati|bappa|religious|jain|mata|janmashtami|satyanarayan|lohri/i.test(
    catName + " " + template.title
  );

  if (isBaby) {
    return {
      source: {
        width: 1080,
        height: 1920,
        elements: [
          {
            id: "comp-main",
            name: "Composition-Main",
            type: "composition",
            elements: [
              {
                id: "scene-1",
                name: "Composition-Intro",
                type: "composition",
                time: 1.0,
                duration: 8.5,
                elements: [
                  {
                    name: "Ganpati-Mantra",
                    type: "text",
                    dynamic: true,
                    text: "|| Shree Ganeshaya Namah ||",
                    x: "15%",
                    y: "20%",
                    width: "70%",
                    height: "4%",
                    fill_color: "#a00000",
                    font_family: "Playfair Display",
                  },
                  {
                    name: "Blessings-Line",
                    type: "text",
                    dynamic: true,
                    text: "With the blessings of Almighty God,",
                    x: "15%",
                    y: "30%",
                    width: "70%",
                    height: "4%",
                    fill_color: "#79590c",
                  },
                  {
                    name: "Parents-Name",
                    type: "text",
                    dynamic: true,
                    text: "Richa & Ruchit Sharma",
                    x: "12%",
                    y: "36%",
                    width: "76%",
                    height: "6%",
                    fill_color: "#79590c",
                  },
                  {
                    name: "Invitation-Title",
                    type: "text",
                    dynamic: true,
                    text: template.title.split("|")[1]?.trim() || "Baby Celebration",
                    x: "12%",
                    y: "46%",
                    width: "76%",
                    height: "6%",
                    fill_color: "#9a3412",
                  },
                  {
                    name: "Baby-Photo (square)",
                    type: "image",
                    dynamic: true,
                    source: "",
                    x: "30%",
                    y: "55%",
                    width: "40%",
                    height: "22%",
                  },
                ],
              },
              {
                id: "scene-2",
                name: "Composition-Details",
                type: "composition",
                time: 10.0,
                duration: 12.0,
                elements: [
                  {
                    name: "Event-Date",
                    type: "text",
                    dynamic: true,
                    text: "Sunday, 24th November 2026",
                    x: "12%",
                    y: "26%",
                    width: "76%",
                    height: "5%",
                    fill_color: "#79590c",
                  },
                  {
                    name: "Event-Time",
                    type: "text",
                    dynamic: true,
                    text: "From 5:00 PM Onwards",
                    x: "15%",
                    y: "34%",
                    width: "70%",
                    height: "4%",
                    fill_color: "#79590c",
                  },
                  {
                    name: "Event-Venue",
                    type: "text",
                    dynamic: true,
                    text: "The Grand Emerald Banquet,\nMG Road, Surat",
                    x: "14%",
                    y: "44%",
                    width: "72%",
                    height: "8%",
                    fill_color: "#79590c",
                  },
                  {
                    name: "RSVP-Family",
                    type: "text",
                    dynamic: true,
                    text: "RSVP: The Sharma & Verma Family",
                    x: "15%",
                    y: "58%",
                    width: "70%",
                    height: "4%",
                    fill_color: "#79590c",
                  },
                ],
              },
            ],
          },
        ],
      },
    };
  }

  if (isBirthday) {
    return {
      source: {
        width: 1080,
        height: 1920,
        elements: [
          {
            id: "comp-bday",
            name: "Composition-Main",
            type: "composition",
            elements: [
              {
                id: "scene-1",
                name: "Composition-Intro",
                type: "composition",
                time: 1.0,
                duration: 9.0,
                elements: [
                  {
                    name: "Invitation-Line",
                    type: "text",
                    dynamic: true,
                    text: "JOIN US TO CELEBRATE",
                    x: "12%",
                    y: "22%",
                    width: "76%",
                    height: "4%",
                    fill_color: "#ffffff",
                  },
                  {
                    name: "Celebrant-Name",
                    type: "text",
                    dynamic: true,
                    text: "Aarav's 1st Birthday!",
                    x: "10%",
                    y: "30%",
                    width: "80%",
                    height: "7%",
                    fill_color: "#fde047",
                  },
                  {
                    name: "Parents-Line",
                    type: "text",
                    dynamic: true,
                    text: "Hosted with love by Neha & Vikram",
                    x: "14%",
                    y: "40%",
                    width: "72%",
                    height: "4%",
                    fill_color: "#ffffff",
                  },
                  {
                    name: "Photo (square)",
                    type: "image",
                    dynamic: true,
                    source: "",
                    x: "28%",
                    y: "48%",
                    width: "44%",
                    height: "24%",
                  },
                ],
              },
              {
                id: "scene-2",
                name: "Composition-Venue",
                type: "composition",
                time: 10.5,
                duration: 10.0,
                elements: [
                  {
                    name: "Party-Date",
                    type: "text",
                    dynamic: true,
                    text: "Saturday, 15th December 2026",
                    x: "12%",
                    y: "28%",
                    width: "76%",
                    height: "5%",
                    fill_color: "#ffffff",
                  },
                  {
                    name: "Party-Time",
                    type: "text",
                    dynamic: true,
                    text: "Cake Cutting at 6:30 PM",
                    x: "15%",
                    y: "36%",
                    width: "70%",
                    height: "4%",
                    fill_color: "#fde047",
                  },
                  {
                    name: "Party-Venue",
                    type: "text",
                    dynamic: true,
                    text: "Rainbow Kids Lounge & Banquet,\nBandra West, Mumbai",
                    x: "14%",
                    y: "45%",
                    width: "72%",
                    height: "8%",
                    fill_color: "#ffffff",
                  },
                ],
              },
            ],
          },
        ],
      },
    };
  }

  if (isHouse || isReligious) {
    return {
      source: {
        width: 1080,
        height: 1920,
        elements: [
          {
            id: "comp-rel",
            name: "Composition-Main",
            type: "composition",
            elements: [
              {
                id: "scene-1",
                name: "Composition-Invite",
                type: "composition",
                time: 1.5,
                duration: 9.0,
                elements: [
                  {
                    name: "Mantra-Line",
                    type: "text",
                    dynamic: true,
                    text: "|| Shree Ganeshaya Namah ||",
                    x: "14%",
                    y: "18%",
                    width: "72%",
                    height: "4%",
                    fill_color: "#fef08a",
                  },
                  {
                    name: "Invitation-Line",
                    type: "text",
                    dynamic: true,
                    text: "We cordially invite you and your family to",
                    x: "12%",
                    y: "26%",
                    width: "76%",
                    height: "4%",
                    fill_color: "#ffffff",
                  },
                  {
                    name: "Ceremony-Title",
                    type: "text",
                    dynamic: true,
                    text: template.title.split("|")[1]?.trim() || "Auspicious Celebration",
                    x: "10%",
                    y: "33%",
                    width: "80%",
                    height: "6%",
                    fill_color: "#fde047",
                  },
                  {
                    name: "Host-Name",
                    type: "text",
                    dynamic: true,
                    text: "Smt. Kavita & Shri Rajesh Patel",
                    x: "12%",
                    y: "43%",
                    width: "76%",
                    height: "5%",
                    fill_color: "#ffffff",
                  },
                ],
              },
              {
                id: "scene-2",
                name: "Composition-Schedule",
                type: "composition",
                time: 11.0,
                duration: 11.0,
                elements: [
                  {
                    name: "Event-Date",
                    type: "text",
                    dynamic: true,
                    text: "Thursday, 19th November 2026",
                    x: "12%",
                    y: "26%",
                    width: "76%",
                    height: "5%",
                    fill_color: "#fde047",
                  },
                  {
                    name: "Event-Time",
                    type: "text",
                    dynamic: true,
                    text: "Puja: 10:30 AM | Mahaprasad: 12:30 PM",
                    x: "10%",
                    y: "34%",
                    width: "80%",
                    height: "4%",
                    fill_color: "#ffffff",
                  },
                  {
                    name: "Event-Venue",
                    type: "text",
                    dynamic: true,
                    text: "306, Avishkar Residency,\nAdajan, Surat - 395009",
                    x: "14%",
                    y: "44%",
                    width: "72%",
                    height: "8%",
                    fill_color: "#ffffff",
                  },
                ],
              },
            ],
          },
        ],
      },
    };
  }

  // Default Wedding / Engagement multi-scene structure matching IM255
  return {
    source: {
      width: 1080,
      height: 1920,
      elements: [
        {
          id: "comp-wed",
          name: "Composition-TW5",
          type: "composition",
          elements: [
            {
              id: "scene-1",
              name: "Composition-X7W",
              type: "composition",
              time: 4.5,
              duration: 7.0,
              elements: [
                {
                  name: "Invitation-Line",
                  type: "text",
                  dynamic: true,
                  text: "YOU ARE CORDIALLY INVITED",
                  x: "9.3%",
                  y: "14%",
                  width: "81.4%",
                  height: "3.5%",
                  fill_color: "#ffffff",
                  font_family: "Fanwood Text",
                },
                {
                  name: "Celebration-Line",
                  type: "text",
                  dynamic: true,
                  text: "to celebrate the",
                  x: "9.3%",
                  y: "18%",
                  width: "81.4%",
                  height: "3%",
                  fill_color: "#ffffff",
                  font_family: "Fanwood Text",
                },
                {
                  name: "Wedding-Title",
                  type: "text",
                  dynamic: true,
                  text: "GRAND WEDDING",
                  x: "15%",
                  y: "23%",
                  width: "70%",
                  height: "4.5%",
                  fill_color: "#fde047",
                  font_family: "Laila",
                  font_weight: "600",
                },
                {
                  name: "Couple-Name",
                  type: "text",
                  dynamic: true,
                  text: "Rishi & Ishita",
                  x: "10%",
                  y: "30%",
                  width: "80%",
                  height: "7%",
                  fill_color: "#ffffff",
                  font_family: "Carattere",
                },
                {
                  name: "Traditional-Greetings-Line",
                  type: "text",
                  dynamic: true,
                  text: "Together with our families, we invite you to share in our joy and bless our new beginning.",
                  x: "14%",
                  y: "40%",
                  width: "72%",
                  height: "6%",
                  fill_color: "#ffffff",
                },
              ],
            },
            {
              id: "scene-2",
              name: "Composition-CD4",
              type: "composition",
              time: 12.0,
              duration: 8.5,
              elements: [
                {
                  name: "Event-Title",
                  type: "text",
                  dynamic: true,
                  text: "The Auspicious Moment",
                  x: "11%",
                  y: "16%",
                  width: "78%",
                  height: "4.5%",
                  fill_color: "#ffffff",
                },
                {
                  name: "Event-Month",
                  type: "text",
                  dynamic: true,
                  text: "JANUARY",
                  x: "24%",
                  y: "23%",
                  width: "52%",
                  height: "4.5%",
                  fill_color: "#fde047",
                },
                {
                  name: "Event-Day-(3-4-letters)",
                  type: "text",
                  dynamic: true,
                  text: "SAT",
                  x: "12%",
                  y: "29%",
                  width: "26%",
                  height: "4.5%",
                  fill_color: "#ffffff",
                },
                {
                  name: "Event-Day",
                  type: "text",
                  dynamic: true,
                  text: "12",
                  x: "44%",
                  y: "29%",
                  width: "12%",
                  height: "4.5%",
                  fill_color: "#fde047",
                },
                {
                  name: "Event-Time",
                  type: "text",
                  dynamic: true,
                  text: "7 PM",
                  x: "60%",
                  y: "29%",
                  width: "28%",
                  height: "4.5%",
                  fill_color: "#ffffff",
                },
                {
                  name: "Event-Year",
                  type: "text",
                  dynamic: true,
                  text: "2027",
                  x: "14%",
                  y: "35%",
                  width: "72%",
                  height: "4.5%",
                  fill_color: "#ffffff",
                },
                {
                  name: "Event-Venue",
                  type: "text",
                  dynamic: true,
                  text: "The Royal Heritage Palace,\nKrupanagar, Chandigarh",
                  x: "14%",
                  y: "43%",
                  width: "72%",
                  height: "7%",
                  fill_color: "#ffffff",
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
