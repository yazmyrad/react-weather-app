// @ts-nocheck
/* eslint-disable */
/**
 * WeatherScene - a cosy lofi cabin that reacts to the weather. No dependencies.
 *
 *   <WeatherScene
 *     temp={-3} humidity={80} windSpeed={5}     // °C, %, m/s
 *     description="light snow"                  // text from your backend
 *     isNight                                   // or icon / dt+sunrise+sunset / timeOfDay
 *   />
 *
 * Everything is painted procedurally on a <canvas>: layered sky, aurora, clouds,
 * mountains, forest, a log cabin with glowing windows, then weather on top
 * (rain, snow, fog, wind, thunderstorms). The canvas fills its parent, so give
 * the parent a size, e.g. style={{ width: 360, aspectRatio: "9 / 16" }}.
 */
import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
 
// === ENGINE START ===========================================================
 
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
 
function hexRgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mulC = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const satC = (c, k) => { const g = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114; return [g + (c[0] - g) * k, g + (c[1] - g) * k, g + (c[2] - g) * k]; };
 
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash1(i, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise1(x, s) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash1(i, s), hash1(i + 1, s), u);
}
const fbm1 = (x, s) => noise1(x, s) * 0.6 + noise1(x * 2.3, s + 7) * 0.3 + noise1(x * 5.1, s + 13) * 0.1;
const ridged = (x, s) => { const n = fbm1(x, s); return 1 - Math.abs(n * 2 - 1); };
 
// ---------------------------------------------------------------------------
// 1. Backend fields -> scene recipe
// ---------------------------------------------------------------------------
 
export const CONDITIONS = ["clear", "clouds", "rain", "drizzle", "storm", "snow", "fog"];
 
/**
 * { description, temp, humidity, windSpeed } -> what to draw.
 * Understands OpenWeather-style English descriptions and common Russian ones.
 * Pass `condition` (one of CONDITIONS) to skip the text matching.
 */
export function resolveCondition({ description = "", temp = 10, humidity = 50, windSpeed = 0, condition } = {}) {
  const d = String(description).toLowerCase();
  const has = (...w) => w.some((x) => d.includes(x));
  let type = "clear", cover = 0, dust = false;
  if (has("thunder", "storm", "lightning", "гроз")) type = "storm";
  else if (has("snow", "sleet", "blizzard", "flurr", "снег", "метел")) type = "snow";
  else if (has("drizzle", "морос")) type = "drizzle";
  else if (has("rain", "shower", "дожд", "ливень", "ливн")) type = "rain";
  else if (has("dust", "sand", "пыль", "песч")) { type = "fog"; dust = true; }
  else if (has("fog", "mist", "haze", "smoke", "туман", "дымк", "мгла")) type = "fog";
  else if (has("overcast", "пасмурн")) { type = "clouds"; cover = 0.92; }
  else if (has("broken", "mostly cloudy")) { type = "clouds"; cover = 0.7; }
  else if (has("scattered", "partly", "перемен")) { type = "clouds"; cover = 0.45; }
  else if (has("few", "малооблач")) { type = "clouds"; cover = 0.25; }
  else if (has("cloud", "облач")) { type = "clouds"; cover = 0.6; }
  if (condition && CONDITIONS.includes(condition)) { if (condition !== type) cover = 0; type = condition; }
 
  let intensity = 0.6;
  if (has("light", "slight", "небольш", "легк", "слаб")) intensity = 0.3;
  if (has("heavy", "extreme", "violent", "torrential", "сильн", "ливень")) intensity = 1;
  if (type === "storm") intensity = Math.max(intensity, 0.85);
  if (!cover) cover = { clear: 0, clouds: 0.6, drizzle: 0.8, rain: 0.78 + 0.18 * intensity, storm: 1, snow: 0.8, fog: 0.5 }[type];
 
  const wind = Math.max(0, Number(windSpeed) || 0);
  return {
    type, intensity, cover, dust, wind,
    temp: Number(temp), humidity: Number(humidity),
    windy: wind >= 7,
    mist: Number(humidity) >= 92 && (type === "clear" || type === "clouds"),
    wet: type === "rain" || type === "drizzle" || type === "storm",
  };
}
 
/**
 * 0 = full day, 0.5 = twilight, 1 = night (smooth, so dusk and dawn look right).
 * Uses, in order: timeOfDay ("day" | "dusk" | "night"), isNight, icon ("10n"),
 * dt + sunrise + sunset (unix seconds, like OpenWeather), then the device clock.
 */
export function resolveTime({ timeOfDay, isNight, icon, dt, sunrise, sunset } = {}) {
  if (timeOfDay === "day") return 0;
  if (timeOfDay === "dusk") return 0.5;
  if (timeOfDay === "night") return 1;
  if (typeof isNight === "boolean") return isNight ? 1 : 0;
  if (typeof icon === "string" && /[dn]$/.test(icon)) return icon.endsWith("n") ? 1 : 0;
  if (sunrise && sunset) {
    const now = dt || Date.now() / 1000, w = 2400;
    if (now < sunrise - w / 2 || now > sunset + w / 2) return 1;
    if (now < sunrise + w / 2) return 1 - (now - (sunrise - w / 2)) / w;
    if (now > sunset - w / 2) return (now - (sunset - w / 2)) / w;
    return 0;
  }
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  if (h < 5.5 || h >= 21) return 1;
  if (h < 7) return 1 - (h - 5.5) / 1.5;
  if (h < 18) return 0;
  return clamp((h - 18) / 3, 0, 1);
}
 
/**
 * "winter" | "spring" | "summer" | "autumn". Snow on the ground only happens in winter.
 * An explicit `season` wins. Otherwise: snowing or <= 1°C is winter, else it follows the
 * month (southern hemisphere when lat < 0) and is corrected by the temperature.
 */
export function resolveSeason({ season, temp = 10, month, lat, snow } = {}) {
  if (["winter", "spring", "summer", "autumn"].includes(season)) return season;
  if (snow || temp <= 1) return "winter";
  let m = Number.isFinite(month) ? month : new Date().getMonth();
  if (lat < 0) m = (m + 6) % 12;
  const base = m === 11 || m <= 1 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
  if (base === "winter") return temp >= 10 ? "spring" : "autumn";
  if (base === "summer" && temp < 6) return "autumn";
  if ((base === "spring" || base === "autumn") && temp >= 26) return "summer";
  return base;
}
 
function makeEnv(o) {
  const e = resolveCondition(o);
  e.season = resolveSeason({ season: o.season, temp: e.temp, month: o.month, lat: o.lat, snow: e.type === "snow" });
  return e;
}
 
// ---------------------------------------------------------------------------
// 2. Palette: [day, dusk, night] per colour, blended by time and weather
// ---------------------------------------------------------------------------
 
const PAL = {
  skyTop:     ["#3f86d8", "#3b3388", "#070a2b"],
  skyMid:     ["#79b8f0", "#b9527a", "#171b58"],
  skyHor:     ["#d3ecfb", "#ffae6c", "#3a3a86"],
  grayTop:    ["#6a7788", "#4e4a66", "#0f1220"],
  grayMid:    ["#8996a6", "#6e6382", "#1a1e30"],
  grayHor:    ["#b6c0cb", "#a08aa0", "#2b3050"],
  far:        ["#8da8d2", "#6d5aa2", "#27357a"],
  mid:        ["#6a89b6", "#4a3f86", "#1c2a66"],
  forest:     ["#2c5a4c", "#222a52", "#0c1540"],
  snowTop:    ["#f4f8ff", "#d8c8f2", "#6f88d6"],
  snowShade:  ["#a9bbe0", "#6a5aa6", "#27367f"],
  wall:       ["#8d5b3b", "#6e4336", "#3d2433"],
  wallShade:  ["#664027", "#4e312c", "#281825"],
  roof:       ["#4b342b", "#33283f", "#1a1c3c"],
  roofSnow:   ["#f6f9ff", "#e0d0f4", "#8096e2"],
  cloudLight: ["#ffffff", "#ffd2c0", "#8592cf"],
  cloudDark:  ["#aeb8c6", "#8c6c90", "#2b3168"],
  fog:        ["#dfe6ee", "#c9b5c8", "#3d4884"],
  rim:        ["#ffffff", "#ff9a7a", "#ff6f91"],
};
 
const GRASS = {
  spring: { top: ["#a3d86b", "#7d9c62", "#2d5170"], shade: ["#62a84e", "#46684f", "#17304a"] },
  summer: { top: ["#86c36a", "#5f8a5c", "#2a4a6c"], shade: ["#4f9050", "#3c5c4c", "#142c4a"] },
  autumn: { top: ["#cdaa4a", "#8c7b4e", "#3a4a62"], shade: ["#8e6a2e", "#5e5232", "#1a2c46"] },
};
GRASS.winter = GRASS.summer;
const FOLIAGE = {
  spring: ["#a9db7c", "#8fcf6a", "#7cc464"],
  summer: ["#3f9a4a", "#2f8040", "#57b05a"],
  autumn: ["#e48a2c", "#cc4f28", "#e8b83c", "#a8431f"],
  winter: ["#3c5f4a"],
};
const BLOSSOM = ["#ffc2d6", "#ffe3ee"];
 
