/**
 * Daily Passage Generator & Multi-Profile Auto-Scheduler
 * Generates language-matched, profile-formatted daily typing passages up to 3,500 chars
 * using The Hindu RSS feeds (for English) with rich built-in English and Hindi fallback corpora.
 */

import {
  AUTO_SCHEDULE_START_DATE_IST,
  DAILY_GEN_SLOTS,
  formatPassageForProfile,
  getDailyProfileFormatConfig,
  isHindiExam,
  istSlotToUtcSql,
  istTomorrowDateString,
} from "./daily-passage-config.js";

const TARGET_MAX_CHARS = 3500;
const RSS_TIMEOUT_MS = 5000;
const MIN_CORPUS_CHARS = 400;

const THE_HINDU_RSS_FEEDS = [
  { url: "https://www.thehindu.com/opinion/editorial/feeder/default.rss", label: "The Hindu · Editorial" }, { url: "https://www.thehindu.com/opinion/lead/feeder/default.rss", label: "The Hindu · Lead Article" }, { url: "https://www.thehindu.com/opinion/op-ed/feeder/default.rss", label: "The Hindu · Op-Ed" },
  { url: "https://www.thehindu.com/news/national/feeder/default.rss", label: "The Hindu · Current Events" },
  { url: "https://www.thehindu.com/business/feeder/default.rss", label: "The Hindu · Business" },
  { url: "https://www.thehindu.com/sci-tech/feeder/default.rss", label: "The Hindu · Sci-Tech" },
];

export const HINDI_NEWS_RSS_FEEDS = [
{ url: "https://www.amarujala.com/rss/editors-pick.xml", label: "Amar Ujala · Editor's Pick" },
{ url: "https://www.amarujala.com/rss/business.xml", label: "Amar Ujala · Business" },
{ url: "https://www.amarujala.com/rss/education.xml", label: "Amar Ujala · Education" },
{ url: "https://www.amarujala.com/rss/breaking-news.xml", label: "Amar Ujala · Current Affairs" },
];


function stripCdata(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[/gi, "")
    .replace(/\]\]>/g, "");
}

function decodeXmlEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, "-")
    .replace(/&#8230;/g, "...")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 ? String.fromCharCode(n) : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 ? String.fromCharCode(n) : " ";
    });
}

