/**
 * Dark tactical radar schematics (inner SVG for viewBox 160×100) for CS2,
 * VALORANT, and Dota 2 maps. Static markup only: safe to inline anywhere.
 */

const INK = "#0b0e13";
const AMBER = "#e5a93b";
const ICE = "#38bdf8";
const ROSE = "#ff5b69";
const FROST = "#e2e8f0";

const grid = (step: number) =>
  Array.from({ length: 160 / step - 1 }, (_, i) => `M${(i + 1) * step} 0v100`).join("") +
  Array.from({ length: 100 / step - 1 }, (_, i) => `M0 ${(i + 1) * step}h160`).join("");

const radarBg = () =>
  `<rect width="160" height="100" fill="${INK}"/>` +
  `<path d="${grid(20)}" stroke="#1c2431" stroke-width=".6"/>` +
  `<rect x=".5" y=".5" width="159" height="99" fill="none" stroke="#2b3648" stroke-width="1"/>`;

const lane = (d: string, color = ICE, width = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${Math.round(width * 3)}" stroke-linecap="round" stroke-linejoin="round" opacity=".16"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const dash = (d: string, color = ICE, width = 1.2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="2.5 2.5" stroke-linecap="round"/>`;

const block = (d: string, color = AMBER, opacity = 0.18) =>
  `<path d="${d}" fill="${color}" fill-opacity="${opacity}" stroke="${color}" stroke-width=".8" stroke-opacity=".6"/>`;

const site = (x: number, y: number, label: string, color = AMBER) =>
  `<circle cx="${x}" cy="${y}" r="6" fill="${color}"/>` +
  `<text x="${x}" y="${y + 2.6}" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.5" font-weight="700" fill="${INK}">${label}</text>`;

const dot = (x: number, y: number, color: string, r = 2.5) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${INK}" stroke-width="1"/>`;

const ring = (x: number, y: number, r = 6, color = ICE) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="${color}" stroke-width="1.4" stroke-dasharray="4 2.6"/>`;

const tpArc = (d: string, color = ICE) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" opacity=".22"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.2" stroke-dasharray="3 2.5" stroke-linecap="round"/>`;

const river = (d: string, width = 9) =>
  `<path d="${d}" fill="none" stroke="#0e2a4a" stroke-width="${width}" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="${ICE}" stroke-width="1" stroke-dasharray="6 4" opacity=".5"/>`;

const spawn = (color = AMBER) => block("M70 82h20v10", color);

export const TACTICAL_MAP_ART: Readonly<Record<string, string>> = {
  // ─── Counter-Strike 2 ───
  ancient:
    radarBg() + lane("M124 50H66") + lane("M84 50H46V30") + lane("M100 50v32H58") + dash("M118 58v22H62") +
    ring(70, 50) + block("M126 42h20v16") + site(46, 20, "A") + site(46, 82, "B", ICE),
  anubis:
    radarBg() + lane("M72 84C56 84 50 70 50 56V36") + lane("M80 84V44") + lane("M88 84h30V40") + dash("M80 56h38") +
    river("M18 40c10-6 16 6 26 0s16 6 26 0 16 6 26 0 16 6 26 0 16 6 26 0", 3.5) + spawn() + site(50, 22, "A") +
    site(118, 28, "B", ICE),
  dust2:
    radarBg() + lane("M72 82h-16v-30l-14-14v-14") + lane("M56 56h28") + lane("M84 82V26") + lane("M84 46h20l14-18") +
    lane("M100 84h34V22") + block("M74 82h22v10") + site(128, 20, "A") + site(42, 16, "B", ICE),
  inferno:
    radarBg() + lane("M68 84C46 84 36 70 36 52V30") + lane("M80 84V30") + lane("M92 84h30V36") + lane("M86 62h14v-14", ICE, 1.2) +
    spawn() + site(124, 22, "A") + site(36, 20, "B", ICE),
  mirage:
    radarBg() + lane("M80 82V22") + lane("M82 60h26l12-14v-16") + lane("M94 84h26V46") + lane("M68 84H30V30") +
    dash("M80 48h-18v-12h-26") + dash("M84 52h24v8") + spawn() + site(120, 22, "A") + site(30, 19, "B", ICE),
  nuke:
    radarBg() + lane("M116 76H98V36l8-10") + lane("M106 26h14v22") + lane("M98 44H40V24") + lane("M98 62H46v16") +
    dash("M116 84H60") + dash("M98 70h-14v12") + block("M116 70h24v14") + block("M34 14h12v8", ICE) + site(116, 18, "A") +
    site(36, 80, "B", ICE),
  overpass:
    radarBg() + lane("M56 86H30v-34") + lane("M80 86h44V44") + lane("M60 70h36V56") + lane("M100 84c-2-16-18-12-16-28") +
    river("M130 54h20", 4) + block("M30 14h20v12", ICE) + block("M56 82h24v10") + site(30, 44, "A") + site(124, 32, "B", ICE),
  train:
    radarBg() + lane("M26 46h66l24-20") + lane("M26 54h60v22h30") + lane("M50 54v26h36") + dash("M100 41v35") +
    block("M12 40h14v20") + block("M58 38h18v5", ICE) + site(126, 18, "A") + site(126, 76, "B", ICE),
  // ─── VALORANT ───
  abyss:
    radarBg() + lane("M70 84H44V40") + lane("M90 84h28V40") + lane("M80 84V46") + dash("M80 64H44") + dash("M80 56h38") +
    dash("M8 24V8h28M124 8h28v24M8 76v16h28M124 92h28V76", ROSE, 1.5) + spawn() + site(44, 26, "A") + site(118, 26, "B", ICE),
  ascent:
    radarBg() + lane("M68 84H34V44") + lane("M92 84h32V44") + lane("M80 84V38") + lane("M30 50h8", ICE, 2.5) +
    lane("M120 50h8", ICE, 2.5) + dash("M72 50H50v-6") + dash("M88 46h16") + block("M70 50h20v8", ICE) +
    spawn() + site(124, 30, "A") + site(34, 30, "B", ICE),
  bind:
    radarBg() + lane("M72 84H44V52") + lane("M88 84h30V52") + tpArc("M50 34C66 14 96 14 112 34") + tpArc("M112 46C96 66 66 66 50 46") +
    block("M30 56h10v10", ICE) + block("M122 56h10v10", ICE) + spawn() + site(44, 40, "A") + site(118, 40, "B", ICE),
  corrode:
    radarBg() + lane("M66 84C50 84 44 72 44 58V36") + lane("M94 84h26V36") + lane("M80 84V30") + lane("M80 50H44", ICE, 1.2) +
    lane("M80 58h40", ICE, 1.2) + block("M62 38h12v12", ICE) + block("M88 64h14v10", ICE) + spawn() + site(44, 22, "A") +
    site(120, 22, "B", ICE),
  haven:
    radarBg() + lane("M66 84H30V32") + lane("M80 84V30") + lane("M94 84h36V32") + dash("M84 66h20v12") +
    block("M70 52h20v10", ICE) + spawn() + site(30, 20, "A") + site(80, 18, "B", ICE) + site(130, 20, "C", FROST),
  lotus:
    radarBg() + lane("M62 84H34V34") + lane("M66 84L100 48V36") + lane("M72 86h48") + dash("M40 44h28") +
    ring(34, 58) + ring(84, 65) + ring(104, 86, 6, AMBER) + block("M64 82h16v10") + site(34, 22, "A") + site(100, 24, "B", ICE) +
    site(130, 84, "C", FROST),
  pearl:
    radarBg() + lane("M70 84H38V36") + lane("M90 84h30V36") + lane("M80 84V40") + lane("M84 56h36v-10", ICE, 1.2) +
    block("M70 46h16v8", ICE) + spawn() + site(120, 22, "A") + site(38, 22, "B", ICE),
  split:
    radarBg() + lane("M92 84h28V44", ROSE) + lane("M68 84H40V44", ROSE) + lane("M80 84V38") + dash("M84 64h36") +
    dash("M76 60H40") + block("M70 54h20v8", ICE) + block("M32 50h10v6", ROSE) + spawn(ROSE) + site(120, 30, "A", ROSE) +
    site(40, 30, "B", ROSE),
  // ─── Dota 2 ───
  "captains-mode":
    radarBg() + `<rect x="32" y="2" width="96" height="96" fill="#070a0f" stroke="#243044" stroke-width="1"/>` +
    lane("M46 86V16h70", ICE, 1.2) + lane("M46 86h70V16", ICE, 1.2) + lane("M46 86L116 16", ICE, 1.2) +
    river("M46 18L114 86", 8) + ring(64, 30, 6, AMBER) + dot(64, 30, AMBER, 3) + dot(46, 64, "#34d399") +
    dot(60, 72, "#34d399") + dot(64, 86, "#34d399") + dot(96, 16, "#f43f5e") + dot(102, 30, "#f43f5e") +
    dot(116, 38, "#f43f5e") + dot(46, 86, "#34d399", 4.5) + dot(116, 16, "#f43f5e", 4.5),
};
