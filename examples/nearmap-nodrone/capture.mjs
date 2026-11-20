#!/usr/bin/env node
// Read-only structure and token capture for the NOdrone re-skin PDR.
// Writes inventory.json beside this file. Does not store page copy, image
// URLs, alt text, or downloaded assets.

import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outFile = resolve(here, "inventory.json");

const pages = [
  { id: "home", url: "https://www.nearmap.com/" },
  { id: "a", url: "https://www.nearmap.com/a" },
];

const hexOf = (color) => {
  const match = String(color).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return color;
  const channel = (value) => Number(value).toString(16).padStart(2, "0");
  const hex = `#${channel(match[1])}${channel(match[2])}${channel(match[3])}`;
  const alpha = match[4] === undefined ? 1 : Number(match[4]);
  return alpha >= 0.99 ? hex : `${hex} / ${alpha.toFixed(2)}`;
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
});

const snapshotExpr = () => {
  const styleOf = (el) => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      y: Math.round(box.top + window.scrollY),
      h: Math.round(box.height),
      w: Math.round(box.width),
      display: style.display,
      flexDirection: style.flexDirection,
      gridTemplateColumns: style.gridTemplateColumns,
      gap: style.gap,
      padding: style.padding,
      borderRadius: style.borderRadius,
      backgroundColor: style.backgroundColor,
      color: style.color,
      fontFamily: style.fontFamily.split(",")[0].replace(/"/g, ""),
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      lineHeight: style.lineHeight,
      position: style.position,
      transition: [style.transitionProperty, style.transitionDuration].join(" ").replace(/\s+/g, " ").slice(0, 140),
    };
  };

  const imageBoxes = (el) => [...el.querySelectorAll("img, video")].map((node) => {
    const box = node.getBoundingClientRect();
    return { w: Math.round(box.width), h: Math.round(box.height) };
  }).filter((box) => box.w > 0 && box.h > 0);

  const heading = (el) => {
    const node = el.querySelector("h1, h2, h3");
    if (!node) return null;
    const style = getComputedStyle(node);
    return {
      tag: node.tagName.toLowerCase(),
      fontFamily: style.fontFamily.split(",")[0].replace(/"/g, ""),
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      lineHeight: style.lineHeight,
      color: style.backgroundColor === style.color ? style.color : style.color,
    };
  };

  const buttons = [...document.querySelectorAll("a, button")].map((node) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    if (box.width < 48 || box.height < 28 || box.height > 72) return null;
    if (box.top + window.scrollY < 0) return null;
    return {
      y: Math.round(box.top + window.scrollY),
      h: Math.round(box.height),
      padding: style.padding,
      backgroundColor: style.backgroundColor,
      color: style.color,
      borderRadius: style.borderRadius,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      transition: [style.transitionProperty, style.transitionDuration].join(" ").replace(/\s+/g, " ").slice(0, 120),
    };
  }).filter(Boolean);

  const circleControls = [...document.querySelectorAll("a, button")].map((node) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const radius = style.borderRadius;
    const h = Math.round(box.height);
    if (h < 24 || h > 48 || box.width > 56 || box.top + window.scrollY < 0) return null;
    if (!(radius === "50%" || radius.startsWith("50%") || radius === `${h / 2}px`)) return null;
    return {
      h,
      borderRadius: radius,
      transition: [style.transitionProperty, style.transitionDuration].join(" ").replace(/\s+/g, " ").slice(0, 120),
    };
  }).filter(Boolean).slice(0, 6);

  const widestGrid = (el) => {
    let best = "";
    let tracks = 0;
    for (const node of [el, ...el.querySelectorAll("div")]) {
      const value = getComputedStyle(node).gridTemplateColumns;
      if (!value || value === "none") continue;
      const count = value.split(" ").filter((part) => /px|fr|%/.test(part)).length;
      if (count > tracks) {
        tracks = count;
        best = value;
      }
    }
    return { columns: best, tracks };
  };

  const main = document.querySelector("main");
  const blocks = main ? [...main.children].map((el) => ({
    ...styleOf(el),
    images: imageBoxes(el),
    heading: heading(el),
    grid: widestGrid(el),
  })).filter((block) => block.h > 20 && block.w > 200) : [];

  const header = document.querySelector("header");
  const footer = document.querySelector("footer");
  const announcement = [...document.querySelectorAll("div")].find((el) => {
    const box = el.getBoundingClientRect();
    const bg = getComputedStyle(el).backgroundColor;
    return box.top >= 0 && box.top < 8 && box.height >= 24 && box.height <= 70 && box.width > 1000 && bg !== "rgba(0, 0, 0, 0)";
  });

  const mui = ["MuiAppBar", "MuiPaper", "MuiBox"].filter((name) => document.documentElement.innerHTML.includes(name));

  return {
    scrollHeight: document.documentElement.scrollHeight,
    body: styleOf(document.body),
    announcement: announcement ? styleOf(announcement) : null,
    header: header ? { ...styleOf(header), grid: widestGrid(header) } : null,
    footer: footer ? { ...styleOf(footer), grid: widestGrid(footer) } : null,
    blocks,
    buttons: buttons.slice(0, 24),
    circleControls,
    mui,
  };
};

