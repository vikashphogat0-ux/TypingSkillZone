/**
 * Daily Passage Generation Configuration & Formatting Utilities
 * Shared across scheduled/admin daily generation flows.
 */

export const DAILY_GEN_SLOTS = {
  morning: {
    id: "morning",
    label: "Morning Set (07:00 AM IST · 5 Regular)",
    istTime: "07:00",
    count: 5,
    difficulty: "standard",
    titleTag: "Morning Set",
  },
  afternoon: {
    id: "afternoon",
    label: "Afternoon Set (01:00 PM IST · 5 Regular)",
    istTime: "13:00",
    count: 5,
    difficulty: "standard",
    titleTag: "Afternoon Set",
  },
  evening: {
    id: "evening",
    label: "Evening Special (07:00 PM IST · 2 Hard)",
    istTime: "19:00",
    count: 2,
    difficulty: "hard",
    titleTag: "Special Hard",
  },
};

export const AUTO_SCHEDULE_START_DATE_IST = "2027-01-02";

const HINDI_EXAM_PATTERN = /hindi|(?:^|[\s_\-/])hi(?:$|[\s_\-/])|devanagari|krutidev|mangal/i;

export function isHindiExam(exam = {}) {
  if (!exam || typeof exam !== "object") return false;
  const language = String(exam.language || "");
  const code = String(exam.code || "");
  const name = String(exam.name || "");
  return (
    HINDI_EXAM_PATTERN.test(language) ||
    HINDI_EXAM_PATTERN.test(code) ||
    HINDI_EXAM_PATTERN.test(name)
  );
}

const CONTINUOUS_PATTERNS = [
  /\b(bsf|crpf|itbp|cisf|ssb)\b/i,
  /\bcapf\b.*\bhcm\b|\bjoint\s*hcm\b/i,
  /\bassam\s*rifles\b|\bhavildar\s*\(?clerk\)?/i,
  /\bntpc\b.*\b(07\/2025|undergraduate|ug)\b|\b(cen\s*07\/2025)\b/i,
  /\b(allahabad\s*high\s*court|ahc)\b.*\b(ro\s*\/?\s*aro|review\s*officer|computer\s*assistant)\b/i,
];

const TABBED_PATTERNS = [
  /\bdelhi\s*police\b.*\b(head\s*constable|hcm|ministerial)\b/i,
  /\bdp\s*hcm\b/i,
];

const AHC_GROUP_C_PATTERN =
  /\b(allahabad\s*high\s*court|ahc)\b.*\b(group\s*c|junior\s*assistant|paid\s*apprentice)\b|\bjunior\s*assistant\s*\/?\s*paid\s*apprentice\b/i;

export function getDailyProfileFormatConfig(exam = {}) {
  const hindi = isHindiExam(exam);
  const language = exam.language || (hindi ? "Hindi" : "English");
  const identifier = [exam.family, exam.name, exam.code, exam.slug]
    .filter(Boolean)
    .join(" ");

  let format = "paragraph";
  let maxParagraphs = 4;

  if (TABBED_PATTERNS.some((re) => re.test(identifier))) {
    format = "tabbed";
    maxParagraphs = 4;
  } else if (CONTINUOUS_PATTERNS.some((re) => re.test(identifier))) {
    format = "continuous";
    maxParagraphs = 1;
  }

  const textAlign = AHC_GROUP_C_PATTERN.test(identifier) ? "left" : "justify";

  return {
    format,
    language,
    maxCharacters: 3500,
    maxParagraphs,
    paragraphSpacing: 16,
    paragraphSeparator: "double",
    lineSpacing: 1.5,
    tabWidth: 8,
    indentation: 0,
    fontSize: 16,
    containerWidth: 1180,
    fontFamily: hindi ? "mangal" : "Times New Roman",
    textAlign,
  };
}

function cleanRawPassageText(rawText) {
  return String(rawText || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\t+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trimToBoundary(text, maxChars) {
  const limit = Number.isFinite(maxChars) && maxChars > 0 ? Math.floor(maxChars) : 3500;
  if (text.length <= limit) return text;

  const sliced = text.slice(0, limit);
  const sentenceEnd = Math.max(
    sliced.lastIndexOf(". "),
    sliced.lastIndexOf("? "),
    sliced.lastIndexOf("! "),
    sliced.lastIndexOf("। ")
  );
  if (sentenceEnd >= Math.floor(limit * 0.6)) {
    return sliced.slice(0, sentenceEnd + 1).trim();
  }

  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > 0) {
    return sliced.slice(0, lastSpace).trim();
  }

  return sliced.trim();
}

function splitIntoBalancedParagraphs(text, maxParagraphs = 4) {
  const sentences = text
    .split(/(?<=[.?!।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1 || maxParagraphs <= 1) {
    return [text];
  }

  const targetCount = Math.min(maxParagraphs, Math.max(2, Math.min(sentences.length, 4)));
  const totalLen = text.length;
  const targetLen = totalLen / targetCount;
  const paragraphs = [];
  let current = [];
  let currentLen = 0;

  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i];
    const remainingSentences = sentences.length - i;
    const remainingSlots = targetCount - paragraphs.length;

    current.push(sentence);
    currentLen += sentence.length + 1;

    const shouldBreak =
      remainingSlots > 1 &&
      remainingSentences > remainingSlots - 1 &&
      currentLen >= targetLen;

    if (shouldBreak) {
      paragraphs.push(current.join(" "));
      current = [];
      currentLen = 0;
    }
  }

  if (current.length > 0) {
    paragraphs.push(current.join(" "));
  }

  return paragraphs.slice(0, maxParagraphs);
}

export function formatPassageForProfile(rawText, config = {}, targetMaxChars = 3500) {
  const format = config && config.format ? config.format : "paragraph";
  const maxParagraphs =
    format === "continuous"
      ? 1
      : Math.min(4, Math.max(1, Number(config && config.maxParagraphs) || 4));
  const maxChars = Math.min(
    3500,
    Number.isFinite(targetMaxChars) && targetMaxChars > 0 ? Math.floor(targetMaxChars) : 3500
  );

  const cleaned = cleanRawPassageText(rawText);
  if (!cleaned) return "";

  const trimmed = trimToBoundary(cleaned, maxChars);

  if (format === "continuous") {
    return trimmed.replace(/\s+/g, " ").replace(/\t+/g, "").trim();
  }

  const paragraphs = splitIntoBalancedParagraphs(trimmed, maxParagraphs);

  if (format === "tabbed") {
    return paragraphs.map((p) => `\t${p.replace(/^\t+/, "").trim()}`).join("\n\n");
  }

  return paragraphs.map((p) => p.replace(/\t+/g, "").trim()).join("\n\n");
}

export function pad2(n) {
  return String(Math.floor(Number(n) || 0)).padStart(2, "0");
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
}

export function istTomorrowDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const tomorrow = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  return istDateString(tomorrow);
}

export function istSlotToUtcSql(dateStr, istTime) {
  const [year, month, day] = String(dateStr || "").split("-").map(Number);
  const [hour, minute] = String(istTime || "00:00").split(":").map(Number);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    throw new Error(`Invalid IST date/time: ${dateStr} ${istTime}`);
  }
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0) - IST_OFFSET_MS;
  const u = new Date(utcMs);
  return `${u.getUTCFullYear()}-${pad2(u.getUTCMonth() + 1)}-${pad2(u.getUTCDate())} ${pad2(u.getUTCHours())}:${pad2(u.getUTCMinutes())}:${pad2(u.getUTCSeconds())}`;
}