function computeLook(env, k) {
  const ti = k < 0.5 ? [0, 1, k / 0.5] : [1, 2, (k - 0.5) / 0.5];
  const P = (key) => mixC(hexRgb(PAL[key][ti[0]]), hexRgb(PAL[key][ti[1]]), ti[2]);
  const type = env.type;
  const g = { clear: 0, clouds: env.cover * 0.8, drizzle: 0.8, rain: 0.9, storm: 1, snow: 0.85, fog: 0.88 }[type];
  const gloom = { clear: 0, clouds: env.cover * 0.14, drizzle: 0.18, rain: 0.26, storm: 0.6, snow: 0.08, fog: 0.06 }[type];
  const des = 1 - g * 0.45, dim = 1 - gloom;
  const sc = (c) => mulC(satC(c, des), dim);
  const season = env.season || "summer";
  const winter = season === "winter";
  const fogAmt = type === "fog" ? 1 : env.mist ? 0.3 : 0;
 
  const L = { k, g, winter, season, type, env, fogAmt };
  L.skyTop = mulC(mixC(P("skyTop"), P("grayTop"), g), 1 - gloom * 1.2);
  L.skyMid = mulC(mixC(P("skyMid"), P("grayMid"), g), 1 - gloom * 1.2);
  L.skyHor = mulC(mixC(P("skyHor"), P("grayHor"), g), 1 - gloom * 1.0);
  const hz = L.skyHor, fogC = P("fog");
  const depth = (c, a) => mixC(sc(c), fogAmt ? mixC(hz, fogC, 0.5) : hz, a + fogAmt * 0.35);
  L.far = depth(P("far"), 0.3);
  L.mid = depth(P("mid"), 0.16);
  L.forest = depth(P("forest"), 0.05);
  const gp = (key) => mixC(hexRgb(GRASS[season][key][ti[0]]), hexRgb(GRASS[season][key][ti[1]]), ti[2]);
  L.groundTop = sc(winter ? P("snowTop") : gp("top"));
  L.groundShade = sc(winter ? P("snowShade") : gp("shade"));
  L.wall = sc(P("wall")); L.wallShade = sc(P("wallShade")); L.roof = sc(P("roof"));
  L.roofSnow = sc(P("roofSnow")); L.snowTop = sc(P("snowTop")); L.snowShade = sc(P("snowShade"));
  L.rim = P("rim");
  L.fogC = P("fog");
  // colour for anything that is not part of the palette (leaves, flowers, pumpkins...)
  const nightK = smooth(0.15, 1, k), duskK = Math.sin(clamp(k, 0, 1) * Math.PI) ** 2;
  L.tint = (c) => sc(mixC(mixC(mulC(c, 1 - 0.58 * nightK), [28, 40, 120], 0.3 * nightK), [255, 160, 110], 0.1 * duskK));
  L.foliage = FOLIAGE[season].map((h) => L.tint(hexRgb(h)));
  L.blossom = (season === "spring" ? BLOSSOM : FOLIAGE[season]).map((h) => L.tint(hexRgb(h)));
  L.trunk = L.tint(hexRgb("#5a3d2b"));
  const heavy = { clear: 0, clouds: env.cover * 0.4, drizzle: 0.55, rain: 0.8, storm: 1, snow: 0.35, fog: 0.2 }[type];
  L.cloudLight = mixC(P("cloudLight"), P("cloudDark"), heavy * 0.7);
  L.cloudDark = mixC(P("cloudDark"), mulC(P("cloudDark"), 0.55), heavy);
 
  const gloomLights = { clear: 0, clouds: env.cover > 0.8 ? 0.4 : 0, drizzle: 0.6, rain: 0.75, storm: 0.95, snow: 0.55, fog: 0.65 }[type];
  L.lights = Math.max(smooth(0.25, 0.7, k), gloomLights);
  L.dark = k; // 0..1 how night-like (drives rim light etc.)
  L.aurora = smooth(0.55, 0.85, k) * clamp(1 - env.cover / 0.6, 0, 1) * (winter ? 1 : 0.2);
  L.stars = smooth(0.5, 0.9, k) * clamp(1 - env.cover * 0.95, 0, 1);
  L.sunA = (1 - smooth(0.5, 0.78, k)) * (1 - smooth(0.25, 0.8, env.cover));
  L.moonA = smooth(0.45, 0.8, k) * (1 - smooth(0.3, 0.85, env.cover));
  return L;
}
 
// ---------------------------------------------------------------------------
// 3. Drawing helpers (pines, clouds, cabin)
// ---------------------------------------------------------------------------
 
function drawPine(c, x, yb, h, w, col, snowCol, r, full) {
  const tiers = full ? 11 : 5 + ((r() * 3) | 0);
  const lift = full ? 0.02 : 0.08;
  c.fillStyle = rgb(col);
  c.fillRect(x - w * 0.035, yb - h * (lift + 0.04), w * 0.07, h * (lift + 0.04));
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const tb = yb - h * (lift + 0.8 * t0);
    const th = (h / tiers) * (full ? 2.7 : 2.0);
    const tw = w * 0.5 * (1 - t0 * (full ? 0.86 : 0.8)) * (0.92 + r() * 0.16);
    c.beginPath();
    c.moveTo(x, tb - th);
    c.lineTo(x - tw, tb);
    const notches = full ? 5 : 3;
    for (let j = 1; j <= notches; j++) {
      const u = j / (notches + 1);
      c.lineTo(x - tw + tw * 2 * u, tb - th * 0.1 * (j % 2 ? 1 : -0.3));
    }
    c.lineTo(x + tw, tb);
    c.closePath();
    c.fill();
    if (snowCol) {
      c.fillStyle = rgb(snowCol, 0.9);
      c.beginPath();
      c.moveTo(x, tb - th);
      c.lineTo(x - tw * 0.55, tb - th * 0.45);
      c.lineTo(x - tw * 0.2, tb - th * 0.52);
      c.lineTo(x + tw * 0.15, tb - th * 0.42);
      c.lineTo(x + tw * 0.55, tb - th * 0.46);
      c.closePath();
      c.fill();
      c.fillStyle = rgb(col);
    }
  }
}
 
function drawRoundTree(c, x, yb, h, w, cols, trunk, r) {
  c.fillStyle = rgb(trunk);
  c.fillRect(x - w * 0.045, yb - h * 0.42, w * 0.09, h * 0.42);
  const col = cols[(r() * cols.length) | 0], cy = yb - h * 0.66, blobs = [];
  for (let i = 0; i < 6; i++) blobs.push([x + (r() - 0.5) * w * 0.55, cy + (r() - 0.5) * h * 0.34, w * (0.24 + r() * 0.14)]);
  c.fillStyle = rgb(mulC(col, 0.74));
  for (const [bx, by, br] of blobs) { c.beginPath(); c.arc(bx, by + br * 0.18, br, 0, TAU); c.fill(); }
  c.fillStyle = rgb(col);
  for (const [bx, by, br] of blobs) { c.beginPath(); c.arc(bx - br * 0.1, by - br * 0.16, br * 0.82, 0, TAU); c.fill(); }
}
 
