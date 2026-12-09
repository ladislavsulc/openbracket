/**
 * Inner SVG markup for AoE2 minimap art, drawn inside a `viewBox="0 0 160 100"`.
 * Markup is static and self-contained: no ids, references, or external resources.
 */

const RED = "#d8483c";
const BLUE = "#3f86d8";
const GOLD = "#e8b923";
const STONE = "#b4b9bf";
const SAND = "#e6dfa8";
const SHORE = `stroke="${SAND}" stroke-width=".8"`;
const QUARTER = Math.PI / 2;

const GRID =
  Array.from({ length: 19 }, (_, i) => `M${8 + i * 8} 0v100`).join("") +
  Array.from({ length: 12 }, (_, i) => `M0 ${4 + i * 8}h160`);

const bg = (ground: string) =>
  `<rect width="160" height="100" fill="#0b0e13"/><path d="${GRID}" stroke="#fff" stroke-opacity=".05" stroke-width=".5"/><polygon points="80,8 148,50 80,92 12,50" fill="${ground}" stroke="#3a4250" stroke-width="1"/>`;

/** Ground-level diamond: an axis-aligned square as seen on the iso grid. */
const dia = (cx: number, cy: number, r: number, fill: string, extra = "") =>
  `<polygon points="${cx},${+(cy - r * 0.62).toFixed(1)} ${cx + r},${cy} ${cx},${+(cy + r * 0.62).toFixed(1)} ${cx - r},${cy}" fill="${fill}" ${extra}/>`;

/** Squashed ellipse, the isometric projection of a circle on the ground. */
const oval = (cx: number, cy: number, rx: number, fill: string, extra = "") =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${+(rx * 0.62).toFixed(1)}" fill="${fill}" ${extra}/>`;

