import { twMerge } from "tailwind-merge";
import { SUPPLEMENTAL_FLAGS, getCountryName, normalizeCountryCode, resolveCountryCode } from "@/lib/countries";

/**
 * Hand-drawn 4:3 inline flags use a 24×18 viewBox. Additional ISO flags
 * use local SVG images (flag-icons, MIT, public/images/flags/LICENSE.txt).
 * No emoji fonts or remote image requests are required.
 */

const r = (value: number): number => Math.round(value * 100) / 100;

const rect = (fill: string, x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const band = (fill: string, y: number, h: number) => rect(fill, 0, y, 24, h);
const stripe = (fill: string, x: number, w: number) => rect(fill, x, 0, w, 18);
const poly = (points: string, fill: string) =>
  `<polygon points="${points}" fill="${fill}"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;

function star(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  fill: string,
  rotation = 0,
  points = 5,
  outline?: string
): string {
  const step = Math.PI / points;
  const start = -Math.PI / 2 + (rotation * Math.PI) / 180;
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = start + i * step;
    coords.push(`${r(cx + radius * Math.cos(angle))},${r(cy + radius * Math.sin(angle))}`);
  }
  return `<polygon points="${coords.join(" ")}" fill="${fill}"${outline ? ` stroke="${outline}" stroke-width=".35"` : ""}/>`;
}

function rays(
  cx: number,
  cy: number,
  from: number,
  to: number,
  count: number,
  stroke: string,
  width: number
): string {
  let d = "";
  for (let i = 0; i < count; i += 1) {
    const angle = (i * 2 * Math.PI) / count;
    d += `M${r(cx + from * Math.cos(angle))},${r(cy + from * Math.sin(angle))}L${r(cx + to * Math.cos(angle))},${r(cy + to * Math.sin(angle))}`;
  }
  return `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
}

function diameters(cx: number, cy: number, radius: number, count: number, stroke: string, width: number): string {
  let d = "";
  for (let i = 0; i < count / 2; i += 1) {
    const angle = (i * 2 * Math.PI) / count;
    d += `M${r(cx - radius * Math.cos(angle))},${r(cy - radius * Math.sin(angle))}L${r(cx + radius * Math.cos(angle))},${r(cy + radius * Math.sin(angle))}`;
  }
  return `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
}

const tricolour = (top: string, middle: string, bottom: string) =>
  band(top, 0, 6) + band(middle, 6, 6) + band(bottom, 12, 6);
const vertical = (left: string, middle: string, right: string) =>
  stripe(left, 0, 8) + stripe(middle, 8, 8) + stripe(right, 16, 8);
const halves = (top: string, bottom: string) => band(top, 0, 9) + band(bottom, 9, 9);

const UNION_JACK =
  rect("#012169", 0, 0, 24, 18) +
  `<path d="M0,0L24,18M24,0L0,18" stroke="#fff" stroke-width="3.6" fill="none"/>` +
  poly("0,0 12,9 11.64,9.48 -0.36,0.48", "#C8102E") +
  poly("24,18 12,9 12.36,8.52 24.36,17.52", "#C8102E") +
  poly("24,0 12,9 12.36,9.48 24.36,0.48", "#C8102E") +
  poly("0,18 12,9 11.64,8.52 -0.36,17.52", "#C8102E") +
  rect("#fff", 9, 0, 6, 18) +
  rect("#fff", 0, 6, 24, 6) +
  rect("#C8102E", 10.2, 0, 3.6, 18) +
  rect("#C8102E", 0, 7.2, 24, 3.6);

const CANTON = `<g transform="scale(0.5)">${UNION_JACK}</g>`;

const TRIGRAM_SOLID = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})" fill="#000">` +
  rect("#000", -2.7, -2.1, 5.4, 0.9) +
  rect("#000", -2.7, -0.45, 5.4, 0.9) +
  rect("#000", -2.7, 1.2, 5.4, 0.9) +
  `</g>`;
const TRIGRAM_BROKEN = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">` +
  rect("#000", -2.7, -2.1, 2.3, 0.9) +
  rect("#000", 0.4, -2.1, 2.3, 0.9) +
  rect("#000", -2.7, -0.45, 2.3, 0.9) +
  rect("#000", 0.4, -0.45, 2.3, 0.9) +
  rect("#000", -2.7, 1.2, 2.3, 0.9) +
  rect("#000", 0.4, 1.2, 2.3, 0.9) +
  `</g>`;
const TRIGRAM_RI = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">` +
  rect("#000", -2.7, -2.1, 5.4, 0.9) +
  rect("#000", -2.7, -0.45, 2.3, 0.9) +
  rect("#000", 0.4, -0.45, 2.3, 0.9) +
  rect("#000", -2.7, 1.2, 5.4, 0.9) +
  `</g>`;
const TRIGRAM_GAM = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">` +
  rect("#000", -2.7, -2.1, 2.3, 0.9) +
  rect("#000", 0.4, -2.1, 2.3, 0.9) +
  rect("#000", -2.7, -0.45, 5.4, 0.9) +
  rect("#000", -2.7, 1.2, 2.3, 0.9) +
  rect("#000", 0.4, 1.2, 2.3, 0.9) +
  `</g>`;

function checkerboard(x: number, y: number, size: number, count: number, a: string, b: string): string {
  let out = "";
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      out += rect((row + col) % 2 === 0 ? a : b, r(x + col * size), r(y + row * size), r(size + 0.02), r(size + 0.02));
    }
  }
  return out;
}

