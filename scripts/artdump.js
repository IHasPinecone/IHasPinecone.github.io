const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");

if (lightbox) {
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox || event.target === lightboxImg) {
      lightbox.classList.remove("active");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && lightbox.classList.contains("active")) {
      lightbox.classList.remove("active");
    }
  });
}

function createArtPiece(piece) {
  const container = document.createElement("div");
  container.className = "art-piece";

  const img = document.createElement("img");
  img.src = piece.image;
  img.alt = piece.alt || "";
  img.loading = "lazy";
  img.addEventListener("click", () => {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = img.currentSrc || img.src;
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

function applyMetadata(data) {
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

  const descEl = document.getElementById("gallery-description");
  if (descEl) {
    if (data.description) {
      descEl.innerHTML = data.description;
      descEl.style.display = "";
    } else {
      descEl.style.display = "none";
    }
  }
}

function setupAudioNote(audioNote) {
  if (!audioNote || !audioNote.enabled || !audioNote.src) return;

  const audioContainer = document.getElementById("audio-note");
  const audioText = document.getElementById("audio-text");
  const audioPlayer = document.getElementById("audio-player");

  if (audioText) audioText.innerHTML = audioNote.text || "";

  if (audioPlayer) {
    audioPlayer.innerHTML = "";
    const source = document.createElement("source");
    source.src = audioNote.src;
    source.type = audioNote.type || "audio/mpeg";
    audioPlayer.appendChild(source);
    audioPlayer.load();
  }

  if (audioContainer) audioContainer.style.display = "block";
}

function renderSections(galleryEl, data) {
  const sections = Array.isArray(data.sections)
    ? data.sections
    : Array.isArray(data.pieces)
      ? [{ pieces: data.pieces }]
      : [];

  galleryEl.innerHTML = "";

  sections.forEach((section) => {
    if (!section || !Array.isArray(section.pieces) || section.pieces.length === 0) return;

    section.pieces.forEach((piece) => {
      if (!piece || !piece.image) return;
      galleryEl.appendChild(createArtPiece(piece));
    });

    galleryEl.appendChild(document.createElement("hr"));
  });
}

async function loadGallery() {
  const galleryEl = document.getElementById("gallery");
  if (!galleryEl) return;

  const jsonPath = galleryEl.dataset.src || "2/gallery.json";

  try {
    const response = await fetch(jsonPath);
    if (!response.ok) {
      throw new Error(`HTTP error ${response.status}`);
    }

    const rawData = await response.json();
    const data = Array.isArray(rawData) ? rawData[0] : rawData;

    if (!data || typeof data !== "object") {
      throw new Error("Invalid gallery data format");
    }

    applyMetadata(data);
    setupAudioNote(data.audioNote);
    renderSections(galleryEl, data);
  } catch (err) {
    console.error("Failed to load gallery data:", err);
    galleryEl.innerHTML =
      `<p class="gallery-description">Could not load gallery data from <code>${jsonPath}</code>.</p>`;
  }
}

loadGallery();