const navy = (color) => hexOf(color) === "#08112e";
const tracksOf = (grid) => (grid && grid.columns ? grid.tracks : 0);

const classify = (block) => {
  const imgs = block.images;
  const small = imgs.filter((img) => img.w <= 120 && img.h <= 120);
  const large = imgs.filter((img) => img.w >= 200);
  if (block.tag === "section" || imgs.length >= 8) return "hero";
  if (navy(block.backgroundColor) && imgs.length === 0 && block.h >= 500) return "cta";
  if (navy(block.backgroundColor) && tracksOf(block.grid) === 2 && small.length >= 4) return "feature-grid";
  if (small.length >= 3 && large.length >= 1 && tracksOf(block.grid) >= 3) return "use-case";
  if (large.length >= 3 && tracksOf(block.grid) >= 3) return "proof";
  if (small.length === 3 && large.length === 0) return "product-blocks";
  if (block.borderRadius.includes("16px") && (block.display === "flex" || block.flexDirection.includes("row"))) return "split";
  if (imgs.length >= 1 && imgs.length <= 2 && block.h >= 400 && !block.heading) return "media-stage";
  if (!imgs.length && block.heading?.tag === "h1") return "statement";
  if (!imgs.length && block.heading) return "section-intro";
  return "block";
};

const layoutOf = (role, block) => {
  const grid = block.grid?.columns && block.grid.columns !== "none" ? block.grid.columns : "";
  const patterns = {
    hero: "Full-bleed block. Display type over a media mosaic. Circular pager controls.",
    statement: "Single centered column, about 864px, display heading, no media.",
    "media-stage": "Wide embedded media frame with one pill control.",
    "feature-grid": "Dark card. Two columns (text, then a 2×2 icon grid).",
    "section-intro": "Single centered column, display heading.",
    "product-blocks": "Three columns inside about a 1216px row. One icon per column.",
    split: `Split card, flex ${block.flexDirection}, 16px radius, one media frame.`,
    "use-case": "Three equal columns of icons, then a 16px-radius split card.",
    proof: "Three equal cards. Each card is a landscape image over a short stack.",
    cta: "Inverse band, centered display heading, one button.",
    "not-found": "Stacked kicker, display heading, one line, one wide image. No sales sections.",
  };
  return patterns[role] || `display ${block.display}; grid ${grid || "none"}; flex ${block.flexDirection}`;
};

const componentType = {
  hero: "carousel hero",
  statement: "centered statement",
  "media-stage": "media stage",
  "feature-grid": "product feature grid",
  "section-intro": "section intro",
  "product-blocks": "product blocks",
  split: "split product card",
  "use-case": "use-case row",
  proof: "proof cards",
  cta: "closing CTA",
  "not-found": "not-found template",
  announcement: "announcement strip",
  nav: "nav",
  footer: "footer",
  block: "unclassified block",
};

