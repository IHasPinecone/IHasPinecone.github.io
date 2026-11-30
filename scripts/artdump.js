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
