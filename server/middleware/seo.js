import { readFile } from "node:fs/promises";
import { escapeRegex, normalizeCourseCode } from "../utils/course.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import CourseModel from "../modules/course/course.model.js";
import config from "../config/default.js";
const courseCache = new Map();
const hits = 60 * 60 * 1000;
const misses = 30 * 1000;
const maxEntries = 1024;

async function courseForBot(code) {
  const cached = courseCache.get(code);
  if (cached) {
    courseCache.delete(code);
    if (cached.expiresAt > Date.now()) {
      courseCache.set(code, cached);
      return cached.course;
    }
  }
  const pattern = code.split("").map(escapeRegex).join("\\s*");
  const course = await CourseModel.findOne({
    code: new RegExp("^" + pattern + "$", "i"),
  })
    .select("code name -_id")
    .lean();
  if (courseCache.size >= maxEntries)
    courseCache.delete(courseCache.keys().next().value);
  courseCache.set(code, {
    course,
    expiresAt: Date.now() + (course ? hits : misses),
  });
  return course;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = config.clientURL || "https://coursehub.codingclub.in";

const INDEX_HTML_PATH =
  process.env.INDEX_HTML_PATH ||
  path.resolve(__dirname, "../static/index.html");

async function loadTemplate() {
  try {
    return await readFile(INDEX_HTML_PATH, "utf8");
  } catch {
    return null;
  }
}

// Read once at startup and refresh in the background. A missing template
// falls back to normal application routing.
let template = loadTemplate();
setInterval(
  () => {
    template = loadTemplate();
  },
  10 * 60 * 1000,
).unref();

const BOT_UA_REGEX =
  /googlebot|google-inspectiontool|chrome-lighthouse|storebot-google|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebot|facebookexternalhit|twitterbot|discordbot|whatsapp|telegrambot|linkedinbot|slackbot|applebot|ia_archiver|msnbot|ahrefsbot|semrushbot|dotbot|rogerbot|360spider|sogou|bytespider/i;

function isBot(userAgent) {
  if (!userAgent) return false;
  return BOT_UA_REGEX.test(userAgent);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeJsonLd(json) {
  return json.replace(/<\//g, "<\\/");
}

function injectCourseMetaTags(html, course) {
  const courseSlug = encodeURIComponent(course.code.replace(/\s+/g, ""));
  const courseUrl = `${BASE_URL}/browse/${courseSlug}`;

  const safeCode = escapeHtml(course.code);
  const safeName = escapeHtml(course.name);

  const title = `${safeCode} - ${safeName} Study Materials | CourseHub IIT Guwahati`;
  const description =
    `Find past papers, lecture slides, assignments, and notes for ` +
    `${safeCode} - ${safeName} at IIT Guwahati. ` +
    `Access all study materials on CourseHub.`;

  const ogImage = `${BASE_URL}/og-image.png`;

  const jsonLd = sanitizeJsonLd(
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Course",
      name: `${course.code} - ${course.name}`,
      description: `Find past papers, lecture slides, assignments, and notes for ${course.code} - ${course.name} at IIT Guwahati. Access all study materials on CourseHub.`,
      provider: {
        "@type": "Organization",
        name: "CourseHub IIT Guwahati",
        url: BASE_URL,
      },
      url: courseUrl,
    }),
  );

  const injectedBlock = `
    <meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CourseHub IIT Guwahati" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${courseUrl}" />
    <meta property="og:image" content="${ogImage}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${ogImage}" />
    <link rel="canonical" href="${courseUrl}" />
    <script type="application/ld+json">${jsonLd}</script>`;

  let modified = html.replace(
    /<title[^>]*>[\s\S]*?<\/title>/i,
    () => `<title>${title}</title>`,
  );

  modified = modified.replace(
    /<meta\s+name="description"[^>]*\/?>/i,
    () => injectedBlock,
  );

  return modified;
}

export default async function seoMiddleware(req, res, next) {
  const userAgent = req.headers["user-agent"] || "";

  if (!isBot(userAgent)) {
    return next();
  }

  const match = req.path.match(/^\/([^/]+)/);
  if (!match) {
    return next();
  }

  res.vary("User-Agent");
  if (match[1].length > 96) return res.sendStatus(404);
  let normalizedCode;
  try {
    normalizedCode = normalizeCourseCode(decodeURIComponent(match[1]));
  } catch {
    return res.sendStatus(404);
  }
  if (!/^[A-Z0-9][A-Z0-9._-]{0,23}$/.test(normalizedCode))
    return res.sendStatus(404);
  try {
    const course = await courseForBot(normalizedCode);
    if (!course) {
      const safeCode = escapeHtml(normalizedCode);
      res.set("Cache-Control", "public, max-age=30");
      return res.status(404).send(
        `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>404 - Course Not Found | CourseHub IIT Guwahati</title>
</head>
<body>
  <h1>404 - Course Not Found</h1>
  <p>The course <strong>${safeCode}</strong> does not exist on CourseHub.</p>
  <p><a href="${BASE_URL}/browse">Browse all courses</a></p>
</body>
</html>`,
      );
    }

    const html = await template;

    if (!html) {
      return next();
    }

    const modifiedHtml = injectCourseMetaTags(html, course);

    res.set("Cache-Control", "public, max-age=3600, s-maxage=3600");
    res.set("Content-Type", "text/html; charset=utf-8");
    return res.send(modifiedHtml);
  } catch (error) {
    return next(error);
  }
}