/** A broad tree with a trunk and long, forking branches. Bare + snowy in winter. */
function drawBranchTree(c, bx, by, th, L, r) {
  const s = th / 450, season = L.season, bare = season === "winter";
  const segs = [], tips = [], maxD = 6;
  function branch(x, y, a, len, wid, d) {
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    const bend = (r() - 0.5) * len * 0.34;
    const cx = (x + ex) / 2 - Math.sin(a) * bend, cy = (y + ey) / 2 + Math.cos(a) * bend;
    segs.push([x, y, cx, cy, ex, ey, Math.max(1.3, wid), d]);
    if (d >= 3 && d < maxD && r() < 0.45) tips.push([cx, cy]);
    if (d === maxD) { tips.push([ex, ey]); return; }
    const n = d === 0 ? 3 : r() < 0.28 ? 3 : 2, spread = 0.62 - d * 0.04;
    for (let i = 0; i < n; i++) {
      let a2 = a + (i - (n - 1) / 2) * spread + (r() - 0.5) * 0.3;
      a2 += (-Math.PI / 2 - a2) * 0.1;
      branch(ex, ey, a2, len * (0.74 + r() * 0.12), wid * 0.68, d + 1);
    }
  }
  branch(bx, by, -Math.PI / 2 + 0.02, th * 0.22, th * 0.05, 0);
 
  c.lineCap = "round";
  for (const [x, y, cx, cy, ex, ey, w] of segs) {
    c.strokeStyle = rgb(L.trunk); c.lineWidth = w;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, ex, ey); c.stroke();
  }
  for (const [x, y, cx, cy, ex, ey, w, d] of segs) {
    if (d > 3) continue;
    c.strokeStyle = rgb(mixC(L.trunk, [255, 255, 255], 0.14)); c.lineWidth = Math.max(1, w * 0.3);
    c.beginPath(); c.moveTo(x - w * 0.18, y); c.quadraticCurveTo(cx - w * 0.18, cy, ex - w * 0.18, ey); c.stroke();
  }
  if (bare) {
    for (const [x, y, cx, cy, ex, ey, w, d] of segs) {
      if (d > 4) continue;
      c.strokeStyle = rgb(L.snowTop, 0.92); c.lineWidth = Math.max(1.2, w * 0.5);
      c.beginPath(); c.moveTo(x, y - w * 0.34); c.quadraticCurveTo(cx, cy - w * 0.34, ex, ey - w * 0.34); c.stroke();
    }
    return;
  }
  const dens = season === "summer" ? 6 : season === "spring" ? 5 : 4;
  const rad = (season === "summer" ? 17 : season === "spring" ? 13 : 12) * s * 1.1;
  const clusters = tips.map(([tx, ty]) => {
    const pr = r();
    const col = season === "spring" && pr < 0.38 ? L.blossom[(pr * 10) | 0 % L.blossom.length] || L.blossom[0] : L.foliage[((pr * 97) | 0) % L.foliage.length];
    const blobs = [];
    for (let j = 0; j < dens; j++) blobs.push([(r() - 0.5) * rad * 1.9, (r() - 0.5) * rad * 1.5, rad * (0.55 + r() * 0.45)]);
    return { tx, ty, col, blobs };
  });
  for (const pass of [0, 1]) {
    for (const { tx, ty, col, blobs } of clusters) {
      const cc = pass ? col : mulC(col, 0.7);
      for (const [ox, oy, rr] of blobs) {
        const px = tx + ox - (pass ? rr * 0.12 : 0), py = ty + oy + (pass ? -rr * 0.2 : rr * 0.2), q = pass ? rr * 0.8 : rr;
        const g = c.createRadialGradient(px, py, q * 0.2, px, py, q);
        g.addColorStop(0, rgb(cc, 0.97)); g.addColorStop(0.75, rgb(cc, 0.9)); g.addColorStop(1, rgb(cc, 0));
        c.fillStyle = g; c.beginPath(); c.arc(px, py, q, 0, TAU); c.fill();
      }
    }
  }
}
 
function makeCloudSprite(light, dark, seed) {
  const cv = document.createElement("canvas");
  cv.width = 360; cv.height = 130;
  const c = cv.getContext("2d");
  const r = rng(seed);
  for (const [col, a, dy, top] of [[dark, 0.5, 12, false], [light, 0.62, 0, false], [light, 0.7, -10, true]]) {
    const n = top ? 9 : 14;
    for (let i = 0; i < n; i++) {
      const rx = top ? 18 + r() * 26 : 30 + r() * 48, ry = top ? 14 + r() * 18 : 8 + r() * 13;
      const cx = 80 + r() * 200, cy = (top ? 52 - r() * 10 : 70 + dy * 0.6) + (r() - 0.5) * 14;
      c.save(); c.translate(cx, cy); c.scale(1, ry / rx);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, rgb(col, a)); gr.addColorStop(1, rgb(col, 0));
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
    }
  }
  return cv;
}
 
function makeFogSprite(col, seed) {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 128;
  const c = cv.getContext("2d");
  const r = rng(seed);
  for (let i = 0; i < 12; i++) {
    const cx = (i / 12) * 512 + (r() - 0.5) * 50, cy = 64 + (r() - 0.5) * 36;
    const rx = 70 + r() * 80, ry = 20 + r() * 26;
    for (const off of [0, 512, -512]) {
      c.save(); c.translate(cx + off, cy); c.scale(1, ry / rx);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, rgb(col, 0.5)); gr.addColorStop(1, rgb(col, 0));
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
    }
  }
  return cv;
}
 
// Cabin windows / lights in cabin-local units (for the glow pass)
const CABIN_LIGHTS = [
  [14, -13, 11], [29, -13, 11], [44, -13, 11], // side windows
  [-23, -10, 15],                              // door
  [-22, -47, 8],                               // attic
  [-6, -16, 10],                               // porch lamp
];
 
