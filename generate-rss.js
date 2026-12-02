const fs = require("fs");
const path = require("path");

const SITE_URL = "https://ihaspinecone.github.io";
const SITE_TITLE = "Pinecone Rodeo";
const SITE_DESCRIPTION = "Is It Possible For a Man to Love Board Games and Jesus Christ?";

// Safely read and parse posts.json
let posts = [];
try {
  const rawData = fs.readFileSync("posts.json", "utf8");
  posts = JSON.parse(rawData);
} catch (err) {
  console.error("Error reading or parsing posts.json:", err.message);
  process.exit(1);
}

function sanitize(text = "") {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .trim();
}

function parseDate(dateStr) {
  if (!dateStr) return new Date(0);

  // Handle "MM/DD/YYYY" format
  if (dateStr.includes("/")) {
    const [month, day, year] = dateStr.split("/");
    const parsed = new Date(year, month - 1, day);
    return isNaN(parsed) ? new Date(0) : parsed;
  }

  // Fallback for ISO strings or other formats
  const parsed = new Date(dateStr);
  return isNaN(parsed) ? new Date(0) : parsed;
}

// Safely sort posts
posts.sort(
  (a, b) => parseDate(b.datetime) - parseDate(a.datetime)
);

function renderGalleryFromJson(jsonFilePath) {
  const rawJson = fs.readFileSync(jsonFilePath, "utf8");
  const data = JSON.parse(rawJson);

  let html = "";

  if (data.title) {
    html += `<h1>${sanitize(data.title)}</h1>\n`;
  }

  if (data.description) {
    html += `<p class="gallery-description">${data.description}</p>\n`;
  }

  if (data.audioNote && data.audioNote.enabled && data.audioNote.src) {
    html += `<div class="audio-note">\n`;
    if (data.audioNote.text) {
      html += `  <p>${data.audioNote.text}</p>\n`;
    }
    html += `  <audio controls preload="none">\n`;
    html += `    <source src="${data.audioNote.src}" type="${data.audioNote.type || "audio/mpeg"}">\n`;
    html += `  </audio>\n`;
    html += `</div>\n`;
  }

  html += `<div class="gallery">\n`;

  const sections = data.sections || (data.pieces ? [{ pieces: data.pieces }] : []);

  sections.forEach((section) => {
    if (!section.pieces || section.pieces.length === 0) return;

    section.pieces.forEach((piece) => {
      html += `  <div class="art-piece">\n`;
      if (piece.image) {
        html += `    <img src="${piece.image}" alt="${sanitize(piece.alt || "")}">\n`;
      }
      if (piece.credit) {
        html += `    <p class="credit">${piece.credit}</p>\n`;
      }
      if (piece.caption) {
        html += `    <p class="caption">${piece.caption}</p>\n`;
      }
      html += `  </div>\n`;
    });

    html += `  <hr>\n`;
  });

  html += `</div>\n`;
  return html;
}

function hydrateJsonGalleries(html, htmlFilePath) {
  // Finds <div ... id="gallery" ... data-src="2/gallery.json"></div> (or similar)
  return html.replace(
    /<div\b([^>]*\bdata-src=["']([^"']+\.json)["'][^>]*)>\s*<\/div>/gi,
    (match, attrs, jsonRelPath) => {
      const htmlDir = path.dirname(htmlFilePath);
      const resolvedJsonPath = path.join(htmlDir, jsonRelPath);

      try {
        if (fs.existsSync(resolvedJsonPath)) {
          return renderGalleryFromJson(resolvedJsonPath);
        } else {
          console.warn(`Gallery JSON not found on disk: ${resolvedJsonPath}`);
          return match;
        }
      } catch (err) {
        console.error(`Error rendering gallery JSON ${resolvedJsonPath}: ${err.message}`);
        return match;
      }
    }
  );
}

function extractBodyContent(html = "") {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let content = bodyMatch ? bodyMatch[1] : html;

  content = content
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, "")
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, "")
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, "");

  return content.replace(/]]>/g, "]]]]><![CDATA[>");
}

function makeUrlsAbsolute(html, postUrl) {