const EAGLE =
  `<g fill="#C09300">` +
  shape(
    "M12,6.3c.4,0 .7.3.7.7l.7.2-.7.3v1.6c0,1.3-.3,2.4-.7,3.2-.4-.8-.7-1.9-.7-3.2V7.5l-.7-.3.7-.2c0-.4.3-.7.7-.7Z",
    "#C09300"
  ) +
  shape("M11.3,7.4 8.3,6.6 9.6,7.8 7.6,7.9 9.3,8.7 7.9,9.4 9.9,9.3 9.2,10.4 11.3,9.6Z", "#C09300") +
  shape("M12.7,7.4 15.7,6.6 14.4,7.8 16.4,7.9 14.7,8.7 16.1,9.4 14.1,9.3 14.8,10.4 12.7,9.6Z", "#C09300") +
  shape("M11.3,9.8 10.9,12.3 12,11.8 13.1,12.3 12.7,9.8Z", "#C09300") +
  `</g>`;

const SPAIN_SHIELD =
  shape("M5.2,5.8h2.8v2.6c0,1-.7,1.7-1.4,2-.7-.3-1.4-1-1.4-2Z", "#C60B1E") +
  rect("#fff", 6.6, 5.8, 1.4, 1.6) +
  rect("#F1BF00", 5.2, 7.4, 1.4, 1.4) +
  rect("#C60B1E", 6.6, 7.4, 1.4, 1.4) +
  `<path d="M5.2,5.8h2.8v2.6c0,1-.7,1.7-1.4,2-.7-.3-1.4-1-1.4-2Z" fill="none" stroke="#8A6D3B" stroke-width=".25"/>`;