function cleanXmlText(raw) {
  return decodeXmlEntities(stripCdata(raw))
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagText(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i");
  const match = block.match(re);
  return match ? cleanXmlText(match[1]) : "";
}

function parseRssItems(xmlText) {
  const items = [];
  const itemMatches = String(xmlText || "").match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  for (const itemXml of itemMatches) {
    const title = extractTagText(itemXml, "title");
    const contentEncoded = extractTagText(itemXml, "content:encoded");
    const description = extractTagText(itemXml, "description");
    const link = extractTagText(itemXml, "link"); const body = contentEncoded || description; if (!body || body.length < 80 || /\/sport\/|\/multimedia\/|\/crossword\/|podcast|watch\s*\|/i.test(`${link} ${title} ${body}`)) continue;
    const combined = [title, body]
      .filter(Boolean)
      .map((part) => (/[.?!।]$/.test(part) ? part : `${part}.`))
      .join(" ");
    if (combined.length >= 120) {
      items.push(combined);
    }
  }
  return items;
}

function assembleFromItems(items, seed = 0, maxChars = TARGET_MAX_CHARS) {
  if (!Array.isArray(items) || items.length === 0) return "";
  const total = items.length;
  const start = ((Math.floor(Number(seed) || 0) % total) + total) % total;
  const parts = [];
  let len = 0;
  for (let i = 0; i < total; i += 1) {
    const chunk = items[(start + i) % total];
    if (!chunk) continue;
    const nextLen = len + (parts.length > 0 ? 1 : 0) + chunk.length;
    parts.push(chunk);
    len = nextLen;
    if (len >= maxChars) break;
  }
  return parts.join(" ").trim();
}

/**
 * Fetches English news articles from The Hindu public RSS feeds.
 * Never throws; returns null when all attempts fail or produce insufficient text.
 */
export async function fetchTheHinduNewsCorpus(seed = 0, maxAttempts = 3) {
  const attempts = Math.max(1, Math.min(THE_HINDU_RSS_FEEDS.length, Number(maxAttempts) || 3));
  const startFeedIdx =
    ((Math.floor(Number(seed) || 0) % THE_HINDU_RSS_FEEDS.length) + THE_HINDU_RSS_FEEDS.length) %
    THE_HINDU_RSS_FEEDS.length;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const feed = THE_HINDU_RSS_FEEDS[(startFeedIdx + attempt) % THE_HINDU_RSS_FEEDS.length]; const feedUrl = feed.url;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RSS_TIMEOUT_MS);

    try {
      const response = await fetch(feedUrl, {
        method: "GET",
        signal: controller.signal,
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
          "User-Agent": "TypingSkillZone-DailyGenerator/1.0",
        },
      });
      if (!response || !response.ok) continue;
      const xml = await response.text();
      const items = parseRssItems(xml);
      const assembled = assembleFromItems(items, seed, TARGET_MAX_CHARS);
      if (assembled.length >= MIN_CORPUS_CHARS) {
        return {
          text: assembled,
          items,
          feedUrl,
          source: feed.label,
        };
      }
    } catch (_err) {
      // Try next alternate feed silently; never throw.
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
* Fetches Hindi news articles from Amar Ujala public RSS feeds.
* Never throws; returns null when all attempts fail or produce insufficient Devanagari text.
*/
export async function fetchHindiNewsCorpus(seed = 0, maxAttempts = 3) {
const attempts = Math.max(1, Math.min(HINDI_NEWS_RSS_FEEDS.length, Number(maxAttempts) || 3));
const startFeedIdx = ((Math.floor(Number(seed) || 0) % HINDI_NEWS_RSS_FEEDS.length) + HINDI_NEWS_RSS_FEEDS.length) % HINDI_NEWS_RSS_FEEDS.length;
for (let attempt = 0; attempt < attempts; attempt += 1) {
const feed = HINDI_NEWS_RSS_FEEDS[(startFeedIdx + attempt) % HINDI_NEWS_RSS_FEEDS.length];
const feedUrl = feed.url;
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), RSS_TIMEOUT_MS);
try {
const response = await fetch(feedUrl, {
method: "GET",
signal: controller.signal,
headers: { Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8", "User-Agent": "TypingSkillZone-DailyGenerator/1.0" },
});
if (!response || !response.ok) continue;
const xml = await response.text();
const items = parseRssItems(xml).filter((item) => /[\u0900-\u097F]/.test(item));
const assembled = assembleFromItems(items, seed, TARGET_MAX_CHARS);
if (assembled.length >= MIN_CORPUS_CHARS && /[\u0900-\u097F]/.test(assembled)) {
return { text: assembled, items, feedUrl, source: feed.label, label: feed.label };
}
} catch (_err) {
// Try next alternate feed silently; never throw.
} finally {
clearTimeout(timer);
}
}
return null;
}


export const ENGLISH_FALLBACK_BANK = [
  "Public institutions across India are steadily modernizing administrative workflows to improve transparency, accountability, and speed of citizen service delivery. Digital records, unified portals, and interoperable identity frameworks have reduced paperwork delays across municipal offices, district registries, and state departments. When routine approvals follow clear timelines and verifiable audit trails, households and small enterprises spend less time navigating bureaucratic procedures and more time focusing on productive economic activity.",
  "India's macroeconomic resilience over the past decade has been supported by sustained public capital expenditure alongside disciplined fiscal consolidation. Investments in freight corridors, port modernization, rural roads, and grid expansion lower logistics costs and integrate regional markets more tightly into national supply chains. Economists emphasize that pairing physical infrastructure with reliable local maintenance yields durable productivity gains and encourages private manufacturing investment.",
  "Renewable energy expansion has become central to India's long-term electricity planning and climate commitments. Rapid additions in solar parks, wind capacity, and battery storage systems are reshaping generation profiles across western and southern states. To absorb intermittent clean power effectively, grid operators are upgrading transmission lines, deploying automated forecasting tools, and promoting flexible demand-response programs for industrial consumers and urban utilities.",
  "Scientific research institutions and public universities play a vital role in translating laboratory innovation into practical solutions for agriculture, healthcare, and clean technology. Collaborative programs linking engineering campuses, testing facilities, and technology incubators have accelerated the development of affordable diagnostics, precision irrigation sensors, and resilient crop varieties. Consistent funding for open peer-reviewed science strengthens both technological self-reliance and skilled workforce formation.",
  "Urban local bodies face the complex challenge of accommodating rapid population growth while preserving livability, drainage capacity, and public green spaces. Modern city planning relies on integrated transit corridors, reliable water supply networks, and decentralized waste segregation systems to curb congestion and environmental stress. Transparent municipal budgeting and regular citizen feedback help ensure that civic upgrades reflect the real priorities of dense neighborhoods.",
  "Agricultural diversification and post-harvest infrastructure remain essential for stabilizing rural incomes across changing weather patterns. Expanding cold storage units, grain silos, assaying laboratories, and direct digital marketplaces enables cultivators to capture better value for perishable and staple produce alike. Alongside water-saving micro-irrigation techniques, timely agro-meteorological advisories empower farmers to plan sowing cycles with greater confidence and lower input risk.",
  "Financial inclusion initiatives built on low-cost bank accounts, mobile payments, and direct benefit transfers have transformed how welfare assistance reaches beneficiaries. Real-time settlement rails now allow street vendors, artisans, and rural households to transact securely without relying on costly informal credit. Strengthening consumer literacy, dispute-resolution mechanisms, and cybersecurity safeguards remains essential to sustain public trust in digital finance.",
  "Public healthcare systems continue to expand primary diagnostic capacity, preventive screening, and telemedicine linkages between rural sub-centres and district hospitals. Trained community health workers serve as the critical first point of contact for maternal care, immunization drives, and non-communicable disease management. Reliable supply chains for essential medicines and standardized electronic health records improve continuity of care across states.",
  "Skill development programs aligned with emerging industry requirements are helping young graduates transition smoothly into formal employment. Practical apprenticeships, modular certification courses, and hands-on training in automation, data literacy, and green trades narrow the gap between classroom instruction and workplace expectations. Periodic employer feedback ensures that vocational curricula remain responsive to shifting regional labor demand.",
  "Water conservation and watershed restoration have emerged as top policy priorities for sustaining ecosystems and long-term agricultural security. Reviving traditional tanks, recharging groundwater aquifers, and adopting efficient industrial recycling standards reduce seasonal scarcity during prolonged dry spells. Coordinated river-basin governance backed by satellite monitoring allows authorities to track storage levels accurately and distribute resources equitably.",
];

