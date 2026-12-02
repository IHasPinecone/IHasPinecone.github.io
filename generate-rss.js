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
  // Matches src="..." or src='...' or href="..." or href='...'
  return html.replace(/(src|href)=["']([^"']+)["']/gi, (match, attr, val) => {
    // Skip already absolute URLs, data URIs, anchors, mailto links, etc.
    if (
      val.startsWith("http://") ||
      val.startsWith("https://") ||
      val.startsWith("data:") ||
      val.startsWith("#") ||
      val.startsWith("mailto:") ||
      val.startsWith("javascript:")
    ) {
      return match;
    }
    try {
      // Normalize Windows-style backslashes to forward slashes just in case
      const normalizedVal = val.replace(/\\/g, "/");
      const absoluteUrl = new URL(normalizedVal, postUrl).href;
      return `${attr}="${absoluteUrl}"`;
    } catch (err) {
      return match;
    }
  });
}

function buildNormalItems(feedPosts) {
  return feedPosts.map(post => {
    if (!post || !post.link) {
      console.warn("Skipping a post due to missing link property.");
      return "";
    }

    const cleanLink = post.link.replace(/^\/+/, "");
    const postUrl = `${SITE_URL}/${cleanLink}`;

    let htmlContent = "";
    try {
      if (fs.existsSync(cleanLink)) {
        let fullHtml = fs.readFileSync(cleanLink, "utf8");
        // Hydrate any JSON-driven gallery containers before stripping scripts
        fullHtml = hydrateJsonGalleries(fullHtml, cleanLink);
        htmlContent = extractBodyContent(fullHtml);
        // Automatically parse and convert relative paths to absolute URLs
        htmlContent = makeUrlsAbsolute(htmlContent, postUrl);
      } else {
        console.warn(`File not found on disk: ${cleanLink}`);
      }
    } catch (err) {
      console.error(`Could not read ${cleanLink}: ${err.message}`);
    }

    const safeTitle = sanitize(post.title || "Untitled")
      .replace(/]]>/g, "]]]]><![CDATA[>");

    const safeSummary = sanitize(post.summary || "")
      .replace(/]]>/g, "]]]]><![CDATA[>");

    const postDate = parseDate(post.datetime);

    return `
    <item>
      <title><![CDATA[${safeTitle}]]></title>
      <link>${postUrl}</link>
      <guid>${postUrl}</guid>
      <pubDate>${postDate.toUTCString()}</pubDate>
      <description><![CDATA[${safeSummary}]]></description>
      <content:encoded><![CDATA[${htmlContent}]]></content:encoded>
    </item>`;
  }).filter(Boolean).join("\n");
}

const normalPosts = posts.filter(
  post => post && post.topic !== "Podcast"
);
const normalItems = buildNormalItems(normalPosts);

const rssFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
xmlns:content="http://purl.org/rss/1.0/modules/content/"
>
  <channel>
    <title>${SITE_TITLE}</title>
    <link>${SITE_URL}</link>
    <description>${SITE_DESCRIPTION}</description>
    <language>en-us</language>

    ${normalItems}

  </channel>
</rss>`;

fs.writeFileSync("rss.xml", rssFeed);
console.log("rss.xml generated successfully");
```[cite: 11]

### `2.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=VT323&display=swap"
      rel="stylesheet" />
    <link rel="stylesheet" href="1/artdump.css" />
    <title id="page-title">Art Dump 2</title>
    <meta id="og-title" content="Art Dump 2" property="og:title" />
    <meta id="og-description" content="" property="og:description" />
    <meta id="og-url" content="https://pinecone.rodeo/art-dump/2.html" property="og:url" />
    <meta id="og-image" content="" property="og:image" />
    <meta id="theme-color" content="15844367" data-react-helmet="true" name="theme-color" />
    <meta name="twitter:card" content="summary_large_image">
    <script src="/layout.js" defer></script>
    <script src="/scripts/artdump.js" defer></script>
</head>

<body>
  <h1 id="gallery-heading"></h1>
  <p class="gallery-description" id="gallery-description"></p>

  <div class="audio-note" id="audio-note" style="display: none;">
    <p id="audio-text"></p>
    <audio id="audio-player" controls preload="none">
        Your browser does not support audio.
    </audio>
  </div>

  <div class="gallery" id="gallery" data-src="2/gallery.json"></div>

  <div class="lightbox" id="lightbox">
      <img id="lightbox-img" src="" alt="">
  </div>

  <p>
      <a href="../index.html">
          <img class="centerimage" src="../bg/RWAssets/back.gif" alt="Back" />
      </a>
  </p>
</body>
</html>
```[cite: 9]

### `/scripts/artdump.js`

```javascript
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");