const tokensFrom = (style, heading) => {
  const tokens = {
    background: hexOf(style.backgroundColor),
    color: hexOf(style.color),
    padding: style.padding,
    gap: style.gap,
    radius: style.borderRadius,
    fontSize: style.fontSize,
  };
  if (heading) {
    tokens.heading = {
      fontFamily: heading.fontFamily,
      fontSize: heading.fontSize,
      fontWeight: heading.fontWeight,
      letterSpacing: heading.letterSpacing,
      lineHeight: heading.lineHeight,
      color: hexOf(heading.color),
    };
  }
  return tokens;
};

const buildPage = (id, url, status, snap) => {
  const sections = [];
  const push = (role, source, extra) => {
    const index = sections.filter((section) => section.role === role).length + 1;
    const suffix = ["nav", "footer", "announcement", "hero", "cta", "not-found", "statement"].includes(role) ? "" : `-${index}`;
    sections.push({
      id: `${id}-${role}${suffix}`,
      order: sections.length + 1,
      role,
      componentType: componentType[role],
      layout: extra?.layout || layoutOf(role, source),
      box: { y: source.y, h: source.h, w: source.w },
      tokens: tokensFrom(source, source.heading || null),
      ...(source.grid?.tracks ? { gridTracks: source.grid.tracks, gridColumns: source.grid.columns } : {}),
      mediaFrames: (source.images || []).length,
    });
  };

  if (snap.announcement) {
    push("announcement", { ...snap.announcement, images: [], heading: null, grid: { tracks: 0 } }, {
      layout: "Full-width strip above the nav.",
    });
  }
  if (snap.header) {
    push("nav", { ...snap.header, images: [], heading: null }, {
      layout: snap.header.backgroundColor === "rgba(0, 0, 0, 0)"
        ? "Horizontal bar over the hero. Wordmark, text links, one primary button. Transparent surface."
        : "Horizontal bar. Wordmark, text links, one primary button. Solid surface.",
    });
  }

  if (status === 404) {
    const top = snap.blocks[0]?.y ?? snap.header?.h ?? 0;
    const bottom = snap.footer?.y ?? snap.scrollHeight;
    push("not-found", {
      y: top,
      h: Math.max(0, bottom - top),
      w: 1440,
      backgroundColor: "rgb(255, 255, 255)",
      color: snap.body.color,
      padding: "0px",
      gap: "normal",
      borderRadius: "0px",
      fontSize: snap.body.fontSize,
      images: snap.blocks.flatMap((block) => block.images || []),
      heading: snap.blocks.find((block) => block.heading)?.heading || null,
      display: "block",
      flexDirection: "column",
      grid: { tracks: 0, columns: "none" },
    });
  } else {
    for (const block of snap.blocks) push(classify(block), block);
  }

  if (snap.footer) {
    push("footer", { ...snap.footer, images: [], heading: null }, {
      layout: snap.footer.grid?.tracks >= 6
        ? "Link grid of 6 columns, then a display logotype."
        : "Link grid, then a display logotype.",
    });
  }

  return {
    id,
    url,
    httpStatus: status,
    scrollHeight: snap.scrollHeight,
    sections,
  };
};

const captured = [];
for (const target of pages) {
  const response = await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(3000);
  const status = response ? response.status() : 0;
  const snap = await page.evaluate(snapshotExpr);
  captured.push({ target, status, snap });
}

const home = captured[0];
const opaque = (button) => {
  const value = hexOf(button.backgroundColor);
  return value.startsWith("#") && !value.includes("/");
};
const filled = home.snap.buttons.filter(opaque);
const accentButton = home.snap.buttons.find((button) => hexOf(button.backgroundColor) === "#3448ff");
const inverseButton = home.snap.buttons.find((button) => hexOf(button.backgroundColor) === "#ffffff");
const circles = home.snap.circleControls || [];
const pagerDot = circles.find((button) => button.transition.includes("transform")) || circles.find((button) => button.h <= 44);