export const HINDI_FALLBACK_BANK = [
  "भारत में सार्वजनिक प्रशासन को अधिक पारदर्शी, उत्तरदायी और समयबद्ध बनाने के लिए निरंतर डिजिटल सुधार किए जा रहे हैं। ऑनलाइन पोर्टल, एकीकृत रिकॉर्ड प्रणाली और सत्यापित पहचान मंचों के कारण नागरिकों को प्रमाण पत्र, पंजीकरण और कल्याणकारी योजनाओं का लाभ प्राप्त करने में अब कम समय लगता है। जब सरकारी प्रक्रियाएं स्पष्ट समयसीमा के भीतर पूरी होती हैं, तो आम परिवारों और छोटे उद्यमियों का विश्वास व्यवस्था पर अधिक सुदृढ़ होता है।",
  "शिक्षा के क्षेत्र में गुणवत्तापूर्ण शिक्षण और व्यावहारिक कौशल विकास को बढ़ावा देना देश के दीर्घकालिक भविष्य के लिए अत्यंत आवश्यक है। प्राथमिक विद्यालयों से लेकर उच्च शिक्षा संस्थानों तक डिजिटल कक्षाओं, आधुनिक प्रयोगशालाओं और अद्यतन पाठ्यक्रमों के विस्तार से विद्यार्थियों को नई तकनीकी चुनौतियों के लिए तैयार किया जा रहा है। शिक्षकों के नियमित प्रशिक्षण और मूल्यांकन से सीखने के परिणामों में निरंतर सुधार देखने को मिलता है।",
  "डिजिटल इंडिया अभियान ने ग्रामीण और शहरी क्षेत्रों के बीच तकनीकी दूरी को कम करने में महत्वपूर्ण भूमिका निभाई है। ब्रॉडबैंड कनेक्टिविटी, मोबाइल बैंकिंग और त्वरित भुगतान सेवाओं के विस्तार से छोटे व्यापारियों, कारीगरों और किसानों के लिए सुरक्षित लेनदेन संभव हुआ है। इसके साथ ही साइबर सुरक्षा जागरूकता और सरल शिकायत निवारण व्यवस्था को मजबूत करना डिजिटल भरोसे को बनाए रखने के लिए अनिवार्य है।",
  "सार्वजनिक नीति निर्माण में आंकड़ों के सटीक विश्लेषण और स्थानीय आवश्यकताओं के समन्वय को अब प्राथमिकता दी जा रही है। स्वास्थ्य, पोषण, पेयजल और स्वच्छता से जुड़ी योजनाओं की नियमित निगरानी से यह सुनिश्चित किया जा सकता है कि संसाधन वास्तविक लाभार्थियों तक समय पर पहुंचें। पंचायतों और नगर निकायों की सक्रिय भागीदारी से विकास कार्यों की गुणवत्ता और टिकाऊपन दोनों में उल्लेखनीय वृद्धि होती है।",
  "नवीकरणीय ऊर्जा का विस्तार भारत की ऊर्जा सुरक्षा और पर्यावरण संरक्षण रणनीति का प्रमुख आधार बन गया है। सौर ऊर्जा संयंत्रों, पवन ऊर्जा परियोजनाओं और बैटरी भंडारण प्रणालियों में बढ़ते निवेश से स्वच्छ बिजली का उत्पादन लगातार बढ़ रहा है। विद्युत ग्रिड के आधुनिकीकरण और स्मार्ट वितरण नेटवर्क के माध्यम से औद्योगिक तथा घरेलू उपभोक्ताओं को अधिक स्थिर और भरोसेमंद आपूर्ति प्रदान की जा रही है।",
  "कृषि क्षेत्र में तकनीकी नवाचार और सिंचाई दक्षता को अपनाकर किसानों की आय में स्थिरता लाई जा सकती है। मिट्टी परीक्षण, मौसम आधारित सलाह, सूक्ष्म सिंचाई और आधुनिक भंडारण सुविधाओं के विस्तार से फसल की बर्बादी कम होती है और उपज का उचित मूल्य मिल पाता है। प्रत्यक्ष बाजार मंचों के जरिए ग्रामीण उत्पादक अब व्यापक उपभोक्ता वर्ग से सीधे जुड़ पा रहे हैं।",
  "सार्वजनिक स्वास्थ्य ढांचे को सुदृढ़ करने के लिए प्राथमिक स्वास्थ्य केंद्रों, जांच प्रयोगशालाओं और टेलीमेडिसिन सेवाओं का विस्तार किया जा रहा है। ग्रामीण क्षेत्रों के मरीज अब दूरस्थ विशेषज्ञ चिकित्सकों से समय पर परामर्श प्राप्त कर सकते हैं। आवश्यक दवाओं की निर्बाध उपलब्धता, टीकाकरण अभियानों और निवारक स्वास्थ्य जागरूकता से समाज के प्रत्येक वर्ग को बेहतर चिकित्सा सुरक्षा मिलती है।",
  "तेजी से बढ़ते शहरीकरण के बीच स्वच्छ, सुगम और सुरक्षित नगर नियोजन एक महत्वपूर्ण चुनौती है। सार्वजनिक परिवहन के आधुनिकीकरण, जल निकासी व्यवस्था के सुधार, हरित क्षेत्रों के संरक्षण और ठोस अपशिष्ट प्रबंधन से शहरों के जीवन स्तर को बेहतर बनाया जा सकता है। पारदर्शी स्थानीय बजट और नागरिक संवाद के माध्यम से शहरी बुनियादी ढांचे को दीर्घकालिक रूप से सक्षम बनाया जाता है।",
  "वैज्ञानिक अनुसंधान और तकनीकी आत्मनिर्भरता को प्रोत्साहित करने के लिए विश्वविद्यालयों और उद्योगों के बीच सहयोग बढ़ रहा है। कृषि उपकरणों, सस्ते चिकित्सा परीक्षणों, स्वच्छ सामग्री और डेटा विश्लेषण से जुड़े नवाचार देश की व्यावहारिक समस्याओं के समाधान में सहायक सिद्ध हो रहे हैं। युवा शोधकर्ताओं को प्रयोगशाला सुविधाओं और मार्गदर्शन का अवसर मिलने से देश की ज्ञान अर्थव्यवस्था को नई गति मिलती है।",
  "जल संरक्षण और पर्यावरण संतुलन आज की सबसे महत्वपूर्ण प्राथमिकताओं में शामिल हैं। पारंपरिक जल स्रोतों के पुनरुद्धार, वर्षा जल संचयन, भूजल पुनर्भरण और औद्योगिक जल के पुनः उपयोग से सूखे के प्रभाव को काफी हद तक कम किया जा सकता है। सामुदायिक सहभागिता और वैज्ञानिक निगरानी के सहयोग से आने वाली पीढ़ियों के लिए सुरक्षित और स्वच्छ प्राकृतिक संसाधन सुनिश्चित किए जा सकते हैं।",
];

