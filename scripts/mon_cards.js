/**
 * scripts/mon_cards.js
 *
 * Client-side generator for Gen 1 Pokémon & Item Game Boy-style cards.
 * - Reads pokemon.xls (or an uploaded .xls/.xlsx file) using SheetJS.
 * - Loads sprite art from art/Spr_1b_XXX.png (supports numeric Dex #, S1/S2 shinies, and It_1/It_2 items).
 * - Uses mustard yellow background for normal Pokémon/Items and lighter tan for Shiny (S1, S2...) Pokémon.
 * - Renders Item cards (Dex # starting with It_) on their own "items.jpg" sheet with Name, Art, "ITEM CARD" grey bar, and Ability text.
 * - Renders all text in all-caps pixel font (2x+ larger; Strength 120px).
 * - Places Pokéball to the left of Strength (hidden if Ball is empty).
 * - Colors and boxes each Type & Weakness (including EVIL = maroon/white).
 * - If HMs exist, wraps them in a grey bordered box; if none exist, leaves an empty line so Ability always starts at the same Y.
 * - Wraps own Ability in a dark mustard bordered box (supports <br> line breaks), and shows diff-based "FUTURE: [NEW ABILITY]" in a grey bordered box (ignores lost abilities).
 * - Bonds removed completely.
 * - Forward-only Evolution Track (50px, excludes current Pokémon's name, prefixes numeric requirements with "+").
 * - Arranges cards on a black background grid (max 10x7, 69 cards/sheet) and exports JPGs.
 */
