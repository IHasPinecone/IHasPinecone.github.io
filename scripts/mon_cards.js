/**
 * scripts/generate_cards.js
 *
 * Client-side generator for Gen 1 Pokémon Game Boy-style cards.
 * - Reads bg/pokemon/pokemon.xlsx (or an uploaded .xlsx file) using SheetJS.
 * - Renders each card in a mustard-yellow GBA palette with all-caps pixel font.
 * - Greys out HMs that are only learned upon evolution.
 * - Auto-populates the evolution track at the bottom using chain strengths & requirements.
 * - Arranges cards into grids at most 10 wide x 7 tall (70 cards/sheet).
 * - Exports JPG sheets for every Location plus a Non-Wild sheet.
 */
(function () {
  "use strict";

  const EXCEL_URL = "bg/pokemon/pokemon.xlsx";
  const MAX_COLS = 10;
  const MAX_ROWS = 7;
  const CARDS_PER_SHEET = MAX_COLS * MAX_ROWS;

  // Card dimensions (px) — 10x7 grid = 3600 x 3500 px (high-res printable JPG)
  const CARD_W = 360;
  const CARD_H = 500;
  const GRID_PAD = 12;

  // GBA Mustard Yellow Palette
  const BG_COLOR = "#E0B038";
  const ART_BG = "#D09E28";
  const BORDER_COLOR = "#111111";
  const TEXT_COLOR = "#111111";
  const GREYED_HM_COLOR = "#7A6530";

  const BALL_COLORS = {
    BASIC: "#E3350D",
    GREAT: "#2A75BB",
    ULTRA: "#F2C94C",
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  function loadPixelFont() {
    if (!document.querySelector('link[href*="Press+Start+2P"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap";
      document.head.appendChild(link);
    }
    return document.fonts ? document.fonts.ready : Promise.resolve();
  }

  async function ensureDependencies() {
    await loadPixelFont();
    if (typeof window.XLSX === "undefined") {
      await loadScript("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js");
    }
  }

  function cleanStr(val) {
    return (val === undefined || val === null ? "" : String(val)).trim().toUpperCase();
  }

  function splitList(str) {
    if (!str) return [];
    return str
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }

  function formatStrength(val) {
    const s = cleanStr(val);
    if (!s) return "--";
    const num = parseInt(s, 10);
    if (Number.isNaN(num)) return s.slice(0, 2);
    return String(Math.min(Math.max(num, 0), 99));
  }

  function buildPokemonIndex(rows) {
    const byName = new Map();
    const preEvoOf = new Map();

    const list = rows.map((r) => {
      const name = cleanStr(r["Name"]);
      const evolvesIntoRaw = cleanStr(r["Evolves Into"]);
      const evolvesIntoList = evolvesIntoRaw
        ? evolvesIntoRaw.split("/").map((s) => s.trim()).filter(Boolean)
        : [];

      const entry = {
        dex: r["Dex #"] ?? "",
        name,
        type: cleanStr(r["Type"]),
        strength: formatStrength(r["Strength"]),
        ball: cleanStr(r["Ball"]),
        hms: splitList(cleanStr(r["HMs"])),
        action: cleanStr(r["Action"]) || "--",
        bonds: [cleanStr(r["Bond 1"]), cleanStr(r["Bond 2"]), cleanStr(r["Bond 3"])].filter(Boolean),
        weaknesses: cleanStr(r["Weaknesses"]) || "NONE",
        evolvesIntoRaw,
        evolvesIntoList,
        howItEvolves: cleanStr(r["How It Evolves"]),
        locations: (r["Location"] ? String(r["Location"]) : "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (name) {
        byName.set(name, entry);
      }
      return entry;
    });

    for (const p of list) {
      for (const nextName of p.evolvesIntoList) {
        if (!preEvoOf.has(nextName)) {
          preEvoOf.set(nextName, p.name);
        }
      }
    }

    return { list, byName, preEvoOf };
  }

  function getFutureDescendants(pokemon, byName) {
    const descendants = [];
    const visited = new Set([pokemon.name]);
    const queue = [...pokemon.evolvesIntoList];
    while (queue.length > 0) {
      const nextName = queue.shift();
      if (visited.has(nextName)) continue;
      visited.add(nextName);
      const nextPoke = byName.get(nextName);
      if (nextPoke) {
        descendants.push(nextPoke);
        for (const child of nextPoke.evolvesIntoList) {
          queue.push(child);
        }
      }
    }
    return descendants;
  }

  function getEvolutionTrackText(pokemon, byName, preEvoOf) {
    // Walk back to base form
    let base = pokemon;
    const seen = new Set([base.name]);
    while (preEvoOf.has(base.name)) {
      const prevName = preEvoOf.get(base.name);
      if (seen.has(prevName) || !byName.has(prevName)) break;
      seen.add(prevName);
      base = byName.get(prevName);
    }

    // Build linear or branching track from base
    if (base.evolvesIntoList.length === 0) {
      return `${base.name} (${base.strength})`;
    }

    const parts = [`${base.name}(${base.strength})`];
    let curr = base;
    const visited = new Set([curr.name]);

    while (curr && curr.evolvesIntoList.length > 0) {
      const req = curr.howItEvolves ? `[${curr.howItEvolves}]` : "[?]";
      if (curr.evolvesIntoList.length > 1) {
        const branches = curr.evolvesIntoList
          .map((n) => {
            const target = byName.get(n);
            return target ? `${target.name}(${target.strength})` : n;
          })
          .join("/");
        parts.push(`-${req}-> ${branches}`);
        break;
      } else {
        const nextName = curr.evolvesIntoList[0];
        if (visited.has(nextName)) break;
        visited.add(nextName);
        const nextPoke = byName.get(nextName);
        if (!nextPoke) {
          parts.push(`-${req}-> ${nextName}`);
          break;
        }
        parts.push(`-${req}-> ${nextPoke.name}(${nextPoke.strength})`);
        curr = nextPoke;
      }
    }
    return parts.join(" ");
  }

  function wrapText(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? current + " " + w : w;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawPokeball(ctx, cx, cy, r, ballType) {
    ctx.save();
    // Outer circle
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    // Top half color
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = BALL_COLORS[ballType] || "#2A9DF4";
    ctx.fill();

    // Outer stroke
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();

    // Center line
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.lineWidth = 3;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();

    // Center button
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();
    ctx.restore();
  }

  function renderCard(pokemon, byName, preEvoOf) {
    const canvas = document.createElement("canvas");
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext("2d");

    const fontFamily = '"Press Start 2P", "Courier New", monospace';

    // Background & Border
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.lineWidth = 6;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(3, 3, CARD_W - 6, CARD_H - 6);

    const padX = 18;
    const contentW = CARD_W - padX * 2;

    // Top-left: Name & Type
    ctx.fillStyle = TEXT_COLOR;
    ctx.textBaseline = "top";
    ctx.font = `13px ${fontFamily}`;
    ctx.fillText(pokemon.name, padX, 20, contentW - 88);

    ctx.font = `9px ${fontFamily}`;
    ctx.fillText(pokemon.type, padX, 44, contentW - 88);

    // Top-right: STR & Ball
    ctx.font = `10px ${fontFamily}`;
    const strLabel = `STR ${pokemon.strength}`;
    const strW = ctx.measureText(strLabel).width;
    ctx.fillText(strLabel, CARD_W - padX - strW, 20);
    drawPokeball(ctx, CARD_W - padX - 24, 60, 18, pokemon.ball);

    // Middle: [ART] placeholder box
    const artX = padX;
    const artY = 92;
    const artW = contentW;
    const artH = 165;
    ctx.fillStyle = ART_BG;
    ctx.fillRect(artX, artY, artW, artH);
    ctx.lineWidth = 3;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(artX, artY, artW, artH);

    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `11px ${fontFamily}`;
    const artText = "[ART]";
    const artTW = ctx.measureText(artText).width;
    ctx.fillText(artText, artX + (artW - artTW) / 2, artY + artH / 2 - 6);

    // Bottom stats
    let y = 276;
    const lineH = 16;
    ctx.font = `9px ${fontFamily}`;

    // HMs (own HMs in black, future evolution HMs in grey)
    const descendants = getFutureDescendants(pokemon, byName);
    const ownSet = new Set(pokemon.hms);
    const futureHms = [];
    for (const d of descendants) {
      for (const hm of d.hms) {
        if (!ownSet.has(hm) && !futureHms.includes(hm)) {
          futureHms.push(hm);
        }
      }
    }

    ctx.fillStyle = TEXT_COLOR;
    const hmPrefix = "HMS: ";
    ctx.fillText(hmPrefix, padX, y);
    let hmX = padX + ctx.measureText(hmPrefix).width;

    const allHmTokens = [
      ...pokemon.hms.map((h) => ({ label: h, future: false })),
      ...futureHms.map((h) => ({ label: h, future: true })),
    ];

    if (allHmTokens.length === 0) {
      ctx.fillText("NONE", hmX, y);
    } else {
      allHmTokens.forEach((item, idx) => {
        const suffix = idx < allHmTokens.length - 1 ? ", " : "";
        ctx.fillStyle = item.future ? GREYED_HM_COLOR : TEXT_COLOR;
        ctx.fillText(item.label, hmX, y);
        hmX += ctx.measureText(item.label).width;
        if (suffix) {
          ctx.fillStyle = TEXT_COLOR;
          ctx.fillText(suffix, hmX, y);
          hmX += ctx.measureText(suffix).width;
        }
      });
    }
    y += lineH + 8;

    // ACTION
    ctx.fillStyle = TEXT_COLOR;
    ctx.fillText(`ACTION: ${pokemon.action}`, padX, y, contentW);
    y += lineH + 10;

    // BONDS
    const bondsStr = pokemon.bonds.length > 0 ? pokemon.bonds.join(", ") : "NONE";
    const bondLines = wrapText(ctx, `BONDS: ${bondsStr}`, contentW);
    for (const line of bondLines.slice(0, 2)) {
      ctx.fillText(line, padX, y);
      y += lineH;
    }
    y += 4;

    // WEAK
    const weakLines = wrapText(ctx, `WEAK: ${pokemon.weaknesses}`, contentW);
    for (const line of weakLines.slice(0, 3)) {
      ctx.fillText(line, padX, y);
      y += lineH;
    }

    // EVOLUTION TRACK at bottom
    const evoTrack = getEvolutionTrackText(pokemon, byName, preEvoOf);
    ctx.font = `7px ${fontFamily}`;
    const evoLines = wrapText(ctx, evoTrack, contentW);
    const evoStartY = CARD_H - 18 - evoLines.length * 12;
    ctx.fillStyle = TEXT_COLOR;
    evoLines.forEach((line, i) => {
      ctx.fillText(line, padX, evoStartY + i * 12);
    });

    return canvas;
  }

  function buildGridCanvas(cardCanvases) {
    const count = cardCanvases.length;
    const cols = Math.min(count, MAX_COLS);
    const rows = Math.ceil(count / MAX_COLS);

    const sheetW = cols * CARD_W + (cols + 1) * GRID_PAD;
    const sheetH = rows * CARD_H + (rows + 1) * GRID_PAD;

    const sheet = document.createElement("canvas");
    sheet.width = sheetW;
    sheet.height = sheetH;
    const ctx = sheet.getContext("2d");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, sheetW, sheetH);

    cardCanvases.forEach((card, idx) => {
      const col = idx % MAX_COLS;
      const row = Math.floor(idx / MAX_COLS);
      const x = GRID_PAD + col * (CARD_W + GRID_PAD);
      const y = GRID_PAD + row * (CARD_H + GRID_PAD);
      ctx.drawImage(card, x, y);
    });

    return sheet;
  }

  function slugify(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  }

  async function processWorkbook(arrayBuffer, container) {
    const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
    const { list, byName, preEvoOf } = buildPokemonIndex(rows);

    // Group by location + Non-Wild
    const groups = new Map();
    groups.set("Non-Wild", []);

    for (const p of list) {
      if (!p.name) continue;
      if (p.locations.length === 0) {
        groups.get("Non-Wild").push(p);
      } else {
        for (const loc of p.locations) {
          if (!groups.has(loc)) groups.set(loc, []);
          groups.get(loc).push(p);
        }
      }
    }

    const outputArea = container.querySelector("#pcg-output");
    outputArea.innerHTML = "";
    const generatedFiles = [];

    for (const [groupName, pokemonList] of groups.entries()) {
      if (pokemonList.length === 0) continue;
      const cards = pokemonList.map((p) => renderCard(p, byName, preEvoOf));

      const totalPages = Math.ceil(cards.length / CARDS_PER_SHEET);
      for (let page = 0; page < totalPages; page++) {
        const chunk = cards.slice(page * CARDS_PER_SHEET, (page + 1) * CARDS_PER_SHEET);
        const gridCanvas = buildGridCanvas(chunk);
        const suffix = totalPages > 1 ? `_${page + 1}` : "";
        const filename = `${slugify(groupName)}${suffix}.jpg`;
        const dataUrl = gridCanvas.toDataURL("image/jpeg", 0.94);

        generatedFiles.push({ filename, groupName, count: chunk.length, dataUrl });

        const cardBlock = document.createElement("div");
        cardBlock.style.cssText = "margin: 16px 0; padding: 12px; border: 1px solid #ccc; background: #fafafa;";

        const header = document.createElement("div");
        header.style.cssText = "display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;";
        header.innerHTML = `<strong>${groupName}${suffix ? " (Page " + (page + 1) + ")" : ""}</strong> — ${chunk.length} cards`;

        const dlBtn = document.createElement("a");
        dlBtn.href = dataUrl;
        dlBtn.download = filename;
        dlBtn.textContent = `Download ${filename}`;
        dlBtn.style.cssText = "padding: 6px 12px; background: #2B3A42; color: #fff; text-decoration: none; border-radius: 4px; font-size: 13px;";
        header.appendChild(dlBtn);

        const img = document.createElement("img");
        img.src = dataUrl;
        img.style.cssText = "max-width: 100%; height: auto; border: 1px solid #999; display: block;";

        cardBlock.appendChild(header);
        cardBlock.appendChild(img);
        outputArea.appendChild(cardBlock);
      }
    }

    const dlAllBtn = container.querySelector("#pcg-download-all");
    if (dlAllBtn && generatedFiles.length > 0) {
      dlAllBtn.style.display = "inline-block";
      dlAllBtn.onclick = () => {
        generatedFiles.forEach((f, idx) => {
          setTimeout(() => {
            const a = document.createElement("a");
            a.href = f.dataUrl;
            a.download = f.filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }, idx * 250);
        });
      };
    }
  }

  async function init() {
    await ensureDependencies();

    let container = document.getElementById("pokemon-card-generator");
    if (!container) {
      container = document.createElement("div");
      container.id = "pokemon-card-generator";
      container.style.cssText = "font-family: system-ui, sans-serif; max-width: 1100px; margin: 24px auto; padding: 16px;";
      document.body.appendChild(container);
    }

    container.innerHTML = `
      <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px;">
        <button id="pcg-load-site" style="padding: 8px 14px; cursor: pointer;">Generate from ${EXCEL_URL}</button>
        <label style="cursor: pointer; padding: 8px 14px; border: 1px solid #888; border-radius: 4px;">
          Or upload .xlsx: <input id="pcg-file-input" type="file" accept=".xlsx,.xls" style="margin-left: 6px;" />
        </label>
        <button id="pcg-download-all" style="display: none; padding: 8px 14px; background: #E0B038; border: 2px solid #111; font-weight: bold; cursor: pointer;">Download All JPGs</button>
      </div>
      <div id="pcg-status" style="margin-bottom: 12px; color: #444;"></div>
      <div id="pcg-output"></div>
    `;

    const statusEl = container.querySelector("#pcg-status");

    async function loadFromSite() {
      try {
        statusEl.textContent = `Loading ${EXCEL_URL}...`;
        const resp = await fetch(EXCEL_URL);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        await processWorkbook(buf, container);
        statusEl.textContent = "Done! JPG sheets generated below.";
      } catch (err) {
        statusEl.textContent = `Could not auto-fetch ${EXCEL_URL} (${err.message}). Use the file upload button above to select pokemon.xlsx.`;
      }
    }

    container.querySelector("#pcg-load-site").addEventListener("click", loadFromSite);
    container.querySelector("#pcg-file-input").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      statusEl.textContent = `Reading ${file.name}...`;
      const buf = await file.arrayBuffer();
      await processWorkbook(buf, container);
      statusEl.textContent = `Done! Generated JPG sheets from ${file.name}.`;
    });

    // Auto-run on page load
    loadFromSite();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