function drawCabin(c, x0, y0, s, L) {
  const wall = L.wall, ws = L.wallShade, roof = L.roof, win = L.winter, lit = L.lights, season = L.season;
  const warm = [255, 188, 96], dkGlass = mixC([70, 96, 132], mulC(L.skyMid, 0.7), 0.4);
  const glass = mixC(dkGlass, warm, lit);
  c.save();
  c.translate(x0, y0); c.scale(s, s);
  c.lineJoin = "round"; c.lineCap = "round";
  const lerpP = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
 
  // soft contact shadow
  c.save(); c.translate(8, 2); c.scale(1, 0.09);
  const sh = c.createRadialGradient(0, 0, 0, 0, 0, 78);
  sh.addColorStop(0, "rgba(0,0,0,0.5)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = sh; c.beginPath(); c.arc(0, 0, 78, 0, TAU); c.fill(); c.restore();
 
  // walls
  const gSide = c.createLinearGradient(2, 0, 58, 0);
  gSide.addColorStop(0, rgb(mulC(ws, 0.85))); gSide.addColorStop(1, rgb(mulC(ws, 0.7)));
  c.fillStyle = gSide;
  c.beginPath(); c.moveTo(2, 0); c.lineTo(58, 0); c.lineTo(58, -23); c.lineTo(2, -27); c.closePath(); c.fill();
  const gFront = c.createLinearGradient(0, -27, 0, 0);
  gFront.addColorStop(0, rgb(wall)); gFront.addColorStop(1, rgb(mulC(wall, 0.85)));
  c.fillStyle = gFront;
  c.beginPath(); c.moveTo(-46, 0); c.lineTo(2, 0); c.lineTo(2, -27); c.lineTo(-22, -76); c.lineTo(-46, -27); c.closePath(); c.fill();
  // log lines
  c.strokeStyle = rgb(mulC(ws, 0.8), 0.55); c.lineWidth = 0.5;
  for (let y = -3.2; y > -27; y -= 3.4) {
    c.beginPath(); c.moveTo(-46, y); c.lineTo(2, y); c.stroke();
    c.beginPath(); c.moveTo(2, y); c.lineTo(58, y + (y / -27) * 4 * -1 * -1 + 0); c.stroke();
  }
  c.strokeStyle = rgb(mixC(wall, [255, 210, 150], 0.18), 0.25); c.lineWidth = 0.4;
  for (let y = -4.4; y > -27; y -= 3.4) { c.beginPath(); c.moveTo(-46, y); c.lineTo(2, y); c.stroke(); }
  // corner post
  c.fillStyle = rgb(mulC(ws, 0.7)); c.fillRect(1, -27, 2.2, 27);
 
  // roof (right plane)
  const P1 = [-22, -76], P2 = [36, -70], E2 = [63, -22], E1 = [2, -27];
  const gRoof = c.createLinearGradient(P1[0], P1[1], E1[0], E1[1]);
  gRoof.addColorStop(0, rgb(mixC(roof, [255, 255, 255], 0.06))); gRoof.addColorStop(1, rgb(mulC(roof, 0.75)));
  c.fillStyle = gRoof;
  c.beginPath(); c.moveTo(...P1); c.lineTo(...P2); c.lineTo(...E2); c.lineTo(...E1); c.closePath(); c.fill();
  c.strokeStyle = rgb(mulC(roof, 0.55)); c.lineWidth = 0.8; c.stroke();
  if (!win) {
    c.strokeStyle = rgb(mulC(roof, 0.6), 0.6); c.lineWidth = 0.45;
    for (let u = 0.12; u < 1; u += 0.1) { const a = lerpP(P1, E1, u), b = lerpP(P2, E2, u); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
  } else {
    const f = 0.9, R1 = lerpP(P2, E2, f), L1 = lerpP(P1, E1, f);
    const gs = c.createLinearGradient(P1[0], P1[1], L1[0], L1[1]);
    gs.addColorStop(0, rgb(L.roofSnow)); gs.addColorStop(1, rgb(mixC(L.roofSnow, L.snowShade, 0.55)));
    c.fillStyle = gs;
    c.beginPath(); c.moveTo(...P1); c.lineTo(...P2); c.lineTo(...R1);
    for (let i = 1; i <= 10; i++) { const p = lerpP(R1, L1, i / 10); c.lineTo(p[0], p[1] + Math.sin(i * 1.9) * 1.3 + 1.3); }
    c.closePath(); c.fill();
    for (let i = 0; i <= 8; i++) { // overhang lumps
      const p = lerpP(E1, E2, i / 8);
      c.fillStyle = rgb(mixC(L.roofSnow, L.snowShade, 0.35));
      c.beginPath(); c.ellipse(p[0], p[1] + 0.4, 3.4, 2.2 + (i % 2) * 0.7, 0, 0, TAU); c.fill();
    }
  }
  // front gable edge
  c.strokeStyle = rgb(mulC(roof, 0.6)); c.lineWidth = 2.6;
  c.beginPath(); c.moveTo(-47, -26); c.lineTo(-22, -77); c.stroke();
  c.beginPath(); c.moveTo(-22, -77); c.lineTo(3, -27); c.stroke();
  if (win) {
    c.strokeStyle = rgb(L.roofSnow); c.lineWidth = 2.1;
    c.beginPath(); c.moveTo(-47, -28.2); c.lineTo(-22, -78.5); c.lineTo(3, -28.2); c.stroke();
  }
  // chimney
  c.fillStyle = rgb(mulC(ws, 0.8)); c.fillRect(27, -89, 8, 26);
  c.fillStyle = rgb(mulC(ws, 0.55)); c.fillRect(26, -90.5, 10, 2.4);
  if (win) { c.fillStyle = rgb(L.roofSnow); c.beginPath(); c.ellipse(31, -91.2, 5.6, 1.6, 0, 0, TAU); c.fill(); }
 
  // attic window
  c.fillStyle = rgb(mulC(ws, 0.6));
  c.beginPath(); c.moveTo(-22, -59); c.lineTo(-28.5, -43); c.lineTo(-15.5, -43); c.closePath(); c.fill();
  c.fillStyle = rgb(glass);
  c.beginPath(); c.moveTo(-22, -56); c.lineTo(-26.4, -44.5); c.lineTo(-17.6, -44.5); c.closePath(); c.fill();
 
  // side windows
  for (const wx of [14, 29, 44]) {
    const wy = -12.5 + (wx - 2) * 0.012;
    c.fillStyle = rgb(mulC(ws, 0.55)); c.fillRect(wx - 5.2, wy - 7, 10.4, 12.6);
    const gw = c.createLinearGradient(0, wy - 6, 0, wy + 5);
    gw.addColorStop(0, rgb(mixC(glass, [255, 226, 150], lit * 0.6))); gw.addColorStop(1, rgb(mulC(glass, 0.85)));
    c.fillStyle = gw; c.fillRect(wx - 4.2, wy - 6, 8.4, 10.8);
    c.fillStyle = rgb(mulC(ws, 0.6)); c.fillRect(wx - 0.4, wy - 6, 0.8, 10.8); c.fillRect(wx - 4.2, wy - 0.9, 8.4, 0.8);
    if (win) { c.fillStyle = rgb(L.roofSnow, 0.95); c.fillRect(wx - 5.6, wy + 5.4, 11.2, 1.4); }
  }
 
  // flower boxes under the windows in spring and summer
  if (season === "spring" || season === "summer") {
    const pal = season === "spring" ? [[255, 170, 200], [255, 240, 245], [255, 220, 110]] : [[235, 70, 80], [255, 210, 70], [170, 110, 230], [255, 255, 255]];
    for (const wx of [14, 29, 44]) {
      const wy = -12.5 + (wx - 2) * 0.012;
      c.fillStyle = rgb(mulC(ws, 0.6)); c.fillRect(wx - 5.6, wy + 5.4, 11.2, 2.8);
      c.fillStyle = rgb(L.tint([70, 140, 70])); c.fillRect(wx - 5.2, wy + 4.2, 10.4, 1.8);
      for (let i = 0; i < 6; i++) { c.fillStyle = rgb(L.tint(pal[(i + wx) % pal.length])); c.beginPath(); c.arc(wx - 4.2 + i * 1.7, wy + 4 - (i % 2) * 0.8, 1.05, 0, TAU); c.fill(); }
    }
  }
  // porch
  c.fillStyle = rgb(mulC(ws, 0.55)); c.fillRect(-52, -1.2, 56, 2.4);              // deck
  c.fillStyle = rgb(mulC(ws, 0.7)); c.fillRect(-31, 1.2, 18, 2.2);                  // steps
  c.fillStyle = rgb(mixC(wall, [255, 200, 130], lit * 0.35)); c.fillRect(-29, 3.4, 14, 1.6);
  // door
  c.fillStyle = rgb(mulC(ws, 0.5)); c.fillRect(-30.6, -22, 15.2, 22);
  const gd = c.createLinearGradient(0, -21, 0, 0);
  gd.addColorStop(0, rgb(mixC(glass, [255, 222, 140], lit * 0.7))); gd.addColorStop(1, rgb(mixC(glass, [255, 150, 60], lit * 0.8)));
  c.fillStyle = gd; c.fillRect(-29.2, -20.8, 12.4, 20.8);
  c.fillStyle = rgb(mulC(ws, 0.5)); c.fillRect(-23.3, -20.8, 0.9, 20.8); c.fillRect(-29.2, -11, 12.4, 0.8);
  // porch roof + posts
  c.fillStyle = rgb(mulC(ws, 0.5)); c.fillRect(-51.4, -22, 1.8, 21); c.fillRect(-3.4, -22, 1.8, 21);
  c.fillStyle = rgb(mulC(roof, 0.9));
  c.beginPath(); c.moveTo(-55, -17.6); c.lineTo(-24, -26.5); c.lineTo(3, -22.6); c.lineTo(3, -19.6); c.lineTo(-55, -15.4); c.closePath(); c.fill();
  c.fillStyle = rgb(mulC(ws, 0.6)); c.fillRect(-51.4, -8, 49.6, 0.9);
  if (win) {
    c.fillStyle = rgb(L.roofSnow);
    c.beginPath(); c.moveTo(-56, -17.2); c.lineTo(-24, -27.4); c.lineTo(3.4, -23.4); c.lineTo(3.4, -21); c.lineTo(-56, -15.8); c.closePath(); c.fill();
  }
  // porch lamp
  c.fillStyle = rgb(mixC([90, 80, 70], [255, 226, 160], lit)); c.beginPath(); c.arc(-6, -16, 1.5, 0, TAU); c.fill();
 
  // autumn: pumpkins by the steps
  if (season === "autumn") {
    for (const [px, pr] of [[-41, 3.2], [-36, 2.3]]) {
      c.fillStyle = rgb(L.tint([226, 112, 28])); c.beginPath(); c.ellipse(px, -pr + 0.6, pr * 1.15, pr, 0, 0, TAU); c.fill();
      c.fillStyle = rgb(L.tint([160, 70, 20])); c.fillRect(px - 0.3, -pr * 2 + 0.2, 0.7, 1.2);
    }
  }
  // fence
  c.fillStyle = rgb(mulC(ws, 0.8));
  for (let x = 68; x <= 112; x += 8) {
    c.fillRect(x, -10, 1.8, 10);
    if (win) { c.fillStyle = rgb(L.roofSnow); c.fillRect(x - 0.4, -11.4, 2.6, 1.6); c.fillStyle = rgb(mulC(ws, 0.8)); }
  }
  c.fillRect(66, -8, 48, 1); c.fillRect(66, -4, 48, 1);
 
  // banks / tufts at the base
  for (let i = 0; i < 9; i++) {
    const bx = -52 + i * 13, bw = 9 + ((i * 7) % 5) * 1.4;
    c.fillStyle = rgb(mixC(L.groundTop, L.groundShade, 0.2 + (i % 3) * 0.1));
    c.beginPath(); c.ellipse(bx, 1.2, bw, 2.8 + (i % 2) * 1.2, 0, 0, TAU); c.fill();
  }
  c.restore();
}
 
// ---------------------------------------------------------------------------
// 4. The scene
// ---------------------------------------------------------------------------
 
export function createWeatherScene(canvas, initial = {}) {
  const ctx = canvas.getContext("2d");
  let opt = {}, env = resolveCondition(), k = 0, L = computeLook(env, 0);
  let W = 0, H = 0, dpr = 1, sc = 1;
  let skyCv, backCv, treeCv, vigCv, grainPat, cabin = { x: 0, y: 0, s: 1 };
  let lookKey = "", t = 0, last = 0, raf = 0, visible = true, destroyed = false;
  let stars = [], clouds = [], fogSpr = null, drops = [], splashes = [], flakes = [], smoke = [], streaks = [], leaves = [], flies = [];
  let smokeAcc = 0, nextBolt = 2, bolt = null, flash = 0, grainTick = 0, grainOff = [0, 0];
  const reduceMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
 
  const mk = (w, h) => { const cv = document.createElement("canvas"); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); const c = cv.getContext("2d"); c.scale(dpr, dpr); return [cv, c]; };
  const yH = () => H * 0.6;
 
  // ---- static layers ------------------------------------------------------
  function renderSky() {
    const [cv, c] = mk(W, H);
    const g = c.createLinearGradient(0, 0, 0, yH());
    g.addColorStop(0, rgb(L.skyTop)); g.addColorStop(0.55, rgb(L.skyMid)); g.addColorStop(1, rgb(L.skyHor));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // horizon glow at dusk
    const dusk = Math.sin(clamp(L.k, 0, 1) * Math.PI) ** 2 * (1 - L.g * 0.7);
    if (dusk > 0.02) {
      c.save(); c.translate(W * 0.7, yH()); c.scale(1.7, 0.7);
      const hg = c.createRadialGradient(0, 0, 0, 0, 0, W * 0.5);
      hg.addColorStop(0, `rgba(255,170,100,${0.55 * dusk})`); hg.addColorStop(1, "rgba(255,170,100,0)");
      c.fillStyle = hg; c.beginPath(); c.arc(0, 0, W * 0.5, 0, TAU); c.fill(); c.restore();
    }
    const sunY = lerp(H * 0.2, H * 0.5, smooth(0, 0.55, L.k));
    if (L.sunA > 0.02) {
      const sx = W * 0.74, col = mixC([255, 246, 205], [255, 160, 100], smooth(0, 0.55, L.k));
      const gg = c.createRadialGradient(sx, sunY, 0, sx, sunY, W * 0.42);
      gg.addColorStop(0, rgb(col, 0.55 * L.sunA)); gg.addColorStop(0.25, rgb(col, 0.18 * L.sunA)); gg.addColorStop(1, rgb(col, 0));
      c.fillStyle = gg; c.fillRect(0, 0, W, H);
      c.fillStyle = rgb(mixC(col, [255, 255, 255], 0.5), L.sunA); c.beginPath(); c.arc(sx, sunY, W * 0.045, 0, TAU); c.fill();
    }
    if (L.moonA > 0.02) {
      const mx = W * 0.8, my = H * 0.15, R = W * 0.042;
      const gg = c.createRadialGradient(mx, my, 0, mx, my, W * 0.3);
      gg.addColorStop(0, `rgba(190,205,255,${0.28 * L.moonA})`); gg.addColorStop(1, "rgba(190,205,255,0)");
      c.fillStyle = gg; c.fillRect(0, 0, W, H);
      const pad = Math.ceil(R * 1.5), md = pad * 2;
      const [mcv, mc] = mk(md, md);
      mc.fillStyle = "#f3efd8"; mc.beginPath(); mc.arc(pad, pad, R, 0, TAU); mc.fill();
      mc.globalCompositeOperation = "destination-out";
      mc.fillStyle = "#000"; mc.beginPath(); mc.arc(pad + R * 0.5, pad - R * 0.15, R * 0.88, 0, TAU); mc.fill();
      c.globalAlpha = L.moonA; c.drawImage(mcv, mx - pad, my - pad, md, md); c.globalAlpha = 1;
    }
    skyCv = cv;
  }
 
  function renderBack() {
    const [cv, c] = mk(W, H);
    const winter = L.winter, season = L.season, yh = yH();
    const night = L.dark;
    const hz = L.skyHor;
    // far mountains
    const mtn = (base, amp, seed, freq, col, capCol, capDepth) => {
      const top = [];
      let minY = H;
      for (let x = 0; x <= W + 4; x += 3) {
        const y = base - amp * Math.pow(ridged(x / W * freq + seed, seed), 1.6);
        top.push([x, y]); if (y < minY) minY = y;
      }
      const g = c.createLinearGradient(0, minY, 0, base + 10);
      if (capCol) {
        g.addColorStop(0, rgb(capCol)); g.addColorStop(capDepth, rgb(mixC(capCol, col, 0.8)));
        g.addColorStop(Math.min(1, capDepth + 0.25), rgb(col));
      } else g.addColorStop(0, rgb(mixC(col, hz, 0.0)));
      g.addColorStop(1, rgb(mixC(col, hz, 0.45)));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, H);
      for (const p of top) c.lineTo(p[0], p[1]);
      c.lineTo(W + 4, H); c.closePath(); c.fill();
    };
    const cap = winter ? mixC(L.snowTop, hz, 0.25) : season === "spring" ? mixC(L.snowTop, hz, 0.55) : null;
    mtn(yh + H * 0.03, H * 0.2, 3.1, 2.4, L.far, cap, 0.38);
    mtn(yh + H * 0.06, H * 0.12, 8.7, 3.2, L.mid, winter ? mixC(L.snowTop, L.mid, 0.4) : null, 0.28);
 
    // haze band behind the forest
    const hg = c.createLinearGradient(0, yh - H * 0.03, 0, yh + H * 0.08);
    hg.addColorStop(0, rgb(hz, 0)); hg.addColorStop(0.6, rgb(hz, 0.35 + L.fogAmt * 0.3)); hg.addColorStop(1, rgb(hz, 0));
    c.fillStyle = hg; c.fillRect(0, yh - H * 0.03, W, H * 0.11);
 
    // forest line
    const r = rng(42);
    const gY = (x) => H * (0.745 + 0.03 * fbm1(x / W * 2.2, 5)) + H * 0.0;
    const snowDust = winter ? mixC(L.snowTop, L.forest, 0.45) : null;
    for (let row = 0; row < 3; row++) {
      const rowY = yh + H * (0.045 + row * 0.03);
      const mixA = 0.28 - row * 0.1;
      const col = mixC(L.forest, hz, mixA);
      const dfol = L.foliage.map((f) => mixC(f, hz, mixA + L.fogAmt * 0.2));
      const dblo = L.blossom.map((f) => mixC(f, hz, mixA + L.fogAmt * 0.2));
      const dtr = mixC(L.trunk, hz, mixA + 0.1);
      const n = Math.round(W / (9 - row * 1.5));
      for (let i = 0; i < n; i++) {
        const x = (i / n) * W + (r() - 0.5) * 12;
        const h = H * (0.045 + r() * 0.04) * (1 + row * 0.3);
        const yy = rowY + r() * H * 0.01;
        if (!winter && r() < 0.72) drawRoundTree(c, x, yy, h * 1.15, h * 0.8, season === "spring" && r() < 0.3 ? dblo : dfol, dtr, r);
        else drawPine(c, x, yy, h, h * 0.42, col, snowDust, r);
      }
    }
 
    // back field
    const fy = (x) => H * (0.69 + 0.02 * fbm1(x / W * 3 + 11, 9));
    const gf = c.createLinearGradient(0, H * 0.66, 0, H * 0.8);
    gf.addColorStop(0, rgb(mixC(L.groundTop, hz, 0.25))); gf.addColorStop(1, rgb(L.groundTop));
    c.fillStyle = gf; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, fy(x));
    c.lineTo(W + 4, H); c.closePath(); c.fill();
 
    // main ground
    const gm = c.createLinearGradient(0, H * 0.72, 0, H);
    gm.addColorStop(0, rgb(L.groundTop)); gm.addColorStop(0.5, rgb(mixC(L.groundTop, L.groundShade, 0.55))); gm.addColorStop(1, rgb(L.groundShade));
    c.fillStyle = gm; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, gY(x));
    c.lineTo(W + 4, H); c.closePath(); c.fill();
    if (L.dark > 0.3) { // rim light along the snow ridge
      c.strokeStyle = rgb(L.rim, 0.22 * smooth(0.3, 0.9, L.dark) * (winter ? 1 : 0.4)); c.lineWidth = Math.max(1, sc * 1.2);
      c.beginPath(); for (let x = 0; x <= W + 4; x += 4) { const y = gY(x) + 1; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    }
 
    // grass blades, flowers and fallen leaves
    if (!winter) {
      const rd = rng(77), n = Math.round((W * H) / 420);
      const aut = [[226, 150, 50], [200, 96, 44], [232, 184, 60], [168, 67, 31]];
      const sum = [[255, 214, 70], [236, 80, 90], [180, 120, 235], [255, 255, 255]];
      const spr = [[255, 182, 208], [255, 245, 250], [255, 226, 120], [200, 170, 255]];
      c.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const x = rd() * W, y = H * (0.73 + rd() * 0.27), dp = (y - H * 0.73) / (H * 0.27), u = rd();
        const sz = (0.9 + 2.6 * dp) * Math.max(0.8, sc);
        if (season === "autumn" && u < 0.5) {
          c.fillStyle = rgb(L.tint(aut[(rd() * 4) | 0]), 0.95);
          c.beginPath(); c.ellipse(x, y, sz * 1.5, sz * 0.8, rd() * 3, 0, TAU); c.fill();
        } else if (season !== "autumn" && u > 0.64) {
          const pl = season === "spring" ? spr : sum;
          c.fillStyle = rgb(L.tint(pl[(rd() * pl.length) | 0]));
          c.beginPath(); c.arc(x, y, sz * 0.6, 0, TAU); c.fill();
        } else {
          c.strokeStyle = rgb(mixC(L.groundShade, L.groundTop, rd() * 1.2), 0.9); c.lineWidth = Math.max(0.8, sz * 0.4);
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rd() - 0.5) * sz * 1.4, y - (2 + sz * 2.4)); c.stroke();
        }
      }
    }
 
    // cabin
    const cs = Math.min(W * 0.55, H * 0.34) / 108;
    cabin = { x: W * 0.6, y: gY(W * 0.6) + 2 * sc, s: cs };
    drawCabin(c, cabin.x, cabin.y, cs, L);
 
    // little pines next to the cabin
    const rp = rng(7);
    for (const [fx, sz] of [[0.36, 1], [0.43, 0.7]]) {
      const px = W * fx, py = gY(px) + 3 * sc, h = H * 0.07 * sz;
      if (winter) drawPine(c, px, py, h, h * 0.55, mixC(L.forest, L.groundShade, 0.1), L.snowTop, rp);
      else drawRoundTree(c, px, py, h * 1.1, h * 0.8, L.foliage, L.trunk, rp);
    }
 
    // foreground mounds
    const mound = (cx, w, top, shade) => {
      const g = c.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, rgb(mixC(L.groundTop, L.groundShade, 0.25 + shade))); g.addColorStop(0.5, rgb(mixC(L.groundShade, L.groundTop, 0.1))); g.addColorStop(1, rgb(mulC(L.groundShade, 0.55)));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(cx - w, H);
      c.bezierCurveTo(cx - w * 0.9, top + (H - top) * 0.2, cx - w * 0.3, top, cx, top);
      c.bezierCurveTo(cx + w * 0.4, top, cx + w * 0.9, top + (H - top) * 0.25, cx + w, H); c.closePath(); c.fill();
      if (L.dark > 0.3) {
        const a = 0.7 * smooth(0.3, 0.9, L.dark) * (L.winter ? 1 : 0.5);
        const sg = c.createLinearGradient(0, top, 0, top + (H - top) * 0.55);
        sg.addColorStop(0, rgb(L.rim, a)); sg.addColorStop(1, rgb(L.rim, 0));
        c.strokeStyle = sg; c.lineWidth = Math.max(1.5, sc * 2.2);
        c.beginPath(); c.moveTo(cx - w, H);
        c.bezierCurveTo(cx - w * 0.9, top + (H - top) * 0.2, cx - w * 0.3, top, cx, top);
        c.bezierCurveTo(cx + w * 0.4, top, cx + w * 0.9, top + (H - top) * 0.25, cx + w, H); c.stroke();
      }
    };
    mound(W * 0.18, W * 0.42, H * 0.9, 0.05);
    mound(W * 0.82, W * 0.4, H * 0.925, 0.0);
    mound(W * 0.5, W * 0.34, H * 0.96, -0.05);
    backCv = cv;
 
    // foreground tree: broad trunk with long forking branches (sways in the wind)
    const [tcv, tc] = mk(W, H);
    drawBranchTree(tc, W * 0.07, H * 1.03, H * 0.6, L, rng(99));
    treeCv = tcv;
 
    // vignette
    const [vcv, vc] = mk(W, H);
    const vg = vc.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.78);
    vg.addColorStop(0, "rgba(6,6,24,0)"); vg.addColorStop(1, `rgba(6,6,24,${0.3 + 0.25 * L.dark})`);
    vc.fillStyle = vg; vc.fillRect(0, 0, W, H);
    vigCv = vcv;
  }
 
  function buildClouds() {
    const e = env;
    const n = e.type === "clear" ? 0 : Math.round(clamp(1 + e.cover * 7, 1, 9));
    const r = rng(1234);
    const sprites = [0, 1, 2, 3].map((i) => makeCloudSprite(L.cloudLight, L.cloudDark, 100 + i * 17));
    clouds = [];
    for (let i = 0; i < n; i++) {
      const w = W * (0.55 + r() * 0.7);
      clouds.push({
        spr: sprites[i % 4], w, h: w * 0.36,
        x: r() * (W + w) - w * 0.5, y: H * (0.03 + r() * (0.12 + e.cover * 0.3)),
        v: (4 + e.wind * 3) * (0.5 + r()) * sc,
        a: clamp(0.35 + e.cover * 0.65 * (0.6 + r() * 0.4), 0, 1),
      });
    }
    fogSpr = makeFogSprite(e.dust ? mixC([210, 180, 130], L.fogC, 0.3) : L.fogC, 5);
  }
 
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W = rect.width; H = rect.height;
    // Cap the backing-store size: full-resolution canvases are too heavy for phones (several full-screen
    // composites per frame). Never below 1x, never above 2x, and ~450k pixels total where the screen allows it.
    dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(450000 / (W * H))));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    sc = H / 640;
    const r = rng(5); stars = [];
    const n = Math.round((W * H) / 2200);
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H * 0.52;
      if (Math.hypot(x - W * 0.8, y - H * 0.15) < W * 0.1) continue;
      stars.push({ x, y, s: 0.5 + r() * 1.5, p: r() * TAU, f: 0.6 + r() * 1.6 });
    }
    drops = []; flakes = []; smoke = []; streaks = []; leaves = []; splashes = []; flies = [];
    lookKey = ""; relook(true);
    // grain tile
    const gc = document.createElement("canvas"); gc.width = gc.height = 128;
    const g2 = gc.getContext("2d"), id = g2.createImageData(128, 128), rg = rng(11);
    for (let i = 0; i < id.data.length; i += 4) { const v = rg() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    g2.putImageData(id, 0, 0);
    grainPat = ctx.createPattern(gc, "repeat");
  }
 
  function relook(force) {
    if (!W) return;
    L = computeLook(env, k);
    const key = [Math.round(k * 12), L.season, env.type, Math.round(env.cover * 10), Math.round(L.fogAmt * 3), env.dust, Math.round(L.lights * 10), W, H].join("|");
    if (!force && key === lookKey) return;
    lookKey = key;
    renderSky(); renderBack(); buildClouds();
  }
 
  // ---- dynamic layers -----------------------------------------------------
  function drawStars() {
    if (L.stars < 0.02) return;
    ctx.fillStyle = "#e8eeff";
    for (const s of stars) {
      const a = L.stars * (0.35 + 0.65 * Math.abs(Math.sin(t * s.f + s.p)));
      ctx.globalAlpha = a; ctx.fillRect(s.x, s.y, s.s * sc * 1.1, s.s * sc * 1.1);
    }
    ctx.globalAlpha = 1;
  }
 
  function drawAurora() {
    const amt = L.aurora;
    if (amt < 0.02) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const bands = [
      { y: 0.2, h: 0.2, col: [60, 255, 160], sp: 0.22, f: 0.011, ph: 0 },
      { y: 0.26, h: 0.16, col: [110, 190, 255], sp: 0.17, f: 0.015, ph: 2 },
      { y: 0.16, h: 0.14, col: [170, 100, 255], sp: 0.13, f: 0.009, ph: 4 },
    ];
    for (const b of bands) {
      for (let x = 0; x <= W; x += 4) {
        const s = x * b.f * (360 / W);
        const wob = Math.sin(s + t * b.sp + b.ph) * 0.5 + Math.sin(s * 2.3 - t * b.sp * 1.3 + b.ph) * 0.3;
        const top = H * (b.y - b.h * (0.55 + 0.45 * wob));
        const bot = H * (b.y + 0.05 + 0.02 * wob);
        const nz = noise1(x * 0.006 + t * 0.15 + b.ph * 10, 3);
        const a = amt * (0.07 + 0.15 * nz);
        const g = ctx.createLinearGradient(0, top, 0, bot);
        g.addColorStop(0, rgb(b.col, 0)); g.addColorStop(0.6, rgb(b.col, a)); g.addColorStop(1, rgb(b.col, 0));
        ctx.fillStyle = g; ctx.fillRect(x, top, 4, bot - top);
      }
    }
    ctx.restore();
  }
 
  function drawClouds(dt) {
    for (const c of clouds) {
      c.x += c.v * dt;
      if (c.x > W + c.w * 0.3) c.x = -c.w * 1.1;
      ctx.globalAlpha = c.a; ctx.drawImage(c.spr, c.x, c.y, c.w, c.h);
    }
    ctx.globalAlpha = 1;
  }
 
  function drawTree() {
    if (!treeCv) return;
    const amp = Math.min(0.06, env.wind * 0.0038);
    const sway = amp * (0.6 + 0.4 * Math.sin(t * 1.6) + 0.25 * Math.sin(t * 3.9)) + 0.004 * Math.sin(t * 0.8);
    ctx.save(); ctx.translate(W * 0.07, H * 1.03); ctx.rotate(sway);
    ctx.drawImage(treeCv, -W * 0.07, -H * 1.03, W, H); ctx.restore();
  }
 
  function drawFireflies(dt) {
    const ssn = L.season;
    const on = (ssn === "summer" || ssn === "spring") && L.k > 0.55 && env.cover < 0.75 && !env.wet && env.type !== "fog";
    const target = on ? Math.round((16 * W * H) / (360 * 640)) : 0;
    while (flies.length < target) flies.push({ x: Math.random() * W, y: H * (0.64 + Math.random() * 0.3), a: Math.random() * TAU, ph: Math.random() * TAU, sp: (8 + Math.random() * 10) * sc });
    flies.length = Math.min(flies.length, target);
    if (!flies.length) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const f of flies) {
      f.a += (Math.random() - 0.5) * dt * 5; f.x += Math.cos(f.a) * f.sp * dt; f.y += Math.sin(f.a) * f.sp * dt * 0.6;
      if (f.x < 0) f.x += W; else if (f.x > W) f.x -= W;
      f.y = clamp(f.y, H * 0.62, H * 0.95);
      const al = (0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(t * 1.6 + f.ph)), 2)) * smooth(0.55, 0.9, L.k);
      const r = 7 * sc + 2;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, `rgba(210,255,140,${al})`); g.addColorStop(1, "rgba(210,255,140,0)");
      ctx.fillStyle = g; ctx.fillRect(f.x - r, f.y - r, 2 * r, 2 * r);
    }
    ctx.restore();
  }
 
  function drawDrifters(dt) {
    const ssn = L.season;
    const n = ssn === "autumn" ? Math.round(9 + env.wind * 1.2) : ssn === "spring" ? 10 : ssn === "summer" && env.wind >= 9 ? 6 : 0;
    const cols = ssn === "autumn" ? [[226, 150, 50], [200, 96, 44], [232, 184, 60], [168, 67, 31]] : ssn === "spring" ? [[255, 196, 214], [255, 232, 240]] : [[100, 175, 80], [70, 145, 70]];
    while (leaves.length < n) leaves.push({ x: Math.random() * W, y: Math.random() * H * 0.75, ph: Math.random() * TAU, v: (14 + Math.random() * 22) * sc, c: cols[(Math.random() * cols.length) | 0], sz: 1 + Math.random() * 0.8 });
    leaves.length = Math.min(leaves.length, n);
    for (const p of leaves) {
      p.y += p.v * dt * (ssn === "spring" ? 0.7 : 1);
      p.x += ((8 + env.wind * 9) * sc * (0.5 + p.sz * 0.4) + Math.sin(t * 1.7 + p.ph) * 16 * sc) * dt;
      if (p.y > H * (0.82 + (p.ph % 1) * 0.14) || p.x > W + 12) { p.x = -10 - Math.random() * W * 0.3; p.y = Math.random() * H * 0.5; }
      ctx.fillStyle = rgb(L.tint(p.c), 0.92); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t * 2.5 + p.ph);
      const lw = (ssn === "spring" ? 2.4 : 3.6) * Math.max(0.8, sc) * p.sz;
      ctx.beginPath(); ctx.ellipse(0, 0, lw, lw * 0.5, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
 
  function glowAt(x, y, rx, ry, col, a) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, rgb(col, a)); g.addColorStop(0.4, rgb(col, a * 0.35)); g.addColorStop(1, rgb(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
  }
  function drawGlows() {
    const lit = L.lights;
    if (lit < 0.03) return;
    const fl = 0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const { x, y, s } = cabin, warm = [255, 150, 60];
    // pool of light on the ground in front of the porch
    glowAt(x - 18 * s, y + 7 * s, 100 * s, 24 * s, warm, 0.5 * lit * fl);
    glowAt(x + 28 * s, y + 5 * s, 70 * s, 14 * s, warm, 0.22 * lit * fl);
    for (const [lx, ly, lr] of CABIN_LIGHTS) glowAt(x + lx * s, y + ly * s, lr * s * 1.7, lr * s * 1.7, warm, 0.28 * lit * fl);
    ctx.restore();
  }
 
  function drawSmoke(dt) {
    const on = env.temp <= 14 || L.k > 0.4;
    const cx = cabin.x + 31 * cabin.s, cy = cabin.y - 92 * cabin.s;
    if (on) { smokeAcc += dt * 5; while (smokeAcc > 1) { smokeAcc -= 1; smoke.push({ x: cx + (Math.random() - 0.5) * 2 * sc, y: cy, a: 0, ph: Math.random() * TAU }); } }
    const col = mixC([232, 232, 242], [150, 160, 215], smooth(0.2, 0.9, L.k));
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.a += dt / 5;
      if (p.a >= 1) { smoke.splice(i, 1); continue; }
      p.y -= dt * (26 - p.a * 10) * sc;
      p.x += dt * (env.wind * 5 * (0.4 + p.a) + Math.sin(t * 1.3 + p.ph) * 5) * sc;
      const r = (3 + p.a * 14) * sc * (cabin.s * 1.15);
      const al = (1 - p.a) * 0.34 * (p.a < 0.08 ? p.a / 0.08 : 1);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, rgb(col, al)); g.addColorStop(1, rgb(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    }
  }
 
  function drawFog(dt) {
    const amt = env.type === "fog" ? 0.62 : env.mist ? 0.25 : env.wet ? 0.12 : 0;
    if (!amt || !fogSpr) return;
    const ys = [0.56, 0.66, 0.76, 0.86, 0.95];
    for (let i = 0; i < ys.length; i++) {
      const w = W * (1.5 + i * 0.15), h = H * (0.2 + i * 0.03);
      const off = ((t * (5 + i * 3 + env.wind * 3) * sc) % w + w) % w;
      ctx.globalAlpha = amt * (0.55 + 0.1 * i);
      for (let x = -off; x < W; x += w) ctx.drawImage(fogSpr, x, H * ys[i] - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
  }
 
  function drawRain(dt) {
    if (!env.wet) { drops.length = 0; splashes.length = 0; return; }
    const area = (W * H) / (360 * 640);
    const target = Math.round((env.type === "drizzle" ? 60 + 80 * env.intensity : env.type === "storm" ? 380 : 90 + 220 * env.intensity) * area);
    const vx = env.wind * 16 * sc, base = (env.type === "drizzle" ? 330 : 720) * sc;
    const spawn = (p, any) => {
      p.z = Math.random(); p.v = base * (0.75 + 0.5 * p.z);
      p.y = any ? Math.random() * H : -Math.random() * 60;
      p.x = Math.random() * (W + 200) - 100; p.end = H * (0.7 + p.z * 0.27); p.l = (10 + 16 * p.z) * sc;
      if (any && p.y > p.end) p.y = Math.random() * p.end;
      return p;
    };
    while (drops.length < target) drops.push(spawn({}, true));
    drops.length = Math.min(drops.length, target);
    ctx.lineCap = "round";
    for (const band of [0, 1]) {
      ctx.strokeStyle = band ? "rgba(200,222,255,0.55)" : "rgba(170,196,240,0.3)";
      ctx.lineWidth = (band ? 1.3 : 0.9) * Math.max(0.8, sc);
      ctx.beginPath();
      for (const p of drops) {
        if ((p.z > 0.5) !== !!band) continue;
        p.y += p.v * dt; p.x += vx * dt;
        if (p.y >= p.end) {
          if (splashes.length < 140 && p.z > 0.2) splashes.push({ x: p.x, y: p.end, a: 0, z: p.z });
          spawn(p, false); continue;
        }
        const k2 = p.l / p.v;
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - vx * k2, p.y - p.l);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(210,228,255,0.5)"; ctx.lineWidth = 0.9;
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]; s.a += dt * 4.5;
      if (s.a >= 1) { splashes.splice(i, 1); continue; }
      ctx.globalAlpha = (1 - s.a) * 0.7;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, (2 + 6 * s.a) * (0.5 + s.z) * sc, (1 + 2 * s.a) * (0.5 + s.z) * sc, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
 
  function drawSnow(dt) {
    if (env.type !== "snow") { flakes.length = 0; return; }
    const area = (W * H) / (360 * 640);
    const target = Math.round((80 + 220 * env.intensity) * area);
    while (flakes.length < target) flakes.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), ph: Math.random() * TAU });
    flakes.length = Math.min(flakes.length, target);
    const nightK = smooth(0.4, 0.9, L.k);
    ctx.fillStyle = rgb(mixC([255, 255, 255], [225, 232, 255], nightK));
    for (const p of flakes) {
      const vy = (22 + 62 * p.z) * sc * (0.7 + 0.6 * env.intensity);
      p.y += vy * dt;
      p.x += (env.wind * 9 * sc * (0.4 + p.z) + Math.sin(t * 1.2 + p.ph) * 14 * sc * (0.3 + p.z)) * dt;
      if (p.y > H * (0.74 + p.z * 0.26)) { p.y = -4; p.x = Math.random() * W; }
      if (p.x > W + 5) p.x -= W + 10; else if (p.x < -5) p.x += W + 10;
      const r = (0.7 + 2.2 * p.z) * Math.max(0.8, sc);
      ctx.globalAlpha = 0.45 + 0.5 * p.z;
      if (r < 1.6) ctx.fillRect(p.x, p.y, r * 1.4, r * 1.4);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
 
  function drawWind(dt) {
    const target = env.windy ? Math.round(clamp((env.wind - 5) * 1.3, 3, 18)) : 0;
    while (streaks.length < target) streaks.push({ x: -Math.random() * W, y: H * (0.1 + Math.random() * 0.75), len: (40 + Math.random() * 90) * sc, v: (180 + env.wind * 28 + Math.random() * 120) * sc, ph: Math.random() * TAU });
    streaks.length = Math.min(streaks.length, target);
    ctx.lineCap = "round";
    for (const p of streaks) {
      p.x += p.v * dt;
      if (p.x - p.len > W) { p.x = -Math.random() * 120 * sc; p.y = H * (0.1 + Math.random() * 0.75); }
      const g = ctx.createLinearGradient(p.x - p.len, 0, p.x, 0);
      g.addColorStop(0, "rgba(235,242,255,0)"); g.addColorStop(1, `rgba(235,242,255,${L.winter ? 0.28 : 0.2})`);
      ctx.strokeStyle = g; ctx.lineWidth = 1.2 * Math.max(0.8, sc);
      ctx.beginPath(); ctx.moveTo(p.x - p.len, p.y + Math.sin(p.ph) * 4); ctx.quadraticCurveTo(p.x - p.len * 0.4, p.y + Math.sin(p.ph + t * 2) * 6, p.x, p.y); ctx.stroke();
    }
  }
 
  function drawLightning(dt) {
    if (env.type !== "storm") { bolt = null; flash = Math.max(0, flash - dt * 4); return; }
    nextBolt -= dt;
    if (nextBolt <= 0) {
      nextBolt = 2.5 + Math.random() * 5;
      const pts = [[W * (0.15 + 0.7 * Math.random()), H * 0.08]];
      const end = H * (0.55 + Math.random() * 0.12);
      while (pts[pts.length - 1][1] < end) { const p = pts[pts.length - 1]; pts.push([p[0] + (Math.random() - 0.5) * 34 * sc, p[1] + (10 + Math.random() * 22) * sc]); }
      const br = []; // one fork
      const f = pts[(pts.length * 0.4) | 0]; let q = f.slice();
      for (let i = 0; i < 6; i++) { q = [q[0] + (6 + Math.random() * 14) * sc * (Math.random() < 0.5 ? -1 : 1), q[1] + (8 + Math.random() * 14) * sc]; br.push(q); }
      bolt = { pts, br: [f, ...br], age: 0 };
    }
    let on = false;
    if (bolt) { bolt.age += dt; on = bolt.age < 0.1 || (bolt.age > 0.18 && bolt.age < 0.28); if (bolt.age > 0.5) bolt = null; }
    flash = on ? 1 : Math.max(0, flash - dt * 3.2);
    if (on && bolt) {
      ctx.save(); ctx.lineJoin = "round"; ctx.shadowColor = "#9db0ff"; ctx.shadowBlur = 16 * sc;
      for (const [pts, w] of [[bolt.pts, 2.2], [bolt.br, 1.2]]) {
        ctx.strokeStyle = "rgba(245,248,255,0.96)"; ctx.lineWidth = w * Math.max(0.8, sc);
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      }
      ctx.restore();
    }
    if (flash > 0.01) { ctx.fillStyle = `rgba(205,215,255,${flash * 0.38})`; ctx.fillRect(0, 0, W, H); }
  }
 
  function post() {
    ctx.drawImage(vigCv, 0, 0, W, H);
    if (grainPat) {
      if ((grainTick++ & 1) === 0) grainOff = [Math.random() * 128, Math.random() * 128];
      ctx.save(); ctx.translate(-grainOff[0], -grainOff[1]); ctx.globalAlpha = 0.055; ctx.fillStyle = grainPat;
      ctx.globalCompositeOperation = "overlay"; ctx.fillRect(0, 0, W + 128, H + 128); ctx.restore();
    }
  }
 
  function frame(dt) {
    t += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(skyCv, 0, 0, W, H);
    drawStars(); drawAurora(); drawClouds(dt);
    ctx.drawImage(backCv, 0, 0, W, H);
    drawGlows(); drawSmoke(dt); drawTree(); drawFireflies(dt);
    drawFog(dt); drawRain(dt); drawSnow(dt); drawWind(dt); drawDrifters(dt); drawLightning(dt);
    post();
  }
 
  function loop(now) {
    if (destroyed) return;
    raf = requestAnimationFrame(loop);
    if (!visible || !W) { last = now; return; }
    const gap = 1000 / (opt.fps || 30);
    if (now - last < gap - 2) return;
    const dt = Math.min(0.06, (now - last) / 1000 || 0.016);
    last = now; frame(dt);
  }
  function still() { if (W) { t = 3; for (let i = 0; i < 30; i++) frame(0.05); } }
 
  // ---- public API ---------------------------------------------------------
  function update(next = {}) {
    opt = { ...next };
    env = makeEnv(opt);
    k = resolveTime(opt);
    relook(false);
    if (reduceMotion) still();
  }
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { resize(); if (reduceMotion) still(); }) : null;
  ro && ro.observe(canvas);
  const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
  io && io.observe(canvas);
 
  opt = { ...initial }; env = makeEnv(opt); k = resolveTime(opt);
  resize();
  if (!reduceMotion) raf = requestAnimationFrame(loop);
  return { update, destroy() { destroyed = true; cancelAnimationFrame(raf); ro && ro.disconnect(); io && io.disconnect(); } };
}
 
// === ENGINE END =============================================================
 
/**
 * Props
 *   temp          °C (<= 1°C or snowing = winter with snow on the ground)
 *   season        optional "winter"|"spring"|"summer"|"autumn"; default: from the date
 *                 (month 0-11 / lat < 0 for the southern hemisphere) corrected by temp
 *   humidity      %  (>= 92 adds light mist)
 *   windSpeed     m/s (sways the trees, bends the smoke; >= 7 adds wind streaks)
 *   description   weather text from the backend ("light rain", "небольшой снег")
 *   isNight | icon ("10n") | dt + sunrise + sunset | timeOfDay ("day"|"dusk"|"night")
 *   condition     optional override: clear | clouds | rain | drizzle | storm | snow | fog
 *   fps           frame rate (default 30)
 */
export interface WeatherSceneProps {
  temp?: number;
  humidity?: number;
  windSpeed?: number;
  description?: string;
  isNight?: boolean;
  icon?: string;
  dt?: number;
  sunrise?: number;
  sunset?: number;
  timeOfDay?: "day" | "dusk" | "night";
  condition?: "clear" | "clouds" | "rain" | "drizzle" | "storm" | "snow" | "fog";
  season?: "winter" | "spring" | "summer" | "autumn";
  month?: number;
  lat?: number;
  fps?: number;
  className?: string;
  style?: CSSProperties;
}
 
export default function WeatherScene({
  temp, humidity, windSpeed, description, isNight, icon, dt, sunrise, sunset, timeOfDay,
  condition, season, month, lat, fps = 30, className, style,
}: WeatherSceneProps) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const props = { temp, humidity, windSpeed, description, isNight, icon, dt, sunrise, sunset, timeOfDay, condition, season, month, lat, fps };
  const latest = useRef(props);
  latest.current = props;
 
  useEffect(() => {
    const scene = createWeatherScene(canvasRef.current, latest.current);
    sceneRef.current = scene;
    return () => scene.destroy();
  }, []);
 
  useEffect(() => {
    sceneRef.current?.update(latest.current);
  }, [temp, humidity, windSpeed, description, isNight, icon, dt, sunrise, sunset, timeOfDay, condition, season, month, lat, fps]);
 
  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={`${description || condition || "Weather"} at a cabin`}
      style={{ display: "block", width: "100%", height: "100%", borderRadius: 16, background: "#0a0f1e", ...style }}
    />
  );
}
 