const inventory = {
  schemaVersion: 1,
  capturedAt: "2026-11-19",
  viewport: { width: 1440, height: 900 },
  method: "Playwright headless Chromium, read-only. Structure, layout, and computed tokens only. No page copy, image URLs, or asset bytes.",
  subject: {
    name: "NOdrone",
    structuralTarget: "https://www.nearmap.com/ and https://www.nearmap.com/a",
    sourceCheckout: null,
  },
  styling: {
    system: "Custom properties were not the surface. Header carries MUI class hooks. Type is two custom families.",
    evidence: home.snap.mui,
    fonts: {
      display: "NibBold",
      body: home.snap.body.fontFamily,
      bodySize: home.snap.body.fontSize,
      bodyWeight: home.snap.body.fontWeight,
      fallback: "Arial, sans-serif",
    },
  },
  tokens: {
    color: {
      page: hexOf(home.snap.body.backgroundColor),
      ink: hexOf(home.snap.body.color),
      accent: "#3448ff",
      announcement: home.snap.announcement ? hexOf(home.snap.announcement.backgroundColor) : null,
      inverse: "#08112e",
      onInverse: "#ffffff",
    },
    type: {
      display: "NibBold 64px / 600 / line-height 70.4px / tracking -1.92px",
      displayOnNotFound: "NibBold 80px / 600 / line-height 88px / tracking -2.4px",
      subhead: "body family 46px / 400 / line-height 55.2px / tracking -1.38px",
      body: `${home.snap.body.fontFamily} ${home.snap.body.fontSize} / ${home.snap.body.fontWeight}`,
      ui: "18px, button weight 700",
    },
    spacing: {
      announcementHeight: home.snap.announcement ? `${home.snap.announcement.h}px` : null,
      navHeight: home.snap.header ? `${home.snap.header.h}px` : null,
      contentWidths: ["864px centered intros", "1216px product and proof rows", "1392px hero and use-case grid"],
      cardPadding: ["56px 88px", "96px 88px"],
      ctaPadding: "103px 24px",
      footerPadding: home.snap.footer ? home.snap.footer.padding : null,
      gaps: ["24px intro column", "16px use-case columns", "56px feature-icon grid", "104px proof row", "48px 16px footer"],
    },
    radius: {
      card: "16px",
      primaryButton: inverseButton ? inverseButton.borderRadius : "6px",
      playControl: accentButton ? accentButton.borderRadius : "30px",
      pagerDot: "50%",
      page: "0px",
    },
    motion: {
      primaryButton: inverseButton ? inverseButton.transition : null,
      playControl: accentButton ? accentButton.transition : null,
      pagerDot: pagerDot ? pagerDot.transition : "not sampled",
      sections: "no section-level transition sampled",
      reducedMotion: "not sampled",
    },
  },
  buttons: filled.slice(0, 6).map((button) => ({
    y: button.y,
    height: button.h,
    padding: button.padding,
    background: hexOf(button.backgroundColor),
    color: hexOf(button.color),
    radius: button.borderRadius,
    fontSize: button.fontSize,
    fontWeight: button.fontWeight,
    transition: button.transition,
  })),
  pages: captured.map(({ target, status, snap }) => buildPage(target.id, target.url, status, snap)),
  notes: [
    "https://www.nearmap.com/a returned HTTP 404 on 2026-11-19. https://www.nearmap.com/a/ ends at the same URL and the same status. The inventory records that not-found template. It does not invent a second sales page.",
    "No visible customer-logo rail was in the measured homepage DOM. Off-screen clusters belonged to closed menus (negative y) and are not sections.",
    "Announcement strip was present on the homepage load (49px, #deeeef) and absent on the /a load.",
  ],
};

writeFileSync(outFile, `${JSON.stringify(inventory, null, 2)}\n`);
console.log(`wrote ${outFile}`);
await browser.close();