export const COUNTRY_FLAG_ART: Readonly<Record<string, string>> = {
  AR: tricolour("#74ACDF", "#fff", "#74ACDF") + `<circle cx="12" cy="9" r="2" fill="#F6B40E"/>` + rays(12, 9, 2.2, 3.6, 12, "#F6B40E", 0.5),
  AT: tricolour("#EF3340", "#fff", "#EF3340"),
  AU:
    rect("#012169", 0, 0, 24, 18) +
    CANTON +
    star(6, 13.5, 2.2, 0.95, "#fff", 0, 7) +
    star(20, 15.3, 1.4, 0.6, "#fff", 0, 7) +
    star(16.7, 5.9, 1.4, 0.6, "#fff", 0, 7) +
    star(20, 3.1, 1.4, 0.6, "#fff", 0, 7) +
    star(22.7, 8.5, 1.4, 0.6, "#fff", 0, 7) +
    star(20, 10.4, 0.8, 0.35, "#fff"),
  BE: vertical("#000", "#FDDA24", "#EF3340"),
  BG: tricolour("#fff", "#00966E", "#D62612"),
  BR:
    rect("#009739", 0, 0, 24, 18) +
    poly("12,1.6 22.4,9 12,16.4 1.6,9", "#FEDD00") +
    `<circle cx="12" cy="9" r="4" fill="#012169"/>` +
    `<path d="M8.3,10.2Q12,7.6 15.4,7.4" stroke="#fff" stroke-width="0.8" fill="none"/>` +
    `<circle cx="11" cy="10.9" r=".22" fill="#fff"/><circle cx="12.6" cy="11.3" r=".22" fill="#fff"/><circle cx="13.6" cy="10.2" r=".22" fill="#fff"/>`,
  BY:
    band("#C8313E", 0, 12) +
    band("#4AA657", 12, 6) +
    rect("#fff", 0, 0, 2.2, 18) +
    [0, 1, 2, 3, 4, 5].map((k) => poly(`1.1,${1.5 + k * 3} 1.8,${2.4 + k * 3} 1.1,${3.3 + k * 3} 0.4,${2.4 + k * 3}`, "#C8313E")).join(""),
  CA:
    stripe("#D80621", 0, 6) +
    rect("#fff", 6, 0, 12, 18) +
    stripe("#D80621", 18, 6) +
    shape(
      "M12,3.6 12.5,5.2 13.5,4.6 13.1,6.4 14.8,5.8 14.2,7.6 16.4,7.3 15.2,9 16.8,9.6 13.2,11.1 13.4,12.4 12.3,12 12.3,14.4 11.7,14.4 11.7,12 10.6,12.4 10.8,11.1 7.2,9.6 8.8,9 7.6,7.3 9.8,7.6 9.2,5.8 10.9,6.4 10.5,4.6 11.5,5.2Z",
      "#D80621"
    ),
  CH: rect("#DA291C", 0, 0, 24, 18) + rect("#fff", 9.5, 3.5, 5, 11) + rect("#fff", 6.5, 6.5, 11, 5),
  CL: band("#fff", 0, 9) + band("#D52B1E", 9, 9) + rect("#0039A6", 0, 0, 8, 9) + star(4, 4.5, 1.8, 0.75, "#fff"),
  CN:
    rect("#DE2910", 0, 0, 24, 18) +
    star(5, 5, 3.2, 1.3, "#FFDE00") +
    [
      [10.2, 2.4],
      [12.2, 4.6],
      [12.2, 7.4],
      [10.2, 9.6],
    ]
      .map(([x, y]) => star(x, y, 1, 0.4, "#FFDE00", r((Math.atan2(5 - y, 5 - x) * 180) / Math.PI + 90)))
      .join(""),
  CO: band("#FCD116", 0, 9) + band("#003893", 9, 4.5) + band("#CE1126", 13.5, 4.5),
  CZ: band("#fff", 0, 9) + band("#CE1126", 9, 9) + poly("0,0 12,9 0,18", "#11457E"),
  DE: tricolour("#000", "#DD0000", "#FFCE00"),
  DK: rect("#C8102E", 0, 0, 24, 18) + rect("#fff", 2.59, 0, 2.59, 18) + rect("#fff", 0, 2.57, 24, 2.57),
  EE: tricolour("#0072CE", "#000", "#fff"),
  EG: tricolour("#CE1126", "#fff", "#000") + EAGLE,
  ES: band("#AA151B", 0, 4.5) + band("#F1BF00", 4.5, 9) + band("#AA151B", 13.5, 4.5) + SPAIN_SHIELD,
  EU:
    rect("#003399", 0, 0, 24, 18) +
    Array.from({ length: 12 }, (_, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 12;
      return star(r(12 + 6.5 * Math.cos(angle)), r(9 + 6.5 * Math.sin(angle)), 0.9, 0.36, "#FFCC00");
    }).join(""),
  FI: rect("#fff", 0, 0, 24, 18) + rect("#002F6C", 6.67, 0, 4, 18) + rect("#002F6C", 0, 6.55, 24, 4.9),
  FR: vertical("#0055A4", "#fff", "#EF4135"),
  GB: UNION_JACK,
  GR:
    Array.from({ length: 9 }, (_, i) => band(i % 2 === 0 ? "#0D5EAF" : "#fff", i * 2, 2)).join("") +
    rect("#0D5EAF", 0, 0, 10, 10) +
    rect("#fff", 4, 0, 2, 10) +
    rect("#fff", 0, 4, 10, 2),
  HR:
    tricolour("#FF0000", "#fff", "#171796") +
    checkerboard(9.75, 6.75, 0.9, 5, "#FF0000", "#fff") +
    `<rect x="9.6" y="6.6" width="4.8" height="4.8" rx=".6" fill="none" stroke="#171796" stroke-width=".3"/>` +
    [0, 1, 2, 3, 4].map((i) => rect(["#171796", "#FF0000", "#fff", "#FF0000", "#171796"][i] ?? "#fff", r(9.9 + i * 0.95), 5.6, 0.7, 0.9)).join(""),
  HU: tricolour("#CE2939", "#fff", "#477050"),
  ID: halves("#CE1126", "#fff"),
  IE: vertical("#169B62", "#fff", "#FF883E"),
  IL:
    rect("#fff", 0, 0, 24, 18) +
    band("#0038B8", 2, 1.6) +
    band("#0038B8", 14.4, 1.6) +
    `<path d="M12,4.6 16,11.4 8,11.4Z M12,13.4 8,6.6 16,6.6Z" fill="none" stroke="#0038B8" stroke-width=".8"/>`,
  IN:
    tricolour("#FF9933", "#fff", "#138808") +
    `<circle cx="12" cy="9" r="2.3" fill="none" stroke="#000080" stroke-width=".45"/>` +
    diameters(12, 9, 2.3, 24, "#000080", 0.22) +
    `<circle cx="12" cy="9" r=".45" fill="#000080"/>`,
  INT:
    rect("#263042", 0, 0, 24, 18) +
    `<circle cx="12" cy="9" r="5.2" fill="none" stroke="currentColor" stroke-width="1"/>` +
    `<ellipse cx="12" cy="9" rx="2.3" ry="5.2" fill="none" stroke="currentColor" stroke-width=".8"/>` +
    `<path d="M6.8,9h10.4M7.6,6.1h8.8M7.6,11.9h8.8" stroke="currentColor" stroke-width=".8" fill="none"/>`,
  IS: rect("#02529C", 0, 0, 24, 18) + rect("#fff", 6.72, 0, 5.76, 18) + rect("#fff", 0, 7, 24, 6) + rect("#DC1E35", 8.64, 0, 1.92, 18) + rect("#DC1E35", 0, 9, 24, 2),
  IT: vertical("#009246", "#fff", "#CE2B37"),
  JP: rect("#fff", 0, 0, 24, 18) + `<circle cx="12" cy="9" r="5.4" fill="#BC002D"/>`,
  KZ:
    rect("#00AFCA", 0, 0, 24, 18) +
    rect("#FFAF00", 0, 0, 1.9, 18) +
    [0, 1, 2, 3, 4, 5].map((k) => poly(`0.95,${1.4 + k * 2.7} 1.55,${2.2 + k * 2.7} 0.95,${3 + k * 2.7} 0.35,${2.2 + k * 2.7}`, "#00AFCA")).join("") +
    `<circle cx="14" cy="7.4" r="2.6" fill="#FFAF00"/>` +
    rays(14, 7.4, 3, 4.2, 16, "#FFAF00", 0.45) +
    shape(
      "M14,10.4c-1.2,0-2.3.5-3,1.2l-2.1-.4 1.4,1-1.3.7 1.8.1-.9,1.1 2.2-.8.9,1.5.4-1.6 1.8,1-.6-1.4 2.2,.1-1.4-1 1.8-.9-2.1,.4c-.7-.7-1.8-1.2-3-1.2Z",
      "#FFAF00"
    ),
  KR:
    rect("#fff", 0, 0, 24, 18) +
    `<g transform="rotate(-20 12 9)"><circle cx="12" cy="9" r="4.6" fill="#0047A0"/><path d="M7.4,9A4.6,4.6 0 0 1 16.6,9A2.3,2.3 0 0 0 12,9A2.3,2.3 0 0 1 7.4,9Z" fill="#CD2E3A"/></g>` +
    TRIGRAM_SOLID(4.6, 4.4, -53.13) +
    TRIGRAM_GAM(19.4, 4.4, 53.13) +
    TRIGRAM_RI(4.6, 13.6, 53.13) +
    TRIGRAM_BROKEN(19.4, 13.6, -53.13),
  LT: tricolour("#FDB913", "#006A44", "#C1272D"),
  LV: band("#9E3039", 0, 7.2) + band("#fff", 7.2, 3.6) + band("#9E3039", 10.8, 7.2),
  MN:
    vertical("#C4272F", "#015197", "#C4272F") +
    `<g fill="#F9CF02"><circle cx="4" cy="4.7" r=".8"/><path d="M4,1.9c-.7,1-1,1.6-1,2.2 0,.3.1,.5.2,.7h1.6c.1-.2.2-.4.2-.7 0-.6-.3-1.2-1-2.2Z"/><rect x="2.6" y="6.2" width="2.8" height=".8"/><rect x="2.6" y="7.6" width=".6" height="2.4"/><rect x="4.8" y="7.6" width=".6" height="2.4"/><rect x="2.2" y="10.4" width="3.6" height=".6"/><rect x="2.9" y="11.2" width="2.2" height=".6"/></g>`,
  MX:
    vertical("#006847", "#fff", "#CE1126") +
    shape(
      "M12,6.3c-.5,0-.9.3-1.1.8l-2.4-.5 1.5,1.1-2.1.4 1.9.9-1.3,1 2-.1-.6,1.4 1.6-.8 .5,1.6.5-1.6 1.6,.8-.6-1.4 2,.1-1.3-1 1.9-.9-2.1-.4 1.5-1.1-2.4,.5c-.2-.5-.6-.8-1.1-.8Z",
      "#8C6239"
    ),
  MY:
    Array.from({ length: 14 }, (_, i) => band(i % 2 === 0 ? "#CC0001" : "#fff", r(i * (18 / 14)), r(18 / 14 + 0.02))).join("") +
    rect("#010066", 0, 0, 12, 10.3) +
    `<circle cx="4.6" cy="5.2" r="3.2" fill="#FFCC00"/><circle cx="5.7" cy="5.2" r="2.75" fill="#010066"/>` +
    star(8.9, 5.2, 2.3, 1.8, "#FFCC00", 0, 14),
  NL: tricolour("#AE1C28", "#fff", "#21468B"),
  NO:
    rect("#BA0C2F", 0, 0, 24, 18) +
    rect("#fff", 6.55, 0, 4.36, 18) +
    rect("#fff", 0, 3.38, 24, 4.5) +
    rect("#00205B", 7.64, 0, 2.18, 18) +
    rect("#00205B", 0, 4.5, 24, 2.25),
  NZ:
    rect("#012169", 0, 0, 24, 18) +
    CANTON +
    star(20, 14.8, 1.3, 0.55, "#CC142B", 0, 5, "#fff") +
    star(16.6, 6.4, 1.3, 0.55, "#CC142B", 0, 5, "#fff") +
    star(20.2, 3.4, 1.3, 0.55, "#CC142B", 0, 5, "#fff") +
    star(22.6, 9.6, 1.3, 0.55, "#CC142B", 0, 5, "#fff"),
  PE:
    vertical("#D91023", "#fff", "#D91023") +
    rect("#7FB2E5", 9.6, 6.2, 2.4, 1.8) +
    rect("#2E7D32", 12, 6.2, 2.4, 1.8) +
    shape("M9.6,8h4.8v1.8c0,1.4-1.1,2.4-2.4,2.7-1.3-.3-2.4-1.3-2.4-2.7Z", "#D91023") +
    `<path d="M9.6,6.2h4.8v3.6c0,1.4-1.1,2.4-2.4,2.7-1.3-.3-2.4-1.3-2.4-2.7Z" fill="none" stroke="#8A6D3B" stroke-width=".35"/>` +
    `<path d="M8.9,6.4c-.6,1.5-.6,3.4.2,5.1M15.1,6.4c.6,1.5.6,3.4-.2,5.1" stroke="#4E8B31" stroke-width=".45" fill="none"/>`,
  PH:
    halves("#0038A8", "#CE1126") +
    poly("0,0 10,9 0,18", "#fff") +
    `<circle cx="3.8" cy="9" r="1.4" fill="#FCD116"/>` +
    rays(3.8, 9, 1.8, 3, 8, "#FCD116", 0.4) +
    star(1.7, 3, 0.7, 0.3, "#FCD116") +
    star(1.7, 15, 0.7, 0.3, "#FCD116") +
    star(8.6, 9, 0.7, 0.3, "#FCD116", 90),
  PL: halves("#fff", "#DC143C"),
  PT:
    stripe("#046A38", 0, 9.6) +
    stripe("#DA291C", 9.6, 14.4) +
    `<circle cx="9.6" cy="9" r="2.4" fill="none" stroke="#FFE900" stroke-width=".5"/>` +
    `<ellipse cx="9.6" cy="9" rx="1.2" ry="2.4" fill="none" stroke="#FFE900" stroke-width=".4"/>` +
    `<path d="M7,9h5.2" stroke="#FFE900" stroke-width=".4"/>` +
    rect("#DA291C", 8.9, 8.1, 1.4, 1.8) +
    `<rect x="8.9" y="8.1" width="1.4" height="1.8" fill="none" stroke="#fff" stroke-width=".25"/>`,
  RO: vertical("#002B7F", "#FCD116", "#CE1126"),
  RS:
    tricolour("#C6363C", "#0C4076", "#fff") +
    shape("M5.4,5.4h3.6v3.6c0,1.6-1.1,2.8-1.8,3.2-.7-.4-1.8-1.6-1.8-3.2Z", "#C6363C") +
    `<path d="M5.4,5.4h3.6v3.6c0,1.6-1.1,2.8-1.8,3.2-.7-.4-1.8-1.6-1.8-3.2Z" fill="none" stroke="#fff" stroke-width=".3"/>` +
    rect("#fff", 7.05, 5.7, 0.45, 4.2) +
    rect("#fff", 6.0, 7.7, 2.4, 0.45) +
    `<path d="M6.3,6.6a.5.5 0 1 1 0-.9M8.1,6.6a.5.5 0 1 0 0-.9M6.3,9.6a.5.5 0 1 0 0,.9M8.1,9.6a.5.5 0 1 1 0,.9" stroke="#fff" stroke-width=".35" fill="none"/>`,
  RU: tricolour("#fff", "#0039A6", "#D52B1E"),
  SA:
    rect("#006C35", 0, 0, 24, 18) +
    `<path d="M5.2,6.3v1.5M6.2,7.8c.9-.9 1.8-.3 2.6-.7.8-.4 1.5-1 2.4-.5.9.5 1.8-.2 2.7,0 .9.2 1.6.8 2.4.4" stroke="#fff" stroke-width=".7" fill="none" stroke-linecap="round"/>` +
    shape("M5,11.3 18.2,10.9 18.2,11.9 5,11.7Z", "#fff") +
    rect("#fff", 18.2, 10.5, 0.5, 1.8) +
    rect("#fff", 17.4, 11.05, 0.8, 0.7),
  SE: rect("#006AA7", 0, 0, 24, 18) + rect("#FECC02", 6, 0, 3, 18) + rect("#FECC02", 0, 7.2, 24, 3.6),
  SG:
    rect("#fff", 0, 0, 24, 18) +
    band("#EF3340", 0, 9) +
    `<circle cx="5.6" cy="4.5" r="3.6" fill="#fff"/><circle cx="6.9" cy="4.5" r="3.1" fill="#EF3340"/>` +
    [-90, -18, 54, 126, 198]
      .map((deg) => {
        const angle = (deg * Math.PI) / 180;
        return star(r(9.6 + 1.9 * Math.cos(angle)), r(4.5 + 1.9 * Math.sin(angle)), 0.75, 0.3, "#fff");
      })
      .join(""),
  SK:
    tricolour("#fff", "#0B4EA2", "#EE1C25") +
    shape("M4.2,4.6h4.6v4c0,2-1.3,3.4-2.3,4-1-.6-2.3-2-2.3-4Z", "#EE1C25") +
    `<path d="M4.2,4.6h4.6v4c0,2-1.3,3.4-2.3,4-1-.6-2.3-2-2.3-4Z" fill="none" stroke="#fff" stroke-width=".3"/>` +
    rect("#fff", 6.2, 5.3, 0.7, 5) +
    rect("#fff", 5.0, 6.3, 3.1, 0.6) +
    rect("#fff", 4.7, 7.6, 3.7, 0.6) +
    `<circle cx="5.4" cy="9.7" r=".45" fill="#0B4EA2"/><circle cx="6.5" cy="9.5" r=".45" fill="#0B4EA2"/><circle cx="7.7" cy="9.7" r=".45" fill="#0B4EA2"/>`,
  SI:
    tricolour("#fff", "#005DA4", "#ED1C24") +
    shape("M4.6,4h3.8v3.4c0,1.6-1.1,2.6-1.9,3.1-.8-.5-1.9-1.5-1.9-3.1Z", "#005DA4") +
    `<path d="M4.6,4h3.8v3.4c0,1.6-1.1,2.6-1.9,3.1-.8-.5-1.9-1.5-1.9-3.1Z" fill="none" stroke="#fff" stroke-width=".3"/>` +
    poly("5.2,9.2 6.5,7.3 7.8,9.2", "#fff"),
  TH: band("#A51931", 0, 3) + band("#fff", 3, 3) + band("#2D2A4A", 6, 6) + band("#fff", 12, 3) + band("#A51931", 15, 3),
  TR:
    rect("#E30A17", 0, 0, 24, 18) +
    `<circle cx="9.5" cy="9" r="5" fill="#fff"/><circle cx="11.5" cy="9" r="4" fill="#E30A17"/>` +
    star(16.8, 9, 2.3, 0.9, "#fff", -90),
  TW:
    rect("#FE0000", 0, 0, 24, 18) +
    rect("#000097", 0, 0, 12, 9) +
    `<circle cx="6" cy="4.5" r="2.6" fill="#fff"/>` +
    rays(6, 4.5, 2.6, 4.2, 12, "#fff", 0.9),
  UA: halves("#005BBB", "#FFD500"),
  US:
    Array.from({ length: 13 }, (_, i) => band(i % 2 === 0 ? "#B22234" : "#fff", r(i * (18 / 13)), r(18 / 13 + 0.02))).join("") +
    rect("#3C3B6E", 0, 0, 9.6, 9.69) +
    `<path d="${Array.from({ length: 5 }, (_, row) =>
      Array.from({ length: 6 }, (_, col) => `M${r(0.9 + col * 1.56)},${r(1 + row * 1.9)}h.01`).join("")
    ).join("")}" stroke="#fff" stroke-width=".8" stroke-linecap="round"/>`,
  UY:
    Array.from({ length: 9 }, (_, i) => band(i % 2 === 0 ? "#fff" : "#0038A8", i * 2, 2)).join("") +
    rect("#fff", 0, 0, 10, 10) +
    `<circle cx="5" cy="5" r="2" fill="#FCD116"/>` +
    rays(5, 5, 2.2, 3.6, 16, "#FCD116", 0.4),
  VN: rect("#DA251D", 0, 0, 24, 18) + star(12, 9, 5.2, 2.0, "#FFFF00"),
  ZA:
    band("#E03C31", 0, 9) +
    band("#001489", 9, 9) +
    `<path d="M24,9H8L0,0M24,9H8L0,18" stroke="#fff" stroke-width="6.4" fill="none"/>` +
    `<path d="M24,9H8L0,0M24,9H8L0,18" stroke="#007749" stroke-width="4.6" fill="none"/>` +
    poly("0,1.4 6.6,9 0,16.6", "#FFB612") +
    poly("0,3.2 5,9 0,14.8", "#000"),
};