function simpleHash(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

const SLOT_SEED_OFFSETS = {
  morning: 0,
  afternoon: 3,
  evening: 7,
};

const HARD_ENGLISH_CONNECTORS = [
  "Institutional coordination across federal agencies, regulatory commissions, and municipal departments remains indispensable for sustaining measurable reform momentum.",
  "Rigorous performance benchmarking, independent statutory audits, and transparent procurement standards minimize operational friction during multi-year infrastructure rollouts.",
  "Policymakers increasingly evaluate capital allocations through long-horizon resilience metrics, lifecycle maintenance obligations, and distributional equity outcomes.",
];

const HARD_HINDI_CONNECTORS = [
  "विभिन्न प्रशासनिक विभागों, नियामक संस्थाओं और स्थानीय निकायों के बीच प्रभावी समन्वय के बिना दीर्घकालिक सुधारों को अपेक्षित गति प्रदान करना कठिन होता है।",
  "स्वतंत्र मूल्यांकन, पारदर्शी खरीद प्रक्रिया और समयबद्ध जवाबदेही किसी भी व्यापक जनकल्याण योजना की सफलता के लिए निर्णायक मानक माने जाते हैं।",
  "दीर्घकालिक विकास योजनाओं का मूल्यांकन अब केवल प्रारंभिक व्यय के आधार पर नहीं, बल्कि उनके रखरखाव, पर्यावरणीय प्रभाव और सामाजिक समावेशन के आधार पर किया जाता है।",
];

function buildExpandedBankText(bank, seed, difficulty, isHindi, maxChars = TARGET_MAX_CHARS) {
  const total = bank.length;
  const start = ((seed % total) + total) % total;
  const connectors = isHindi ? HARD_HINDI_CONNECTORS : HARD_ENGLISH_CONNECTORS;
  const parts = [];
  let len = 0;
  let round = 0;

  while (len < maxChars && round < 3) {
    for (let i = 0; i < total; i += 1) {
      const idx = (start + i + round * 2) % total;
      const para = bank[idx];
      if (!para) continue;
      if (difficulty === "hard" && i % 2 === 1) {
        const extra = connectors[(seed + i + round) % connectors.length];
        parts.push(`${para} ${extra}`);
        len += para.length + extra.length + 2;
      } else {
        parts.push(para);
        len += para.length + 1;
      }
      if (len >= maxChars + 250) break;
    }
    round += 1;
  }

  return parts.join(" ").trim();
}

function countWords(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function countParagraphs(text, format) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return 0;
  if (format === "continuous") return 1;
  return cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean).length;
}

