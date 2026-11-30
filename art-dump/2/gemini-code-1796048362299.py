import json

# Create the JSON template for folder 2/
gallery_data = {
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
        "enabled": False,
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
                    "caption": "Notice how putting items in a new section object automatically places an <hr> divider between groups."
                }
            ]
        }
    ]
}

with open("gallery.json", "w", encoding="utf-8") as f:
    json.dump(gallery_data, f, indent=2, ensure_ascii=False)

# Create 2.html copying the formatting of 1.html and loading 2/gallery.json
html_content = """<!DOCTYPE html>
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

  <div class="gallery" id="gallery"></div>

  <div class="lightbox" id="lightbox">
      <img id="lightbox-img" src="" alt="">
  </div>

  <p>
      <a href="../index.html">
          <img class="centerimage" src="../bg/RWAssets/back.gif" alt="Back" />
      </a>
  </p>

  <script>
    const lightbox = document.getElementById("lightbox");
    const lightboxImg = document.getElementById("lightbox-img");

    lightbox.addEventListener("click", () => {
      lightbox.classList.remove("active");
    });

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
      try {
        const response = await fetch("2/gallery.json");
        if (!response.ok) {
          throw new Error(`HTTP error ${response.status}`);
        }
        const data = await response.json();

        // Title & Metadata
        if (data.title) {
          document.title = data.title;
          document.getElementById("gallery-heading").textContent = data.title;
        }
        if (data.og) {
          if (data.og.title) document.getElementById("og-title").setAttribute("content", data.og.title);
          if (data.og.description) document.getElementById("og-description").setAttribute("content", data.og.description);
          if (data.og.url) document.getElementById("og-url").setAttribute("content", data.og.url);
          if (data.og.image) document.getElementById("og-image").setAttribute("content", data.og.image);
          if (data.og.themeColor) document.getElementById("theme-color").setAttribute("content", data.og.themeColor);
        }

        // Gallery Description
        const descEl = document.getElementById("gallery-description");
        if (data.description) {
          descEl.innerHTML = data.description;
        } else {
          descEl.style.display = "none";
        }

        // Optional Audio Note
        if (data.audioNote && data.audioNote.enabled && data.audioNote.src) {
          const audioContainer = document.getElementById("audio-note");
          const audioText = document.getElementById("audio-text");
          const audioPlayer = document.getElementById("audio-player");

          audioText.innerHTML = data.audioNote.text || "";
          const source = document.createElement("source");
          source.src = data.audioNote.src;
          source.type = data.audioNote.type || "audio/mpeg";
          audioPlayer.appendChild(source);

          audioContainer.style.display = "block";
        }

        // Render Sections & Art Pieces
        const galleryEl = document.getElementById("gallery");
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
        document.getElementById("gallery").innerHTML =
          "<p class='gallery-description'>Could not load gallery data from <code>2/gallery.json</code>.</p>";
      }
    }

    loadGallery();
  </script>
</body>
</html>
"""

with open("2.html", "w", encoding="utf-8") as f:
    f.write(html_content)

print("Generated gallery.json and 2.html successfully.")