export const FLAG_CODES: readonly string[] = Object.keys(COUNTRY_FLAG_ART);

export function hasFlagArt(code: string | null | undefined): boolean {
  const normalized = normalizeCountryCode(code);
  return normalized !== null && (Object.hasOwn(COUNTRY_FLAG_ART, normalized) || Object.hasOwn(SUPPLEMENTAL_FLAGS, normalized));
}

export type CountryFlagSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASS: Record<CountryFlagSize, string> = {
  xs: "h-3 w-4",
  sm: "h-[15px] w-5",
  md: "h-[18px] w-6",
  lg: "h-6 w-8",
};

const FLAG_CLASS =
  "inline-block shrink-0 overflow-hidden rounded-[2px] ring-1 ring-inset ring-black/40 shadow-[0_0_0_1px_color-mix(in_srgb,var(--chalk)_18%,transparent)] align-[-0.125em]";

export interface CountryFlagProps {
  code?: string | null;
  size?: CountryFlagSize;
  /** Accessible name used when `decorative` is false. Defaults to "<Country> flag". */
  label?: string;
  /** Hidden from assistive tech (default). Pass `false` to expose an `img` role and label. */
  decorative?: boolean;
  /** Tooltip text. Defaults to the country name (or the code). */
  title?: string;
  className?: string;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fallbackBadge(code: string | null, raw: string | null): string {
  if (code) {
    const fontSize = code.length > 2 ? 6.5 : 8;
    return (
      rect("#263042", 0, 0, 24, 18) +
      `<text x="12" y="9" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${fontSize}" font-weight="700" fill="#f3f1ea">${escapeHtml(code)}</text>`
    );
  }
  return (
    rect("#263042", 0, 0, 24, 18) +
    `<circle cx="12" cy="9" r="5.2" fill="none" stroke="#9aa5b6" stroke-width="1"/>` +
    `<ellipse cx="12" cy="9" rx="2.3" ry="5.2" fill="none" stroke="#9aa5b6" stroke-width=".8"/>` +
    `<path d="M6.8,9h10.4M7.6,6.1h8.8M7.6,11.9h8.8" stroke="#9aa5b6" stroke-width=".8" fill="none"/>` +
    (raw ? `<title>${escapeHtml(raw)}</title>` : "")
  );
}

export function CountryFlag({
  code,
  size = "sm",
  label,
  decorative = true,
  title,
  className,
}: CountryFlagProps) {
  const normalized = resolveCountryCode(code);
  const countryName = normalized ? getCountryName(normalized) : null;
  const art = normalized ? COUNTRY_FLAG_ART[normalized] : undefined;
  const accessibleLabel = label ?? (countryName ? `${countryName} flag` : normalized ? `${normalized} flag` : "Unknown country");
  if (!art && normalized && Object.hasOwn(SUPPLEMENTAL_FLAGS,normalized)) {
    return <img width={24} height={18} src={"/images/flags/"+normalized.toLowerCase()+".svg"}
      alt={decorative ? "" : accessibleLabel} title={title} aria-hidden={decorative || undefined}
      loading="lazy" decoding="async" className={twMerge(FLAG_CLASS,SIZE_CLASS[size],className)} />;
  }
  const markup =
    (art ??
      fallbackBadge(
        normalized,
        typeof code === "string" && code.trim() ? code.trim() : null
      )) +
    (title ? `<title>${escapeHtml(title)}</title>` : "");

  return (
    <svg
      viewBox="0 0 24 18"
      width={24}
      height={18}
      focusable="false"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? "true" : undefined}
      aria-label={decorative ? undefined : accessibleLabel}
      className={twMerge(FLAG_CLASS, SIZE_CLASS[size], className)}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
