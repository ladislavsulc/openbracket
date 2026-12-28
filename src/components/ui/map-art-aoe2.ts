import { maps, type terrains } from "@/lib/aoe2/maps";
import { slugifyName } from "@/lib/aoe2/identity";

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

// A location marker on an original world diagram keeps geographic maps
// recognizable without implying exact terrain or in-game spawn positions.
const regions: Record<string,[number,number]> = {
  Amazon:[-62,-5], Antarctica:[0,-80], "Aral Sea":[60,45], Australia:[134,-25],
  "Black Sea":[34,43], Bohemia:[15,50], Britain:[-3,54], Byzantium:[29,41],
  Caucasus:[45,42], "Central America":[-88,15], China:[105,35], France:[2,46],
  "Horn of Africa":[46,7], Iberia:[-4,40], India:[79,21], Indochina:[105,16],
  Indonesia:[116,-4], Italy:[13,42], Madagascar:[47,-20], Manchuria:[125,44],
  Mideast:[43,28], "Norse Lands":[17,64], Philippines:[122,12],
  "Sea of Japan":[135,40], Siberia:[98,63], "Strait of Malacca":[100,4],
  Texas:[-99,31], "West Africa":[-6,10],
};
function locationArt(name:string) {
  const pos = regions[name];
  const x = pos ? 80+pos[0]*.279 : 80;
  const y = pos ? 50-pos[1]*.288 : 50;
  return bg("#12364b") +
    '<ellipse cx="80" cy="50" rx="52" ry="29" fill="#195373" stroke="#709fbd" stroke-width=".6"/>' +
    '<path d="M28 50h104M36 35h88M36 65h88M80 21v58M80 21c-38 0-38 58 0 58M80 21c38 0 38 58 0 58" fill="none" stroke="#73a6c8" stroke-width=".35"/>' +
    '<path fill="#8bb27e" stroke="#bfd498" stroke-width=".4" d="M35 42l6-9 13-2 7 3-6 7-5 2-1 5-6-4-1-5zM47 44l6 5 5 1 7 4-5 7-4 9-2-9-4-6 1-4zM60 29l8-2 4 2-6 6zM77 40l4-6 8-2 5 2 15-3 13 5-3 4-5-1-4 6-3 2-2 5-4-6-3 4-5-7-5 1-4-4zM77 41l8 1 5 6-4 4 1 4-4 6-3-7v-5l-6-1-1-4zM108 60l3-6 6-1 4 6-3 3-4-2zM69 72l18 1 9-2-5 4-18 1z"/>' +
    (pos ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#342918" stroke="#ffcd69" stroke-width="1"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="#ffcd69"/>` : "");
}

// Schematic previews of the main terrain feature. The real layout changes
// with map seed, game version, settings and tournament map pack.
function sketch(name: string, layout: keyof typeof terrains) {
  if (layout === "world") return locationArt(name);
  const seed = Array.from(name).reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 0);
  const offset = (seed % 15) - 7;
  const land = ["#9da85b", "#afad63", "#a9b871", "#92ac63"][seed % 4];
  const shore = "#2876ac";
  const waterStart = layout === "coast" || layout === "islands";
  const sand = name === "Atacama" || name === "Haboob";
  const snow = name === "Scandinavia" || name === "Alpine Lakes" || name === "Ghost Lake";
  const field = sand ? "#d5ad68" : snow ? "#b9c9b8" : land;
  let art = bg(waterStart ? shore : field);
  switch (layout) {
    case "special": {
      if (/Island|Archipelago/.test(name))
        art = bg(shore) + dia(52, 48, 23, field, SHORE) + dia(108, 52, 24, field, SHORE)
          + dia(80, 31 + offset, 11, field, SHORE) + dia(80, 67 + offset, 10, field, SHORE);
      else if (/River|Stream|Water|Yin|Eye/.test(name))
        art += oval(80, 50, 29, shore) + oval(80, 50, 19, field) + water(80+offset, 50, 6);
      else if (/Forest|Jungle/.test(name))
        art += grove(80, 35, 29, 13, 30, seed) + grove(80, 65, 29, 13, 30, seed+1);
      else if (/Front|Stones|Canyons|Line/.test(name))
        art += plateau(80, 32, 13, "#aca278") + plateau(80, 68, 13, "#aca278") + stone(80, 50);
      else art += oval(80, 50, 21+offset, "#c4bb77") + towers([79+offset, 38], [81-offset, 62]);
      break;
    }
    case "coast":
      art += dia(80, 50, name === "Socotra" ? 41 : 53, field, SHORE);
      break;
    case "islands":
      art += dia(48, 50 + offset, 21, field, SHORE) + dia(112, 50 - offset, 21, field, SHORE)
        + dia(80, 28, 10 + offset, field, SHORE) + dia(80, 72, 10 - offset, field, SHORE);
      if (name === "Bog Islands") art += ridge([65, 50, 80, 45, 98, 50, 80, 55], "#76a6a0", SAND);
      break;
    case "river":
      art += ridge([75, 12, 72 + offset, 35, 83 + offset, 50, 72, 70, 78, 89, 84, 88, 81, 70, 90 + offset, 50, 81 + offset, 35, 83, 12], shore, SAND);
      art += wall([67 + offset, 35, 87 + offset, 35], "#bf9f73");
      break;
    case "forest":
      art += grove(80, 49, name === "Michi" ? 13 : 26, name === "Michi" ? 38 : 22, 38, seed);
      if (name === "Amazon Tunnels") art += wall([58, 52, 81, 49, 102, 52], "#d9b970");
      if (name === "Oasis") art += water(80, 50, 12);
      break;
    case "lake":
      art += name === "Ghost Lake" ? oval(80, 50, 23, "#b2e2f2") :
        name === "Alpine Lakes" || name === "Kawasan" ? water(68, 32, 13) + water(96, 65, 10) : water(80, 50, 22 + offset);
      if (name === "Golden Swamp") art += gold(80, 50, 6);
      break;
    case "ridge":
      art += name === "Golden Pit" || name === "Valley" ? oval(80, 50, 21, "#7a7a4e") :
        plateau(80, 50, 26 + offset, "#c8b681");
      if (name === "Golden Pit") art += gold(80, 48, 6) + gold(70, 54) + gold(90, 54);
      if (name === "Hill Fort") art += wall([34, 50, 48, 39, 62, 50, 48, 61, 34, 50]) + wall([98, 50, 112, 39, 126, 50, 112, 61, 98, 50]);
      break;
    case "random":
      art += plateau(65, 39, 17, "#d0b672") + water(86, 62, 18) + grove(94, 34, 9, 6, 8);
      break;
    case "nomad":
      if (name !== "Land Nomad") art += water(76, 25, 16) + water(96, 70, 10);
      break;
    case "open":
      art += name === "Atacama" ? grove(80, 50, 20, 14, 24) : oval(80, 50, 17 + offset, "#c3ae66");
      break;
  }
  art += grove(53, 42 + offset, 8, 4, 5, seed) + grove(107, 58 - offset, 8, 4, 5, seed)
    + gold(53, 55 + offset, 3) + gold(107, 45 - offset, 3);
  if (layout === "nomad") return art + dots(RED, 2, [52, 51], [88, 62], [65, 35]) + dots(BLUE, 2, [102, 34], [62, 67], [94, 51]);
  if (name === "Budapest") art += bases([62, 65], [98, 35]);
  const inset = name === "Socotra" || name === "Border Dispute" ? 15 : 0;
  return art + bases([48 + inset, 50 + offset], [112 - inset, 50 - offset]);
}