if (lightbox) {
  lightbox.addEventListener("click", () => {
    lightbox.classList.remove("active");
  });
}

function createArtPiece(piece) {
  const container = document.createElement("div");
  container.className = "art-piece";

  const img = document.createElement("img");
  img.src = piece.image;
  img.alt = piece.alt || "";
  img.addEventListener("click", () => {
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightbox.classList.add("active");
  });
  container.appendChild(img);

  if (piece.credit) {
    const credit = document.createElement("p");
    credit.className = "credit";
    credit.innerHTML = piece.credit;
    container.appendChild(credit);
  }

  if (piece.caption) {
    const caption = document.createElement("p");
    caption.className = "caption";
    caption.innerHTML = piece.caption;
    container.appendChild(caption);
  }

  return container;
}

async function loadGallery() {
  const galleryEl = document.getElementById("gallery");
  const jsonPath = (galleryEl && galleryEl.dataset.src) || "2/gallery.json";

  try {
    const response = await fetch(jsonPath);
    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}`);
    }
    const data = await response.json();

    // Title & Metadata
    if (data.title) {
      document.title = data.title;
      const heading = document.getElementById("gallery-heading");
      if (heading) heading.textContent = data.title;
    }
    if (data.og) {
      if (data.og.title) document.getElementById("og-title")?.setAttribute("content", data.og.title);
      if (data.og.description) document.getElementById("og-description")?.setAttribute("content", data.og.description);
      if (data.og.url) document.getElementById("og-url")?.setAttribute("content", data.og.url);
      if (data.og.image) document.getElementById("og-image")?.setAttribute("content", data.og.image);
      if (data.og.themeColor) document.getElementById("theme-color")?.setAttribute("content", data.og.themeColor);
    }

    // Gallery Description
    const descEl = document.getElementById("gallery-description");
    if (descEl) {
      if (data.description) {
        descEl.innerHTML = data.description;
      } else {
        descEl.style.display = "none";
      }
    }

    // Optional Audio Note
    if (data.audioNote && data.audioNote.enabled && data.audioNote.src) {
      const audioContainer = document.getElementById("audio-note");
      const audioText = document.getElementById("audio-text");
      const audioPlayer = document.getElementById("audio-player");

      if (audioText) audioText.innerHTML = data.audioNote.text || "";
      if (audioPlayer) {
        const source = document.createElement("source");
        source.src = data.audioNote.src;
        source.type = data.audioNote.type || "audio/mpeg";
        audioPlayer.appendChild(source);
      }
      if (audioContainer) audioContainer.style.display = "block";
    }

    // Render Sections & Art Pieces
    const sections = data.sections || (data.pieces ? [{ pieces: data.pieces }] : []);

    sections.forEach((section) => {
      if (!section.pieces || section.pieces.length === 0) return;

      section.pieces.forEach((piece) => {
        galleryEl.appendChild(createArtPiece(piece));
      });

      const hr = document.createElement("hr");
      galleryEl.appendChild(hr);
    });
  } catch (err) {
    console.error("Failed to load gallery data:", err);
    if (galleryEl) {
      galleryEl.innerHTML =
        `<p class='gallery-description'>Could not load gallery data from <code>${jsonPath}</code>.</p>`;
    }
  }
}

loadGallery();
```[cite: 7]

### `2/gallery.json`

```json
{
  "title": "Gallery Title",
  "og": {
    "title": "Gallery Title Art Dump",
    "description": "Description of the art dump for social embeds.",
    "url": "https://pinecone.rodeo/art-dump/2.html",
    "image": "https://pinecone.rodeo/art-dump/2/example-image-1.jpg",
    "themeColor": "15844367"
  },
  "description": "Introductory paragraph for the gallery. Supports <strong>HTML</strong> and <a href=\"../index.html\">links</a>.",
  "audioNote": {
    "enabled": false,
    "text": "Optional note about the audio clip.",
    "src": "2/pronunciation.wav",
    "type": "audio/wav"
  },
  "sections": [
    {
      "pieces": [
        {
          "image": "2/example-image-1.jpg",
          "alt": "Alt text for screen readers",
          "credit": "Title, Year, Medium, Dimensions, Saved Location / Collection",
          "caption": "Your personal notes or commentary on this piece. Leave empty or omit if none."
        },
        {
          "image": "2/example-image-2.png",
          "alt": "Second artwork alt text",
          "credit": "Second Title, Year, Artist / Collection",
          "caption": ""
        }
      ]
    },
    {
      "pieces": [
        {
          "image": "2/example-image-3.jpg",
          "alt": "Third artwork alt text",
          "credit": "Third Title, Year, Artist / Saved Location",
          "caption": "Putting items into a new section object automatically places an <hr> divider between groups."
        }
      ]
    }
  ]
}
```[cite: 8]
