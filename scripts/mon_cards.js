/**
 * scripts/mon_cards.js
 *
 * Client-side generator for Gen 1 Pokémon Game Boy-style cards.
 * - Reads pokemon.xlsx (or an uploaded .xlsx file) using SheetJS.
 * - Loads sprite art from art/Spr_1b_XXX.png (crisp pixel scaling).
 * - Renders each card in a mustard-yellow GBA palette with all-caps pixel font (2x+ larger text).
 * - Places Pokéball to the left of the Strength value (hidden if Ball is empty).
 * - Colors and boxes each Pokémon Type and Weakness type with its Gen 1 type color.
 * - Greys out HMs that are only learned upon evolution.
 * - Aligns HMs + Action to the top below art; Bonds + Weaknesses + Evolution Track to the bottom.
 * - Arranges cards into grids at most 10 wide x 7 tall (69 cards/sheet) and exports JPGs.
 */
(function () {
  "use strict";

  const EXCEL_URL = "pokemon.xlsx";
  const ART_DIR = "art";
  const MAX_COLS = 10;
  const MAX_ROWS = 7;
  const CARDS_PER_SHEET = 69;

  // High-res card dimensions (px)
  const CARD_W = 800;
  const CARD_H = 1120;
  const GRID_PAD = 20;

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

  // Gen 1 Type Colors (background + high-contrast text)
  const TYPE_STYLES = {
    NORMAL:   { bg: "#A8A77A", fg: "#111111" },
    FIRE:     { bg: "#EE8130", fg: "#FFFFFF" },
    WATER:    { bg: "#6390F0", fg: "#FFFFFF" },
    ELECTRIC: { bg: "#F7D02C", fg: "#111111" },
    GRASS:    { bg: "#7AC74C", fg: "#111111" },
    ICE:      { bg: "#96D9D6", fg: "#111111" },
    FIGHTING: { bg: "#C22E28", fg: "#FFFFFF" },
    POISON:   { bg: "#A33EA1", fg: "#FFFFFF" },
    GROUND:   { bg: "#E2BF65", fg: "#111111" },
    FLYING:   { bg: "#A98FF3", fg: "#111111" },
    PSYCHIC:  { bg: "#F95587", fg: "#FFFFFF" },
    BUG:      { bg: "#A6B91A", fg: "#111111" },
    ROCK:     { bg: "#B6A136", fg: "#111111" },
    GHOST:    { bg: "#735797", fg: "#FFFFFF" },
    DRAGON:   { bg: "#6F35FC", fg: "#FFFFFF" },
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

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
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

  function getArtPath(dex) {
    const num = parseInt(dex, 10);
    if (Number.isNaN(num) || num <= 0) return null;
    const padded = String(num).padStart(3, "0");
    return `${ART_DIR}/Spr_1b_${padded}.png`;
  }

  function buildPokemonIndex(rows) {
    const byName = new Map();

    const list = rows.map((r) => {
      const name = cleanStr(r["Name"]);
      const evolvesIntoRaw = cleanStr(r["Evolves Into"]);
      const evolvesIntoList = evolvesIntoRaw
        ? evolvesIntoRaw.split("/").map((s) => s.trim()).filter(Boolean)
        : [];

      const dex = r["Dex #"] ?? "";
      const entry = {
        dex,
        artPath: getArtPath(dex),
        name,
        types: splitList(cleanStr(r["Type"])),
        strength: formatStrength(r["Strength"]),
        ball: cleanStr(r["Ball"]),
        hms: splitList(cleanStr(r["HMs"])),
        action: cleanStr(r["Action"]) || "--",
        bonds: [cleanStr(r["Bond 1"]), cleanStr(r["Bond 2"]), cleanStr(r["Bond 3"])].filter(Boolean),
        weaknesses: splitList(cleanStr(r["Weaknesses"])),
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

    return { list, byName };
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

  // Forward-only evolution track; returns "" if Pokemon cannot evolve further
  function getEvolutionTrackText(pokemon, byName) {
    if (pokemon.evolvesIntoList.length === 0) {
      return "";
    }

    const parts = [`${pokemon.name}(${pokemon.strength})`];
    let curr = pokemon;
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
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = BALL_COLORS[ballType] || "#2A9DF4";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.lineWidth = 5;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.stroke();
    ctx.restore();
  }

  function drawTypeBadges(ctx, types, startX, startY, maxTotalW, fontFamily) {
    let fontSize = 56;
    const padX = 14;
    const padY = 12;
    const gap = 12;

    while (fontSize > 26) {
      ctx.font = `${fontSize}px ${fontFamily}`;
      const totalW =
        types.reduce((sum, t) => sum + ctx.measureText(t).width + padX * 2, 0) +
        gap * Math.max(0, types.length - 1);
      if (totalW <= maxTotalW) break;
      fontSize -= 2;
    }

    ctx.font = `${fontSize}px ${fontFamily}`;
    const boxH = fontSize + padY * 2;
    let x = startX;

    for (const t of types) {
      const style = TYPE_STYLES[t] || { bg: "#CCCCCC", fg: "#111111" };
      const textW = ctx.measureText(t).width;
      const boxW = textW + padX * 2;

      ctx.fillStyle = style.bg;
      ctx.fillRect(x, startY, boxW, boxH);

      ctx.lineWidth = 4;
      ctx.strokeStyle = BORDER_COLOR;
      ctx.strokeRect(x, startY, boxW, boxH);

      ctx.fillStyle = style.fg;
      ctx.textBaseline = "middle";
      ctx.fillText(t, x + padX, startY + boxH / 2 + 2);

      x += boxW + gap;
    }
    ctx.textBaseline = "top";
  }

  // Compute wrapped rows of weakness type badges so we can measure height for bottom alignment
  function layoutWeaknessBadges(ctx, weaknesses, startX, maxTotalW, fontFamily) {
    const fontSize = 36;
    const padX = 10;
    const padY = 8;
    const gapX = 10;
    const gapY = 10;
    const boxH = fontSize + padY * 2;

    ctx.font = `${fontSize}px ${fontFamily}`;
    const items = weaknesses.length > 0 ? weaknesses : ["NONE"];
    const rows = [];
    let currentRow = [];
    let currentW = 0;

    for (const t of items) {
      const textW = ctx.measureText(t).width;
      const boxW = textW + padX * 2;
      const needed = currentRow.length > 0 ? gapX + boxW : boxW;

      if (currentRow.length > 0 && currentW + needed > maxTotalW) {
        rows.push(currentRow);
        currentRow = [{ label: t, boxW, boxH }];
        currentW = boxW;
      } else {
        currentRow.push({ label: t, boxW, boxH });
        currentW += needed;
      }
    }
    if (currentRow.length > 0) rows.push(currentRow);

    const totalH = rows.length * boxH + Math.max(0, rows.length - 1) * gapY;
    return {
      rows,
      fontSize,
      padX,
      gapX,
      gapY,
      boxH,
      totalH,
      draw(yPos) {
        ctx.font = `${fontSize}px ${fontFamily}`;
        let y = yPos;
        for (const row of rows) {
          let x = startX;
          for (const item of row) {
            const style = TYPE_STYLES[item.label] || { bg: "#CCCCCC", fg: "#111111" };
            ctx.fillStyle = style.bg;
            ctx.fillRect(x, y, item.boxW, item.boxH);

            ctx.lineWidth = 3;
            ctx.strokeStyle = BORDER_COLOR;
            ctx.strokeRect(x, y, item.boxW, item.boxH);

            ctx.fillStyle = style.fg;
            ctx.textBaseline = "middle";
            ctx.fillText(item.label, x + padX, y + item.boxH / 2 + 2);
            x += item.boxW + gapX;
          }
          y += boxH + gapY;
        }
        ctx.textBaseline = "top";
      },
    };
  }

  function renderCard(pokemon, byName, artImage) {
    const canvas = document.createElement("canvas");
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext("2d");

    const fontFamily = '"Press Start 2P", "Courier New", monospace';

    // Background & Border
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.lineWidth = 10;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(5, 5, CARD_W - 10, CARD_H - 10);

    const padX = 24;
    const contentW = CARD_W - padX * 2;

    // Top-right: Strength (even larger than 2x: 120px) + optional Pokéball to the left
    ctx.fillStyle = TEXT_COLOR;
    ctx.textBaseline = "top";
    ctx.font = `120px ${fontFamily}`;
    const strNumW = ctx.measureText(pokemon.strength).width;
    const strX = CARD_W - padX - strNumW;
    const strY = 26;
    ctx.fillText(pokemon.strength, strX, strY);

    let rightReserve = strNumW + 20;
    if (pokemon.ball) {
      const ballR = 34;
      const ballCx = strX - 16 - ballR;
      const ballCy = strY + 58;
      drawPokeball(ctx, ballCx, ballCy, ballR, pokemon.ball);
      rightReserve += ballR * 2 + 22;
    }

    // Top-left: Name (2x larger: 72px) & Type badges (2x larger: up to 56px)
    const leftMaxW = Math.max(260, contentW - rightReserve);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `72px ${fontFamily}`;
    ctx.fillText(pokemon.name, padX, 24, leftMaxW);

    drawTypeBadges(ctx, pokemon.types, padX, 112, leftMaxW, fontFamily);

    // Middle: [ART] box
    const artX = padX;
    const artY = 200;
    const artW = contentW;
    const artH = 340;
    ctx.fillStyle = ART_BG;
    ctx.fillRect(artX, artY, artW, artH);
    ctx.lineWidth = 5;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(artX, artY, artW, artH);

    if (artImage) {
      const innerPad = 12;
      const availW = artW - innerPad * 2;
      const availH = artH - innerPad * 2;
      const scale = Math.min(availW / artImage.width, availH / artImage.height);
      const drawW = Math.round(artImage.width * scale);
      const drawH = Math.round(artImage.height * scale);
      const drawX = artX + Math.round((artW - drawW) / 2);
      const drawY = artY + Math.round((artH - drawH) / 2);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(artImage, drawX, drawY, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = TEXT_COLOR;
      ctx.font = `56px ${fontFamily}`;
      const artText = "[ART]";
      const artTW = ctx.measureText(artText).width;
      ctx.fillText(artText, artX + (artW - artTW) / 2, artY + artH / 2 - 28);
    }

    // ── Top-aligned stats below art: HMs and ACTION (2x larger: 44px) ──
    let topY = artY + artH + 20;
    const lineH = 52;
    ctx.font = `44px ${fontFamily}`;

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
    const hmPrefix = "HMS:";
    ctx.fillText(hmPrefix, padX, topY);
    let hmX = padX + ctx.measureText(hmPrefix).width + 8;

    const allHmTokens = [
      ...pokemon.hms.map((h) => ({ label: h, future: false })),
      ...futureHms.map((h) => ({ label: h, future: true })),
    ];

    if (allHmTokens.length === 0) {
      ctx.fillText("NONE", hmX, topY);
    } else {
      allHmTokens.forEach((item, idx) => {
        const suffix = idx < allHmTokens.length - 1 ? "," : "";
        const tokenW = ctx.measureText(item.label + suffix).width;
        if (hmX + tokenW > CARD_W - padX) {
          topY += lineH;
          hmX = padX;
        }
        ctx.fillStyle = item.future ? GREYED_HM_COLOR : TEXT_COLOR;
        ctx.fillText(item.label, hmX, topY);
        hmX += ctx.measureText(item.label).width;
        if (suffix) {
          ctx.fillStyle = TEXT_COLOR;
          ctx.fillText(suffix, hmX, topY);
          hmX += ctx.measureText(suffix).width + 6;
        }
      });
    }
    topY += lineH + 10;

    // ACTION
    ctx.fillStyle = TEXT_COLOR;
    ctx.fillText(`ACTION:${pokemon.action}`, padX, topY, contentW);

    // ── Bottom-aligned stats: BONDS, WEAK (boxed), EVOLUTION TRACK ──
    let bottomCursor = CARD_H - 20;

    // 1. Evolution Track (2x larger: 36px; only if Pokemon can evolve further)
    const evoTrack = getEvolutionTrackText(pokemon, byName);
    if (evoTrack) {
      ctx.font = `36px ${fontFamily}`;
      const evoLines = wrapText(ctx, evoTrack, contentW);
      const evoLineH = 44;
      const evoBlockH = evoLines.length * evoLineH;
      bottomCursor -= evoBlockH;
      ctx.fillStyle = TEXT_COLOR;
      evoLines.forEach((line, i) => {
        ctx.fillText(line, padX, bottomCursor + i * evoLineH, contentW);
      });
      bottomCursor -= 12;
    }

    // 2. Weaknesses (2x larger: 44px label + 36px colored boxes)
    ctx.font = `44px ${fontFamily}`;
    const weakLabel = "WEAK:";
    const weakLabelW = ctx.measureText(weakLabel).width + 10;
    const weakLayout = layoutWeaknessBadges(
      ctx,
      pokemon.weaknesses,
      padX + weakLabelW,
      contentW - weakLabelW,
      fontFamily
    );
    bottomCursor -= weakLayout.totalH;
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `44px ${fontFamily}`;
    ctx.fillText(weakLabel, padX, bottomCursor + 4);
    weakLayout.draw(bottomCursor);
    bottomCursor -= 14;

    // 3. Bonds (2x larger: 44px)
    ctx.font = `44px ${fontFamily}`;
    const bondsStr = pokemon.bonds.length > 0 ? pokemon.bonds.join(",") : "NONE";
    const bondLines = wrapText(ctx, `BONDS:${bondsStr}`, contentW).slice(0, 2);
    const bondBlockH = bondLines.length * lineH;
    bottomCursor -= bondBlockH;
    ctx.fillStyle = TEXT_COLOR;
    bondLines.forEach((line, i) => {
      ctx.fillText(line, padX, bottomCursor + i * lineH, contentW);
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

  async function preloadArtMap(list) {
    const artMap = new Map();
    const uniquePaths = [...new Set(list.map((p) => p.artPath).filter(Boolean))];
    await Promise.all(
      uniquePaths.map(async (src) => {
        const img = await loadImage(src);
        artMap.set(src, img);
      })
    );
    return artMap;
  }

  async function processWorkbook(arrayBuffer, container) {
    const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
    const { list, byName } = buildPokemonIndex(rows);

    const artMap = await preloadArtMap(list);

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
      const cards = pokemonList.map((p) => renderCard(p, byName, artMap.get(p.artPath) || null));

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
        statusEl.textContent = `Loading ${EXCEL_URL} and sprites...`;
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
      statusEl.textContent = `Reading ${file.name} and sprites...`;
      const buf = await file.arrayBuffer();
      await processWorkbook(buf, container);
      statusEl.textContent = `Done! Generated JPG sheets from ${file.name}.`;
    });

    loadFromSite();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