export const AOE2_MAP_ART: Readonly<Record<string, string>> = {
  ...Object.fromEntries(maps.map(([name, layout]) => [slugifyName(name), sketch(name, layout)])),

  basmo: bg("#8ca657") + plateau(80, 50, 19, "#75904b") + grove(80, 49, 13, 7, 9)
    + dia(61, 65, 15, "#beaf76", SHORE) + dia(99, 35, 15, "#beaf76", SHORE)
    + dia(54, 39, 12, "#537d42", SHORE) + dia(106, 61, 12, "#537d42", SHORE)
    + stone(54, 39) + stone(106, 61) + bases([61, 65], [99, 35]),

  "double-meadow": bg("#98b65e") + water(80, 50, 12)
    + dots("#fff4d8", 1, [74, 50], [77, 47], [80, 50], [83, 53], [86, 50])
    + grove(81, 26, 13, 6, 9) + grove(79, 74, 13, 6, 9)
    + bases([59, 39], [101, 61]) + bases([46, 51], [114, 49]),

  drumlin: bg("#427342") + oval(80, 50, 47, "#6aacca", SHORE) + oval(80, 50, 43, "#8fa957", SHORE)
    + grove(42, 42, 7, 4, 6) + grove(118, 58, 7, 4, 6)
    + oval(74, 39, 13, "#c8ac72", SHORE) + oval(86, 61, 13, "#c8ac72", SHORE)
    + bases([74, 39], [86, 61]),

  "le-grand-fosse": bg("#85a257") + grove(48, 48, 9, 6, 6) + grove(112, 52, 9, 6, 6)
    + dia(72, 45, 15, "#bcaf78", SHORE) + dia(88, 55, 15, "#bcaf78", SHORE)
    + wall([65, 59, 95, 41], "#75b5d5") + bases([88, 56], [72, 44])
    + towers([80, 20], [80, 81], [30, 50], [130, 50]),

  mauerfall: bg("#91ad61") + ridge([46, 70, 111, 28, 114, 30, 49, 72], "#d2ad79", SAND)
    + wall([49, 70, 72, 55]) + wall([88, 45, 111, 30]) + stone(62, 59) + stone(98, 41)
    + grove(79, 27, 8, 4, 6) + grove(81, 73, 8, 4, 6) + bases([106, 55], [54, 45]),

  shorelines: bg("#89a659") + ridge([28, 41, 69, 16, 117, 55, 93, 70, 57, 52, 39, 52], "#306fa9", SAND)
    + dia(86, 51, 22, "#92b565", SHORE) + grove(87, 52, 11, 6, 6) + stone(79, 48)
    + dots("#add6e5", 1, [48, 38], [55, 44], [63, 30], [65, 39]) + bases([105, 38], [61, 68]),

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