(function () {
  "use strict";

  const EXCEL_URL = "pokemon.xls";
  const ART_DIR = "art";
  const MAX_COLS = 10;
  const MAX_ROWS = 7;
  const CARDS_PER_SHEET = 69;

  // High-res card dimensions (px)
  const CARD_W = 800;
  const CARD_H = 1120;
  const GRID_PAD = 20;

  // Card Palettes
  const NORMAL_BG = "#E0B038";
  const NORMAL_ART_BG = "#D09E28";
  const SHINY_BG = "#E8D4A2";
  const SHINY_ART_BG = "#D6C08A";

  const BORDER_COLOR = "#111111";
  const TEXT_COLOR = "#111111";
  const HM_BOX_BG = "#B5B5B5";
  const FUTURE_HM_BG = "#D8D8D8";
  const ACTION_BOX_BG = "#B88A18";
  const FUTURE_BOX_BG = "#B5B5B5";
  const ITEM_BAR_BG = "#C8C8C8";

  const BALL_COLORS = {
    BASIC: "#E3350D",
    GREAT: "#2A75BB",
    ULTRA: "#F2C94C",
  };

  // Gen 1 Type Colors + EVIL (background + high-contrast text)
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
    EVIL:     { bg: "#800000", fg: "#FFFFFF" },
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

  async function loadFirstAvailableImage(candidates) {
    for (const src of candidates) {
      const img = await loadImage(src);
      if (img) return img;
    }
    return null;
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

  function formatEvoReq(req) {
    const s = cleanStr(req);
    if (!s) return "[?]";
    // Prefix bare numeric evolution requirements with "+"
    const formatted = /^\d+(\.\d+)?$/.test(s) ? `+${s}` : s;
    return `[${formatted}]`;
  }

  function parseDexInfo(dex) {
    const raw = (dex === undefined || dex === null ? "" : String(dex)).trim();
    const upper = raw.toUpperCase();
    if (!upper) return { isShiny: false, isItem: false, artCandidates: [] };

    if (upper.startsWith("IT_")) {
      return {
        isShiny: false,
        isItem: true,
        artCandidates: [
          `${ART_DIR}/Spr_1b_${raw}.png`,
          `${ART_DIR}/${raw}.png`,
        ],
      };
    }

    if (upper.startsWith("S")) {
      return {
        isShiny: true,
        isItem: false,
        artCandidates: [`${ART_DIR}/Spr_1b_${upper}.png`],
      };
    }

    const num = parseInt(upper, 10);
    if (Number.isNaN(num) || num <= 0) {
      return { isShiny: false, isItem: false, artCandidates: [] };
    }
    const padded = String(num).padStart(3, "0");
    return {
      isShiny: false,
      isItem: false,
      artCandidates: [`${ART_DIR}/Spr_1b_${padded}.png`],
    };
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

      const dex = r["Dex #"] ?? "";
      const action = cleanStr(r["Action"]);
      const { isShiny: dexShiny, isItem, artCandidates } = parseDexInfo(dex);
      const isShiny = dexShiny || action.startsWith("SHINY:");
      let locations = (r["Location"] ? String(r["Location"]) : "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      // Any Pokemon appearing in Viridian City appears nowhere else
      const viridianLocs = locations.filter((l) => l.toLowerCase().includes("viridian"));
      if (viridianLocs.length > 0) {
        locations = [viridianLocs[0]];
      }
      const entry = {
        dex,
        isShiny,
        isItem,
        artKey: artCandidates[0] || "",
        artCandidates,
        name,
        types: splitList(cleanStr(r["Type"])),
        strength: formatStrength(r["Strength"]),
        ball: cleanStr(r["Ball"]),
        hms: splitList(cleanStr(r["HMs"])),
        action,
        weaknesses: splitList(cleanStr(r["Weaknesses"])),
        evolvesIntoRaw,
        evolvesIntoList,
        howItEvolves: cleanStr(r["How It Evolves"]),
        locations,
      };
      if (name && !isItem) {
        byName.set(name, entry);
      }
      return entry;
    });

    for (const p of list) {
      if (p.isItem) continue;
      for (const nextName of p.evolvesIntoList) {
        if (!preEvoOf.has(nextName)) {
          preEvoOf.set(nextName, p.name);
        }
      }
    }

    return { list, byName, preEvoOf };
  }

  function getBasePokemon(pokemon, byName, preEvoOf) {
    let base = pokemon;
    const seen = new Set([base.name]);
    while (preEvoOf.has(base.name)) {
      const prevName = preEvoOf.get(base.name);
      if (seen.has(prevName) || !byName.has(prevName)) break;
      seen.add(prevName);
      base = byName.get(prevName);
    }
    return base;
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

  // Forward-only evolution track excluding the current Pokémon's name; "" if fully evolved
  function getEvolutionTrackText(pokemon, byName) {
    if (pokemon.evolvesIntoList.length === 0) {
      return "";
    }

    const parts = [];
    let curr = pokemon;
    const visited = new Set([curr.name]);

    while (curr && curr.evolvesIntoList.length > 0) {
      const req = formatEvoReq(curr.howItEvolves);
      if (curr.evolvesIntoList.length > 1) {
        const branches = curr.evolvesIntoList
          .map((n) => {
            const target = byName.get(n);
            return target ? `${target.name}(${target.strength})` : n;
          })
          .join("/");
        parts.push(`${req}-> ${branches}`);
        break;
      } else {
        const nextName = curr.evolvesIntoList[0];
        if (visited.has(nextName)) break;
        visited.add(nextName);
        const nextPoke = byName.get(nextName);
        if (!nextPoke) {
          parts.push(`${req}-> ${nextName}`);
          break;
        }
        parts.push(`${req}-> ${nextPoke.name}(${nextPoke.strength})`);
        curr = nextPoke;
      }
    }
    return parts.join(" ");
  }

  function splitAbilityClauses(text) {
    if (!text) return [];
    const lines = String(text).split(/<br\s*\/?>/gi);
    const clauses = [];
    for (const line of lines) {
      const parts = line.split(/(?<=\.)\s+/);
      for (const part of parts) {
        const clean = part.trim();
        if (clean) clauses.push(clean);
      }
    }
    return clauses;
  }

  function normClause(s) {
    return String(s || "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  }

  // Diff-based FUTURE: abilities. Compares current ability against next evolution(s);
  // silently omits anything that is lost on evolution.
  function getFutureAbilityDiff(pokemon, byName) {
    if (!pokemon || !pokemon.evolvesIntoList || pokemon.evolvesIntoList.length === 0) return "";
    const curSet = new Set(splitAbilityClauses(pokemon.action).map(normClause));
    const added = [];
    const seenAdded = new Set();
    for (const nextName of pokemon.evolvesIntoList) {
      const evo = byName.get(nextName);
      if (!evo || !evo.action) continue;
      for (const cl of splitAbilityClauses(evo.action)) {
        const n = normClause(cl);
        if (n && !curSet.has(n) && !seenAdded.has(n)) {
          seenAdded.add(n);
          added.push(cl);
        }
      }
    }
    if (added.length > 0) return added.join("<br>");
    // If card itself has no own ability, look further down descendants for first new ability
    if (!pokemon.action) {
      const desc = getFutureDescendants(pokemon, byName).find((d) => Boolean(d.action));
      if (desc) return desc.action;
    }
    return "";
  }

  function wrapText(ctx, text, maxWidth) {
    if (!text) return [];
    const hardLines = String(text).split(/<br\s*\/?>/gi);
    const lines = [];
    for (const hl of hardLines) {
      const trimmed = hl.trim();
      if (!trimmed) continue;
      const words = trimmed.split(/\s+/);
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
    }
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

  function renderItemCard(item, artImage) {
    const canvas = document.createElement("canvas");
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext("2d");

    const fontFamily = '"Press Start 2P", "Courier New", monospace';

    // Background & Border (matches mustard yellow card style)
    ctx.fillStyle = NORMAL_BG;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.lineWidth = 10;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(5, 5, CARD_W - 10, CARD_H - 10);

    const padX = 28;
    const contentW = CARD_W - padX * 2;

    // Top: Item Name
    ctx.fillStyle = TEXT_COLOR;
    ctx.textBaseline = "top";
    ctx.font = `56px ${fontFamily}`;
    ctx.fillText(item.name, padX, 34, contentW);

    // Upper-middle: Large Art Area
    const artX = padX;
    const artY = 120;
    const artW = contentW;
    const artH = 540;
    ctx.fillStyle = NORMAL_BG;
    ctx.fillRect(artX, artY, artW, artH);

    if (artImage) {
      const innerPad = 20;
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
      ctx.fillStyle = NORMAL_ART_BG;
      ctx.fillRect(artX, artY, artW, artH);
      ctx.lineWidth = 5;
      ctx.strokeStyle = BORDER_COLOR;
      ctx.strokeRect(artX, artY, artW, artH);

      ctx.fillStyle = TEXT_COLOR;
      ctx.font = `56px ${fontFamily}`;
      const artText = "[ART]";
      const artTW = ctx.measureText(artText).width;
      ctx.fillText(artText, artX + (artW - artTW) / 2, artY + artH / 2 - 28);
    }

    // Full-width grey "ITEM CARD" banner bar
    const barY = artY + artH + 10;
    const barH = 88;
    ctx.fillStyle = ITEM_BAR_BG;
    ctx.fillRect(5, barY, CARD_W - 10, barH);
    ctx.lineWidth = 5;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.beginPath();
    ctx.moveTo(5, barY);
    ctx.lineTo(CARD_W - 5, barY);
    ctx.moveTo(5, barY + barH);
    ctx.lineTo(CARD_W - 5, barY + barH);
    ctx.stroke();

    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `44px ${fontFamily}`;
    ctx.textBaseline = "middle";
    const barLabel = "ITEM CARD";
    const barLabelW = ctx.measureText(barLabel).width;
    ctx.fillText(barLabel, (CARD_W - barLabelW) / 2, barY + barH / 2 + 2);
    ctx.textBaseline = "top";

    // Bottom: Item Ability Text
    if (item.action) {
      let textFontSize = 44;
      let lineH = 60;
      let lines = [];
      const textAreaTop = barY + barH + 34;
      const textAreaMaxH = CARD_H - 30 - textAreaTop;

      while (textFontSize >= 28) {
        ctx.font = `${textFontSize}px ${fontFamily}`;
        lines = wrapText(ctx, item.action, contentW);
        if (lines.length * lineH <= textAreaMaxH) break;
        textFontSize -= 4;
        lineH = Math.round(textFontSize * 1.38);
      }

      ctx.fillStyle = TEXT_COLOR;
      lines.forEach((line, i) => {
        ctx.fillText(line, padX, textAreaTop + i * lineH, contentW);
      });
    }

    return canvas;
  }

  function renderCard(pokemon, byName, preEvoOf, artImage) {
    if (pokemon.isItem) {
      return renderItemCard(pokemon, artImage);
    }

    const canvas = document.createElement("canvas");
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext("2d");

    const fontFamily = '"Press Start 2P", "Courier New", monospace';
    const cardBg = pokemon.isShiny ? SHINY_BG : NORMAL_BG;
    const artBg = pokemon.isShiny ? SHINY_ART_BG : NORMAL_ART_BG;

    // Background & Border
    ctx.fillStyle = cardBg;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.lineWidth = 10;
    ctx.strokeStyle = BORDER_COLOR;
    ctx.strokeRect(5, 5, CARD_W - 10, CARD_H - 10);

    const padX = 24;
    const contentW = CARD_W - padX * 2;

    // Top-right: Strength (120px) + optional Pokéball to the left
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

    // Top-left: Name (50px) & Type badges (up to 56px)
    const leftMaxW = Math.max(260, contentW - rightReserve);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = `50px ${fontFamily}`;
    ctx.fillText(pokemon.name, padX, 24, leftMaxW);

    drawTypeBadges(ctx, pokemon.types, padX, 112, leftMaxW, fontFamily);

    // Middle: [ART] box
    const artX = padX;
    const artY = 200;
    const artW = contentW;
    const artH = 320;
    ctx.fillStyle = artBg;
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

    // ── Top-aligned stats below art: HMs (reserved line) and Ability ──
    let topY = artY + artH + 20;
    const lineH = 54;
    const boxPadX = 12;
    const boxPadY = 10;
    const hmLineH = lineH + 4;
    const hmRowBaseH = hmLineH + boxPadY * 2 - 8;
    ctx.font = `44px ${fontFamily}`;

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

    const allHmTokens = [
      ...pokemon.hms.map((h) => ({ label: h, future: false })),
      ...futureHms.map((h) => ({ label: h, future: true })),
    ];

    if (allHmTokens.length > 0) {
      const hmPrefix = "HMS:";
      const hmPrefixW = ctx.measureText(hmPrefix).width + 10;
      const hmMaxX = padX + contentW - boxPadX;

      const hmLines = [[]];
      let curX = padX + boxPadX + hmPrefixW;

      allHmTokens.forEach((item, idx) => {
        const hasMore = idx < allHmTokens.length - 1;
        const tokPadX = item.future ? 8 : 0;
        const tokW = ctx.measureText(item.label).width + tokPadX * 2;
        const commaW = hasMore ? ctx.measureText(",").width + 6 : 0;

        if (hmLines[hmLines.length - 1].length > 0 && curX + tokW + commaW > hmMaxX) {
          hmLines.push([]);
          curX = padX + boxPadX;
        }
        hmLines[hmLines.length - 1].push({ item, tokPadX, tokW, commaW, hasMore });
        curX += tokW + (item.future ? 4 : 0) + commaW;
      });

      const hmBoxH = hmLines.length * hmLineH + boxPadY * 2 - 8;
      ctx.fillStyle = HM_BOX_BG;
      ctx.fillRect(padX, topY - 4, contentW, hmBoxH);
      ctx.lineWidth = 4;
      ctx.strokeStyle = BORDER_COLOR;
      ctx.strokeRect(padX, topY - 4, contentW, hmBoxH);

      hmLines.forEach((lineTokens, lineIdx) => {
        const ly = topY + boxPadY - 4 + lineIdx * hmLineH;
        let lx = padX + boxPadX;
        if (lineIdx === 0) {
          ctx.fillStyle = TEXT_COLOR;
          ctx.fillText(hmPrefix, lx, ly + 2);
          lx += hmPrefixW;
        }
        for (const t of lineTokens) {
          if (t.item.future) {
            ctx.fillStyle = FUTURE_HM_BG;
            ctx.fillRect(lx, ly - 3, t.tokW, 48);
            ctx.lineWidth = 3;
            ctx.strokeStyle = BORDER_COLOR;
            ctx.strokeRect(lx, ly - 3, t.tokW, 48);
            ctx.fillStyle = TEXT_COLOR;
            ctx.fillText(t.item.label, lx + t.tokPadX, ly + 2);
            lx += t.tokW + 4;
          } else {
            ctx.fillStyle = TEXT_COLOR;
            ctx.fillText(t.item.label, lx, ly + 2);
            lx += t.tokW;
          }
          if (t.hasMore) {
            ctx.fillStyle = TEXT_COLOR;
            ctx.fillText(",", lx, ly + 2);
            lx += t.commaW;
          }
        }
      });

      topY += Math.max(hmBoxH, hmRowBaseH) + 12;
    } else {
      // Reserve an empty line so the Ability box always starts at the same Y position
      topY += hmRowBaseH + 12;
    }

    // Ability (supports <br> line breaks; dark mustard box for own ability, grey box for diff-based FUTURE:)
    if (pokemon.action) {
      const actLines = wrapText(ctx, pokemon.action, contentW - boxPadX * 2).slice(0, 4);
      const boxH = actLines.length * lineH + boxPadY * 2 - 8;

      ctx.fillStyle = ACTION_BOX_BG;
      ctx.fillRect(padX, topY - 4, contentW, boxH);
      ctx.lineWidth = 4;
      ctx.strokeStyle = BORDER_COLOR;
      ctx.strokeRect(padX, topY - 4, contentW, boxH);

      ctx.fillStyle = TEXT_COLOR;
      actLines.forEach((line, i) => {
        ctx.fillText(line, padX + boxPadX, topY + boxPadY - 4 + i * lineH, contentW - boxPadX * 2);
      });
      topY += boxH + 10;
    }

    const futureDiff = getFutureAbilityDiff(pokemon, byName);
    if (futureDiff) {
      const evoAbilityText = `FUTURE: ${futureDiff}`;
      const evoLines = wrapText(ctx, evoAbilityText, contentW - boxPadX * 2).slice(0, 4);
      const boxH = evoLines.length * lineH + boxPadY * 2 - 8;

      ctx.fillStyle = FUTURE_BOX_BG;
      ctx.fillRect(padX, topY - 4, contentW, boxH);
      ctx.lineWidth = 4;
      ctx.strokeStyle = BORDER_COLOR;
      ctx.strokeRect(padX, topY - 4, contentW, boxH);

      ctx.fillStyle = TEXT_COLOR;
      evoLines.forEach((line, i) => {
        ctx.fillText(line, padX + boxPadX, topY + boxPadY - 4 + i * lineH, contentW - boxPadX * 2);
      });
      topY += boxH + 10;
    }

    // ── Bottom-aligned stats: WEAK (boxed), EVOLUTION TRACK (bonds removed) ──
    let bottomCursor = CARD_H - 20;

    // 1. Evolution Track (50px; excludes current Pokémon's name; omitted if fully evolved)
    const evoTrack = getEvolutionTrackText(pokemon, byName);
    if (evoTrack) {
      ctx.font = `50px ${fontFamily}`;
      const evoLines = wrapText(ctx, evoTrack, contentW);
      const evoLineH = 50;
      const evoBlockH = evoLines.length * evoLineH;
      bottomCursor -= evoBlockH;
      ctx.fillStyle = TEXT_COLOR;
      evoLines.forEach((line, i) => {
        ctx.fillText(line, padX, bottomCursor + i * evoLineH, contentW);
      });
      bottomCursor -= 13;
    }

    // 2. Weaknesses (44px label + 36px colored boxes)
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

    // Black background between cards
    ctx.fillStyle = "#000000";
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
    const seenKeys = new Set();
    const tasks = [];

    for (const p of list) {
      if (!p.artKey || seenKeys.has(p.artKey)) continue;
      seenKeys.add(p.artKey);
      tasks.push(
        loadFirstAvailableImage(p.artCandidates).then((img) => {
          artMap.set(p.artKey, img);
        })
      );
    }

    await Promise.all(tasks);
    return artMap;
  }

  async function processWorkbook(arrayBuffer, container) {
    const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
    const { list, byName, preEvoOf } = buildPokemonIndex(rows);

    const artMap = await preloadArtMap(list);

    const groups = new Map();
    groups.set("Items", []);
    groups.set("Non-Wild", []);

    for (const p of list) {
      if (!p.name) continue;
      if (p.isItem) {
        groups.get("Items").push(p);
      } else if (p.locations.length === 0) {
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
      const cards = pokemonList.map((p) => renderCard(p, byName, preEvoOf, artMap.get(p.artKey) || null));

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
          Or upload .xls/.xlsx: <input id="pcg-file-input" type="file" accept=".xls,.xlsx" style="margin-left: 6px;" />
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
        statusEl.textContent = `Could not auto-fetch ${EXCEL_URL} (${err.message}). Use the file upload button above to select pokemon.xls.`;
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