function extractCorpusItems(corpusOverride) {
  if (!corpusOverride) return null;
  if (Array.isArray(corpusOverride.items) && corpusOverride.items.length > 0) {
    return corpusOverride.items;
  }
  if (typeof corpusOverride === "string" && corpusOverride.trim().length >= MIN_CORPUS_CHARS) {
    return corpusOverride
      .split(/(?<=[.?!।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (
    typeof corpusOverride.text === "string" &&
    corpusOverride.text.trim().length >= MIN_CORPUS_CHARS
  ) {
    return corpusOverride.text
      .split(/(?<=[.?!।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return null;
}

/**
 * Generates a single formatted passage tailored to the exam profile's language and format rules.
 */
export function generateDailyPassageContent(
  exam = {},
  dateStr = "",
  slotId = "morning",
  variantOffset = 0,
  difficulty = "standard",
  corpusOverride = null
) {
  const formatterConfig = getDailyProfileFormatConfig(exam);
  const hindi = isHindiExam(exam);
  const slotOffset = Object.prototype.hasOwnProperty.call(SLOT_SEED_OFFSETS, slotId)
    ? SLOT_SEED_OFFSETS[slotId]
    : simpleHash(slotId) % 7;
  const dateHash = simpleHash(`${dateStr}:${exam.id || exam.code || ""}`);
  const seed = dateHash + slotOffset + Math.floor(Number(variantOffset) || 0);

  let rawText = "";
  let source = hindi ? "Hindi Editorial Archive (Fallback)" : "Editorial Archive (Fallback)";

  if (hindi) {
    const hindiCorpusItems = typeof corpusOverride?.text === "string" && /[\u0900-\u097F]/.test(corpusOverride.text) ? extractCorpusItems(corpusOverride) : null; if (hindiCorpusItems && hindiCorpusItems.length > 0) { rawText = assembleFromItems(hindiCorpusItems, seed, TARGET_MAX_CHARS); if (rawText.length < TARGET_MAX_CHARS * 0.75) { const supplement = buildExpandedBankText(HINDI_FALLBACK_BANK, seed, difficulty, true, TARGET_MAX_CHARS); rawText = `${rawText} ${supplement}`.trim(); } source = corpusOverride.label || corpusOverride.source || "Hindi Editorial Archive (Fallback)"; } else { rawText = buildExpandedBankText(HINDI_FALLBACK_BANK, seed, difficulty, true, TARGET_MAX_CHARS); }
  } else {
    const corpusItems = extractCorpusItems(corpusOverride);
    if (corpusItems && corpusItems.length > 0) {
      rawText = assembleFromItems(corpusItems, seed, TARGET_MAX_CHARS);
      if (rawText.length < TARGET_MAX_CHARS * 0.75) {
        const supplement = buildExpandedBankText(
          ENGLISH_FALLBACK_BANK,
          seed,
          difficulty,
          false,
          TARGET_MAX_CHARS
        );
        rawText = `${rawText} ${supplement}`.trim();
      }
      source = (corpusOverride && corpusOverride.source) || "The Hindu · Editorial";
    } else {
      rawText = buildExpandedBankText(
        ENGLISH_FALLBACK_BANK,
        seed,
        difficulty,
        false,
        TARGET_MAX_CHARS
      );
    }
  }

  const content = formatPassageForProfile(rawText, formatterConfig, TARGET_MAX_CHARS);
  const characterCount = content.length;
  const wordCount = countWords(content);
  const paragraphCount = countParagraphs(content, formatterConfig.format);

  return {
    content,
    formatterConfig,
    format: formatterConfig.format,
    language: formatterConfig.language,
    wordCount,
    characterCount,
    paragraphCount,
    source,
  };
}

function isFutureUtcSql(utcSqlStr, nowMs = Date.now()) {
  const normalized = `${String(utcSqlStr || "").replace(" ", "T")}Z`;
  const targetMs = Date.parse(normalized);
  if (!Number.isFinite(targetMs)) return false;
  return targetMs > nowMs;
}

function isRetryableD1Error(err) {
  const msg = String((err && err.message) || err || "");
  return /UNIQUE constraint failed|SQLITE_BUSY|SQLITE_LOCKED|D1_ERROR|network|timeout|temporar/i.test(
    msg
  );
}

/**
 * Ensures all requested daily slots exist for one exam profile on dateStr.
 * Idempotent, continuously numbered per exam_id, and retries transient D1/unique errors.
 */
export async function ensureDailyBatchForProfile(db, exam, dateStr, options = {}) {
  const slotIds =
    Array.isArray(options.slotIds) && options.slotIds.length > 0
      ? options.slotIds
      : ["morning", "afternoon", "evening"];
  const corpusOverride = options.corpusOverride || null;
  const examId = Number(exam && exam.id);
  const [yearNum, monthNum] = String(dateStr || "").split("-").map(Number);

  const summary = {
    examId,
    examCode: exam && exam.code ? exam.code : null,
    examName: exam && exam.name ? exam.name : null,
    dateIst: dateStr,
    created: 0,
    skipped: 0,
    errors: [],
    slots: [],
  };

  if (!db || !Number.isFinite(examId) || !dateStr) {
    summary.errors.push("Invalid db, exam, or dateStr.");
    return summary;
  }

  for (let slotIndex = 0; slotIndex < slotIds.length; slotIndex += 1) {
    const slotId = slotIds[slotIndex];
    const slot = DAILY_GEN_SLOTS[slotId];
    if (!slot) {
      summary.errors.push(`Unknown slotId: ${slotId}`);
      continue;
    }

    const titlePrefix = `${dateStr} - ${slot.titleTag}`;
    const existingIndexes = new Set();
    try {
      const existingRes = await db
        .prepare("SELECT title FROM passages WHERE exam_id = ? AND title LIKE ?")
        .bind(examId, `${titlePrefix}%`)
        .all();
      const rows = (existingRes && Array.isArray(existingRes.results)) ? existingRes.results : []; for (const row of rows) { const m = String((row && row.title) || "").match(/#(\d+)\s*$/); if (m) { const idx = Number(m[1]); if (Number.isInteger(idx) && idx >= 1 && idx <= slot.count) existingIndexes.add(idx); } }
    } catch (err) {
      summary.errors.push(`Failed checking existing rows for ${titlePrefix}: ${err.message || err}`);
      continue;
    }

    const missingIndexes = []; for (let idx = 1; idx <= slot.count; idx += 1) { if (!existingIndexes.has(idx)) missingIndexes.push(idx); }
    const skippedCount = existingIndexes.size;
    summary.skipped += skippedCount;

    if (missingIndexes.length === 0) {
      summary.slots.push({
        slotId,
        created: 0,
        skipped: skippedCount,
      });
      continue;
    }

    const scheduledUtcSql = istSlotToUtcSql(dateStr, slot.istTime);
    const isScheduled = isFutureUtcSql(scheduledUtcSql);
    let slotCreated = 0;

    for (let i = 0; i < missingIndexes.length; i += 1) {
      const variantIndex = missingIndexes[i] - 1;
      const generated = generateDailyPassageContent(
        exam,
        dateStr,
        slotId,
        variantIndex,
        slot.difficulty,
        corpusOverride
      );

      const title = `${titlePrefix} #${variantIndex + 1}`;
      const formatterConfigJson = JSON.stringify({
        format: generated.formatterConfig.format,
        language: generated.formatterConfig.language,
        maxCharacters: generated.formatterConfig.maxCharacters,
        maxParagraphs: generated.formatterConfig.maxParagraphs,
        paragraphSpacing: generated.formatterConfig.paragraphSpacing,
        paragraphSeparator: generated.formatterConfig.paragraphSeparator,
        lineSpacing: generated.formatterConfig.lineSpacing,
        tabWidth: generated.formatterConfig.tabWidth,
        indentation: generated.formatterConfig.indentation,
        fontSize: generated.formatterConfig.fontSize,
        containerWidth: generated.formatterConfig.containerWidth,
        fontFamily: generated.formatterConfig.fontFamily,
        textAlign: generated.formatterConfig.textAlign,
      });

      let inserted = false;
      let lastErr = null;

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          const maxRow = await db
            .prepare("SELECT COALESCE(MAX(passage_number), 0) AS maxNum FROM passages WHERE exam_id = ?")
            .bind(examId)
            .first();
          const nextPassageNumber = (Number(maxRow && maxRow.maxNum) || 0) + 1;

          if (isScheduled) {
            await db
              .prepare(
                `INSERT INTO passages (
                  exam_id, passage_number, title, content, difficulty, format, language,
                  word_count, character_count, paragraph_count, formatter_config,
                  month, year, source_format, status, scheduled_at, published_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'daily_auto', 'scheduled', ?, NULL)`
              )
              .bind(
                examId,
                nextPassageNumber,
                title,
                generated.content,
                slot.difficulty,
                generated.format,
                generated.language,
                generated.wordCount,
                generated.characterCount,
                generated.paragraphCount,
                formatterConfigJson,
                Number.isFinite(monthNum) ? monthNum : null,
                Number.isFinite(yearNum) ? yearNum : null,
                scheduledUtcSql
              )
              .run();
          } else {
            await db
              .prepare(
                `INSERT INTO passages (
                  exam_id, passage_number, title, content, difficulty, format, language,
                  word_count, character_count, paragraph_count, formatter_config,
                  month, year, source_format, status, published_at, scheduled_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'daily_auto', 'published', datetime('now'), NULL)`
              )
              .bind(
                examId,
                nextPassageNumber,
                title,
                generated.content,
                slot.difficulty,
                generated.format,
                generated.language,
                generated.wordCount,
                generated.characterCount,
                generated.paragraphCount,
                formatterConfigJson,
                Number.isFinite(monthNum) ? monthNum : null,
                Number.isFinite(yearNum) ? yearNum : null
              )
              .run();
          }

          inserted = true;
          slotCreated += 1;
          summary.created += 1;
          break;
        } catch (err) {
          lastErr = err;
          if (!isRetryableD1Error(err) || attempt === 3) break;
        }
      }

      if (!inserted && lastErr) {
        summary.errors.push(`Failed inserting "${title}" for exam ${examId}: ${lastErr.message || lastErr}`);
      }
    }

    summary.slots.push({
      slotId,
      created: slotCreated,
      skipped: skippedCount,
    });
  }

  return summary;
}

/**
 * Runs the daily auto-scheduler across active exams (or a specified subset of examIds).
 * Fetches The Hindu RSS corpus once per run when any English exam is in scope.
 */
export async function runDailyAutoScheduler(db, options = {}) {
  const dateIst = options.targetDateIst || istTomorrowDateString();

  if (options.autoCron === true && dateIst < AUTO_SCHEDULE_START_DATE_IST) {
    return {
      dateIst,
      totalCreated: 0,
      totalSkipped: 0,
      errors: [],
      results: [],
      skippedBeforeStartDate: true,
    };
  }

  const errors = [];
  const results = [];
  let exams = [];

  try {
    if (Array.isArray(options.examIds) && options.examIds.length > 0) {
      const cleanIds = options.examIds.map(Number).filter((id) => Number.isFinite(id) && id > 0);
      if (cleanIds.length > 0) {
        const placeholders = cleanIds.map(() => "?").join(", ");
        const res = await db
          .prepare(`SELECT * FROM examinations WHERE id IN (${placeholders}) ORDER BY id`)
          .bind(...cleanIds)
          .all();
        exams = (res && res.results) || [];
      }
    } else {
      const res = await db
        .prepare("SELECT * FROM examinations WHERE status = 'active' ORDER BY id")
        .all();
      exams = (res && res.results) || [];
    }
  } catch (err) {
    return {
      dateIst,
      totalCreated: 0,
      totalSkipped: 0,
      errors: [`Failed querying examinations: ${err.message || err}`],
      results: [],
    };
  }

  const hasEnglishExam = exams.some((exam) => !isHindiExam(exam)); const hasHindiExam = exams.some((exam) => isHindiExam(exam)); let sharedHindiCorpus = null; if (hasHindiExam) { sharedHindiCorpus = options.hindiCorpusOverride || (await fetchHindiNewsCorpus(simpleHash(dateIst), 3)); }
  let sharedCorpus = null;
  if (hasEnglishExam) {
    sharedCorpus = options.corpusOverride || (await fetchTheHinduNewsCorpus(simpleHash(dateIst), 3));
  }

  let totalCreated = 0;
  let totalSkipped = 0;

  for (const exam of exams) {
    try {
      const profileResult = await ensureDailyBatchForProfile(db, exam, dateIst, {
        slotIds: options.slotIds,
        corpusOverride: isHindiExam(exam) ? sharedHindiCorpus : sharedCorpus,
      });
      totalCreated += profileResult.created;
      totalSkipped += profileResult.skipped;
      if (profileResult.errors.length > 0) {
        errors.push(...profileResult.errors);
      }
      results.push(profileResult);
    } catch (err) {
      errors.push(`Scheduler failed for exam ${exam && exam.id}: ${err.message || err}`);
    }
  }

  return {
    dateIst,
    totalCreated,
    totalSkipped,
    errors,
    results,
  };
}
function toIstDateString(date) {
const d = date instanceof Date ? date : new Date(date);
const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
return new Date(istMs).toISOString().slice(0, 10);
}

/**
* Computes daily scheduler health metrics for today and tomorrow (IST).
*/
export async function getDailySchedulerHealth(db, referenceDate = new Date()) {
const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
const todayIst = toIstDateString(ref);
const tomorrowIst = toIstDateString(new Date(ref.getTime() + 24 * 60 * 60 * 1000));
const emptyBucket = (expected) => ({ total: 0, scheduled: 0, published: 0, draft: 0, hard: 0, missing: expected });
if (!db) {
return { todayIst, tomorrowIst, activeExams: { total: 0, english: 0, hindi: 0 }, expectedPerDay: 0, today: emptyBucket(0), tomorrow: emptyBucket(0) };
}
const examsRes = await db.prepare("SELECT * FROM examinations WHERE status = 'active' ORDER BY id").all();
const exams = (examsRes && examsRes.results) || [];
const hindiCount = exams.filter((exam) => isHindiExam(exam)).length;
const englishCount = exams.length - hindiCount;
const expectedPerDay = exams.length * 12;
const queryDay = async (dateStr) => {
const res = await db
.prepare(
`SELECT status, difficulty, COUNT(*) AS cnt FROM passages WHERE title LIKE ? OR date(scheduled_at, '+5 hours', '+30 minutes') = ? GROUP BY status, difficulty`
)
.bind(`${dateStr}%`, dateStr)
.all();
const rows = (res && res.results) || [];
const stats = { total: 0, scheduled: 0, published: 0, draft: 0, hard: 0, missing: 0 };
for (const row of rows) {
const count = Number(row && row.cnt) || 0;
stats.total += count;
const status = String((row && row.status) || "").toLowerCase();
if (status === "scheduled") stats.scheduled += count;
else if (status === "published") stats.published += count;
else if (status === "draft") stats.draft += count;
if (String((row && row.difficulty) || "").toLowerCase() === "hard") stats.hard += count;
}
stats.missing = Math.max(0, expectedPerDay - stats.total);
return stats;
};
const [today, tomorrow] = await Promise.all([queryDay(todayIst), queryDay(tomorrowIst)]);
return {
todayIst,
tomorrowIst,
activeExams: { total: exams.length, english: englishCount, hindi: hindiCount },
expectedPerDay,
today,
tomorrow,
};
}