const tree = (x: number, y: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="3" ry="2.4" fill="#173d1f"/><ellipse cx="${x - 1}" cy="${y - 0.8}" rx="1.7" ry="1.3" fill="#2f7a3a"/>`;

/** Trees scattered on a sunflower spiral; anything off the battlefield is dropped. */
const grove = (cx: number, cy: number, rx: number, ry: number, n: number, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + turn;
    const d = Math.sqrt((i + 0.5) / n);
    const x = +(cx + Math.cos(a) * rx * d).toFixed(1);
    const y = +(cy + Math.sin(a) * ry * d).toFixed(1);
    return Math.abs(x - 80) / 64 + Math.abs(y - 50) / 39 < 1 ? tree(x, y) : "";
  }).join("");

/** Trees lined along an elliptical arc, e.g. a horseshoe woodline. */
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / (n - 1);
    return tree(+(cx + Math.cos(a) * rx).toFixed(1), +(cy + Math.sin(a) * ry).toFixed(1));
  }).join("");

const water = (cx: number, cy: number, rx: number) =>
  oval(cx, cy, rx, "#1f4e8c", SHORE) + oval(cx, cy, rx * 0.55, "#2f66b3");

const gold = (x: number, y: number, r = 3.5) => oval(x, y, r, GOLD, 'stroke="#f8e48a" stroke-width=".8"');
const stone = (x: number, y: number) => oval(x, y, 3, STONE, 'stroke="#dde2e8" stroke-width=".8"');

/** Wall or palisade along a closed/open polyline given as flat x,y pairs. */
const wall = (pts: number[], color = STONE) =>
  ["#4a4f57", color]
    .map((c, i) => `<polyline points="${pts.join(" ")}" fill="none" stroke="${c}" stroke-width="${i ? 1.4 : 2.6}" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join("");

/** Raised land: a polygon with a bright top edge. */
const ridge = (pts: number[], fill: string, top: string) =>
  `<polygon points="${pts.join(" ")}" fill="${fill}" stroke="${top}" stroke-width="1.2" stroke-linejoin="round"/>`;

/** Flat-topped hill: a drop shadow plus the lit top face. */
const plateau = (cx: number, cy: number, r: number, fill: string) =>
  dia(cx, cy + 3, r, "#000", 'opacity=".28"') + dia(cx, cy, r, fill, 'stroke="#fff" stroke-opacity=".3" stroke-width=".8"');

/** Building seen isometrically: two wall faces plus a roof in the player colour. */
const tc = (x: number, y: number, c: string, s = 1) => {
  const w = 5 * s;
  const h = 4 * s;
  const d = 3 * s;
  return `<polygon points="${x - w},${y - h} ${x},${y - d} ${x},${y + d} ${x - w},${y}" fill="#7a5a33"/><polygon points="${x + w},${y - h} ${x},${y - d} ${x},${y + d} ${x + w},${y}" fill="#a07c48"/>${dia(x, y - h, w, c)}`;
};

const bases = (a: [number, number], b: [number, number]) => tc(a[0], a[1], RED) + tc(b[0], b[1], BLUE);

const dots = (fill: string, r: number, ...pts: [number, number][]) =>
  pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join("");

const towers = (...pts: [number, number][]) =>
  pts.map(([x, y]) => `<rect x="${x - 1.5}" y="${y - 3.5}" width="3" height="4.5" fill="#c4c9cf" stroke="#5a6068" stroke-width=".5"/>`).join("");

export const AOE2_MAP_ART: Readonly<Record<string, string>> = {
  arabia: `${bg("#cfae63")}${oval(70, 62, 10, "#dcbd74")}${oval(92, 38, 10, "#dcbd74")}${oval(80, 50, 7, "#b8945a")}${grove(30, 36, 8, 5, 6)}${grove(130, 64, 8, 5, 6)}${grove(64, 22, 9, 4, 6)}${grove(96, 78, 9, 4, 6)}${gold(58, 42)}${gold(102, 58)}${stone(56, 60)}${stone(104, 40)}${bases([44, 50], [116, 50])}`,

  arena: `${bg("#bfa862")}${oval(80, 50, 14, "#aaa55c")}${wall([44, 39, 58, 50, 44, 61, 30, 50, 44, 39])}${wall([116, 39, 130, 50, 116, 61, 102, 50, 116, 39])}${bases([44, 50], [116, 50])}${dia(80, 50, 3, "#f0e6c8", 'stroke="#c9a23a" stroke-width=".8"')}${grove(70, 26, 8, 4, 5)}${grove(90, 74, 8, 4, 5)}`,

  acropolis: `${bg("#8fa557")}${plateau(44, 50, 15, "#c9b89a")}${plateau(116, 50, 15, "#c9b89a")}${bases([44, 50], [116, 50])}${stone(52, 44)}${stone(108, 56)}${gold(50, 66)}${gold(110, 34)}${gold(80, 40)}${grove(80, 66, 10, 4, 6)}`,

  "african-clearing": `${bg("#c98f45")}${oval(62, 62, 10, "#a89a48")}${oval(98, 38, 10, "#a89a48")}${water(62, 62, 7)}${water(98, 38, 7)}${water(76, 30, 4)}${water(104, 66, 4)}${water(128, 56, 3.5)}${water(34, 42, 3.5)}${grove(70, 70, 8, 4, 5)}${grove(90, 30, 8, 4, 5)}${dots("#e8d2a8", 1.2, [38, 44], [40, 48], [42, 52])}${dots("#a8c8f0", 1.2, [118, 44], [120, 48], [122, 52])}`,

  "arabian-desert": `${bg("#e0c78e")}<path d="M40 60q12-6 24 0M96 40q12-6 24 0M62 28q10-5 20 0M78 72q10-5 20 0" fill="none" stroke="#f1deb0" stroke-width="1.6" stroke-linecap="round"/>${grove(48, 66, 9, 3, 5)}${grove(112, 34, 9, 3, 5)}${gold(60, 46)}${gold(100, 54)}${stone(80, 50)}${bases([44, 50], [116, 50])}`,

  "black-forest": `${bg("#2b5230")}${grove(80, 50, 62, 38, 170, 0.3)}<path d="M24 50H136M80 14V86" stroke="#8a7444" stroke-width="7" fill="none" stroke-linecap="round"/>${dia(44, 50, 10, "#6f8a3c")}${dia(116, 50, 10, "#6f8a3c")}${gold(80, 58)}${stone(80, 42)}${bases([44, 50], [116, 50])}`,

  enclosed: `${bg("#8fae5a")}${arc(44, 50, 13, 9, QUARTER, 3 * QUARTER, 13)}${arc(116, 50, 13, 9, -QUARTER, QUARTER, 13)}${bases([44, 50], [116, 50])}${gold(80, 50, 5)}${gold(58, 42)}${gold(102, 58)}${dia(80, 62, 2.5, "#f0e6c8", 'stroke="#c9a23a" stroke-width=".8"')}${grove(80, 28, 10, 5, 6)}${grove(80, 72, 10, 5, 6)}`,

  fortress: `${bg("#b9a86a")}${wall([42, 38, 66, 50, 42, 62, 18, 50, 42, 38])}${wall([118, 38, 142, 50, 118, 62, 94, 50, 118, 38])}${towers([42, 38], [66, 50], [42, 62], [18, 50], [118, 38], [142, 50], [118, 62], [94, 50])}${tc(32, 50, RED, 1.3)}${tc(128, 50, BLUE, 1.3)}${bases([50, 54], [110, 46])}${gold(80, 50)}${stone(80, 60)}`,

  "four-lakes": `${bg("#7fae4e")}${oval(80, 50, 13, "#93c25a")}${water(44, 38, 10)}${water(116, 38, 10)}${water(44, 62, 10)}${water(116, 62, 10)}${bases([66, 52], [94, 48])}${gold(56, 56)}${gold(104, 44)}${grove(80, 26, 8, 4, 5)}${grove(80, 74, 8, 4, 5)}`,

  "gold-rush": `${bg("#cbb06a")}${plateau(80, 50, 17, "#b9a26a")}${gold(80, 50, 11)}${gold(58, 44, 2.5)}${gold(102, 56, 2.5)}${bases([40, 50], [120, 50])}${grove(60, 70, 8, 4, 5)}${grove(100, 30, 8, 4, 5)}${stone(70, 34)}${stone(90, 66)}`,

  hideout: `${bg("#8ca657")}${grove(62, 36, 12, 5, 10)}${grove(62, 64, 12, 5, 10)}${grove(98, 36, 12, 5, 10)}${grove(98, 64, 12, 5, 10)}${wall([56, 46, 44, 40, 32, 50, 44, 60, 56, 54], "#a06a32")}${wall([104, 46, 116, 40, 128, 50, 116, 60, 104, 54], "#a06a32")}${bases([44, 50], [116, 50])}${gold(58, 58)}${gold(102, 42)}${stone(60, 40)}${stone(100, 60)}${gold(80, 50)}`,

  lombardia: `${bg("#93b35a")}${oval(80, 50, 26, "none", 'stroke="#c4da8c" stroke-width="1.4"')}${oval(70, 44, 20, "none", 'stroke="#c4da8c" stroke-width="1.4"')}${oval(90, 56, 14, "none", 'stroke="#c4da8c" stroke-width="1.4"')}${oval(60, 60, 8, "none", 'stroke="#c4da8c" stroke-width="1.4"')}${oval(100, 40, 8, "none", 'stroke="#c4da8c" stroke-width="1.4"')}${bases([66, 56], [94, 44])}${gold(58, 50)}${gold(102, 50)}${stone(72, 46)}${stone(88, 54)}${grove(80, 70, 9, 4, 5)}${grove(80, 30, 9, 4, 5)}`,

  mediterranean: `${bg("#a3b85e")}${oval(80, 50, 36, "#1f4e8c", `stroke="${SAND}" stroke-width="1"`)}${oval(80, 50, 22, "#2f66b3")}<path d="M66 44q6-3 12 0M84 58q6-3 12 0M74 62q5-3 10 0" stroke="#3b78c9" fill="none" stroke-width=".8" stroke-linecap="round"/>${ridge([54, 28, 62, 30, 62, 70, 54, 72], "#a3b85e", SAND)}${ridge([98, 30, 106, 28, 106, 72, 98, 70], "#a3b85e", SAND)}${bases([80, 24], [80, 76])}${gold(60, 30)}${gold(100, 70)}${grove(104, 30, 8, 4, 5)}${grove(56, 70, 8, 4, 5)}`,

  migration: `${bg("#1f4e8c")}<path d="M34 40q6-3 12 0M118 38q6-3 12 0M62 76q6-3 12 0M96 20q6-3 12 0M44 64q6-3 12 0M118 64q6-3 12 0" stroke="#3b78c9" fill="none" stroke-width=".8" stroke-linecap="round"/>${dia(34, 50, 9, "#8fae5a", SHORE)}${dia(126, 50, 9, "#8fae5a", SHORE)}${dia(80, 22, 5, "#8fae5a", SHORE)}${dia(80, 78, 5, "#8fae5a", SHORE)}${dia(80, 50, 30, "#8aa858", SHORE)}${grove(66, 56, 9, 5, 8)}${grove(94, 44, 9, 5, 8)}${gold(88, 58)}${stone(70, 42)}${bases([34, 50], [126, 50])}`,

  rampart: `${bg("#a8a862")}${ridge([48, 34, 76, 44, 72, 50, 42, 40], "#8f8a52", "#d2c884")}${ridge([112, 66, 84, 56, 88, 50, 118, 60], "#8f8a52", "#d2c884")}${ridge([112, 34, 84, 44, 88, 50, 118, 40], "#8f8a52", "#d2c884")}${ridge([48, 66, 76, 56, 72, 50, 42, 60], "#8f8a52", "#d2c884")}${gold(80, 50)}${stone(80, 58)}${bases([40, 50], [120, 50])}${grove(40, 30, 7, 4, 5)}${grove(120, 70, 7, 4, 5)}`,

  steppe: `${bg("#c9c27a")}${oval(64, 42, 12, "#d6cf88")}${oval(96, 58, 12, "#d6cf88")}${dots("#8a5a2a", 1.5, [60, 50], [64, 54], [68, 48], [96, 42], [100, 46], [88, 60])}${dots("#e8d2a8", 1.2, [40, 44], [42, 48], [44, 52])}${dots("#a8c8f0", 1.2, [118, 44], [116, 48], [118, 52])}${grove(70, 70, 6, 3, 3)}${grove(90, 30, 6, 3, 3)}${gold(56, 60)}${gold(104, 40)}`,

  "vitkov-ridge": `${bg("#8fa858")}${ridge([56, 33, 104, 61, 100, 68, 52, 40], "#5f7438", "#5f7438")}${ridge([56, 30, 104, 58, 100, 66, 52, 38], "#7d9448", "#e0a83a")}<path d="M60 36l44 24" stroke="#f2c14e" stroke-width="1" stroke-linecap="round" stroke-opacity=".7"/>${bases([104, 36], [56, 64])}${gold(44, 50)}${gold(116, 50)}${stone(80, 26)}${stone(80, 74)}${grove(40, 36, 7, 4, 5)}${grove(120, 64, 7, 4, 5)}`,
};
