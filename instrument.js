import catalog from "./catalog.json";
const $ = (id) => document.getElementById(id);
const hosts = Object.keys(catalog),
  tau = Math.PI * 2;
const stage = $("sky"),
  tracks = $("tracks"),
  wave = $("wave");
const hues = [
  "#db9370",
  "#bfceb5",
  "#60c9bf",
  "#fe9567",
  "#ceaa73",
  "#9ba6da",
  "#c2e8d8",
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let replay = null;
let system = 0,
  selected = [2, 3],
  rot = 0,
  zoom = 1,
  w,
  h,
  nodes = [],
  angles = [],
  drag = null;
let playing = false,
  audio,
  gain,
  speed = 1,
  muted = false,
  time = 0,
  last = 0,
  focus = 0;
const data = () => replay?.rows || catalog[hosts[system]],
  letter = (i) => data()[i].pl_name.slice(-1),
  period = (i) => data()[i].pl_orbper;
export const pair = () => selected.map((i) => data()[i]);
export const host = () => hosts[system];
export function nearest() {
  if (replay) return replay.ratio;
  const [a, b] = pair(),
    r = b.pl_orbper / a.pl_orbper;
  let best = Infinity,
    p = 2,
    q = 1;
  for (let j = 1; j <= 8; j++)
    for (let i = j + 1; i <= 32; i++) {
      const error = Math.abs(i / j - r);
      if (error < best) {
        best = error;
        p = i;
        q = j;
      }
    }
  return [p, q];
}
// Procedural, illustrated worlds. Light follows each world's direction to the star.
function sphere(color, index) {
  const sun = index < 0,
    n = sun ? 380 : 210,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d"),
    image = ctx.createImageData(n, n);
  const base = color.match(/\w\w/g).map((x) => parseInt(x, 16));
  let seed = index + 56;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const map = Float32Array.from({ length: 65536 }, () => random() - 0.5);
  function noise(x, y) {
    let a = Math.floor(x),
      b = Math.floor(y),
      u = x - a,
      v = y - b;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const i = 256 * b + a;
    return (
      (1 - v) * (map[i & 65535] * (1 - u) + map[(i + 1) & 65535] * u) +
      v * (map[(i + 256) & 65535] * (1 - u) + map[(i + 257) & 65535] * u)
    );
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * 2) / n - 1,
        y = ((j + 0.5) * 2) / n - 1,
        r = x * x + y * y;
      if (r >= 1) continue;
      const z = Math.sqrt(1 - r),
        u = Math.atan2(x, z),
        v = Math.asin(y),
        k = 4 * (j * n + i);
      let cloud = 0;
      for (let octave = 1; octave < 65; octave *= 2)
        cloud += noise(u * octave * 3, v * octave * 3) / Math.pow(octave, 0.54);
      const band =
        Math.sin(38 * v + cloud * 3 + Math.sin(u * 3 + index) * 2) +
        0.6 * Math.sin(71 * v + cloud * 5);
      const light = Math.pow(
        Math.max(0, -0.82 * x - 0.18 * y + 0.46 * z),
        0.55,
      );
      const haze = (1 - z) ** 3,
        grain = random() - 0.5;
      for (let c = 0; c < 3; c++) {
        const terrain =
          base[c] *
          (1 + cloud * 0.62 + grain * 0.15 + band * (index % 2 ? 0.075 : 0.16));
        image.data[k + c] = sun
          ? [280, 209, 119][c] +
            (cloud * 0.7 + grain * 0.3 + noise(x * 82, y * 82) * 0.45) *
              [50, 89, 95][c] +
            z * 47 -
            haze * 52
          : [4, 13, 18][c] +
            terrain * (0.055 + light * 1.04) +
            haze * (40 + 145 * light) +
            light ** 5 * 34;
      }
      image.data[k + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
const surfaces = hues.map(sphere);
$("sun").append(sphere("#fff9cc", -1));
function fit(canvas, width, height) {
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  return ctx;
}
let ctx,
  osc,
  orbits = [],
  pulses = [],
  exact = false;
function resize() {
  w = stage.clientWidth;
  h = stage.clientHeight;
  tracks.style.cssText = "left:0;top:0;width:" + w + "px;height:" + h + "px";
  ctx = fit(tracks, w, h);
  osc = fit(wave, wave.clientWidth, wave.clientHeight);
  layout();
}
function layout() {
  const small = w <= 700,
    cx = w * 0.5,
    cy = h * (small ? 0.565 : 0.52),
    scale = Math.min(w / 1350, h / 610);
  const star = small ? Math.min(71, w * 0.16) : Math.min(162, 125 * scale);
  $("sun").style.cssText =
    "left:" +
    cx +
    "px;top:" +
    cy +
    "px;width:" +
    star +
    "px;height:" +
    star +
    "px;--size:" +
    star +
    "px";
  ctx.clearRect(0, 0, w, h);
  const count = nodes.length;
  for (let i = count - 1; i >= 0; i--) {
    const t = i / (count - 1),
      rx = w * (small ? 0.165 + 0.252 * t : 0.119 + 0.305 * t) * zoom,
      ry = h * (small ? 0.119 + 0.23 * t : 0.135 + 0.27 * t) * zoom;
    const tilt = small ? -0.18 : (-0.34 * h) / w,
      a = angles[i] + rot;
    const dx = rx * Math.cos(a),
      dy = ry * Math.sin(a) + tilt * dx;
    orbits[i] = { cx, cy, tilt, rx, ry };
    const slot = selected.indexOf(i),
      tint = slot === 0 ? "#d4ff98" : "#ff9d80";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, tilt, 0, 1, 0, 0);
    ctx.strokeStyle = slot < 0 ? "#e3f5df67" : tint;
    ctx.lineWidth = slot < 0 ? 0.85 : 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, tau);
    ctx.stroke();
    if (slot >= 0) {
      ctx.fillStyle = tint;
      for (let j = 0; j < 80; j++) {
        const b = (j * tau) / 80 + rot;
        ctx.fillRect(rx * Math.cos(b) - 0.7, ry * Math.sin(b) - 0.7, 1.4, 1.4);
      }
    }
    const active = pulses.find((p) => p.i === i);
    if (active) {
      ctx.strokeStyle = hues[i];
      ctx.globalAlpha = active.opacity;
      ctx.shadowColor = hues[i];
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }
    ctx.restore();
    const node = nodes[i],
      size = small
        ? [21, 26, 36, 42, 28, 25, 35][i]
        : [37, 51, 76, 88, 54, 66, 86][i] * Math.max(0.58, scale);
    const radius = Math.max(small ? 34 : 36, size);
    node.style.cssText =
      "left:" +
      (cx + dx) +
      "px;top:" +
      (cy + dy) +
      "px;width:" +
      radius +
      "px;height:" +
      radius +
      "px;--size:" +
      size +
      "px;--tint:" +
      (slot < 0 ? "#fff" : tint) +
      ";z-index:" +
      (slot < 0 ? 1 : 2);
    surfaces[i].style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
  }
}
function anglesReset() {
  angles = (
    w <= 700
      ? [210, 51, 145, 326, 83, 255, 15]
      : [214, 50, 158, 335, 103, 266, 13]
  ).map((a) => (a * tau) / 360);
}
function compare() {
  const [p, q] = nearest();
  $("compare").textContent = exact ? "IDEAL " + p + ":" + q : "CATALOG";
  $("compare").setAttribute("aria-pressed", String(exact));
}
$("compare").onclick = () => {
  exact = !exact;
  compare();
  time = 0;
  if (!playing) toggle();
  else selected.forEach(tone);
};
function refresh() {
  $("hint").textContent = replay
    ? "Score playback · " + replay.id + " · select a new pair to exit"
    : "Pick two planets. Hear their orbital rhythm.";
  $("source").textContent = replay
    ? "FINALIZED PERIODS · RESET ↺"
    : "NASA EXOPLANET ARCHIVE";
  exact = false;
  compare();
  $("number").textContent = "SYSTEM 0" + (system + 1) + " / 04";
  document.querySelector("h1").textContent = host();
  nodes.forEach((n, i) => {
    const index = selected.indexOf(i);
    n.classList.toggle("on", index >= 0);
    n.title = data()[i].pl_name + " · " + period(i) + " days";
    n.setAttribute("aria-label", n.title);
    n.setAttribute("aria-pressed", String(index >= 0));
    n.querySelector("span").innerHTML =
      letter(i) +
      (index >= 0 ? "<small>" + period(i).toFixed(3) + " d</small>" : "");
  });
  selected.forEach((i, j) => {
    $(j ? "outer" : "inner").innerHTML =
      "<small>◉ " +
      (j ? "OUTER" : "INNER") +
      "</small><strong>" +
      letter(i) +
      '</strong><span class="period">' +
      period(i).toFixed(4) +
      " d</span>";
  });
  $("target").textContent = nearest().join(" : ");
  layout();
  trace();
}
function choose(i) {
  tone(i);
  if (selected.includes(i)) {
    focus = selected.indexOf(i);
    return;
  }
  replay = null;
  selected[focus] = i;
  selected.sort((a, b) => a - b);
  focus = 1 - selected.indexOf(i);
  refresh();
}
export function switchSystem(index, pick) {
  replay = null;
  system = (index + hosts.length) % hosts.length;
  rot = 0;
  zoom = 1;
  $("zoom").value = 100;
  focus = 0;
  time = 0;
  orbits = [];
  pulses = [];
  selected = pick || [2, 3];
  $("worlds").replaceChildren();
  nodes = data().map((d, i) => {
    const n = document.createElement("button");
    n.className = "world";
    n.setAttribute("aria-label", d.pl_name + ", " + period(i) + " days");
    n.title = d.pl_name + " · " + period(i) + " days";
    n.append(surfaces[i], document.createElement("span"));
    n.onclick = () => choose(i);
    $("worlds").append(n);
    return n;
  });
  anglesReset();
  refresh();
}
export function resetReplay() {
  if (!replay) return false;
  switchSystem(system, selected);
  return true;
}
export function replayBand() {
  return replay?.bps || 100;
}
export function recall(s, id) {
  const i = hosts.indexOf(s.host),
    ids = s.targets.map((x) =>
      catalog[s.host].findIndex((r) => r.pl_name === x),
    );
  if (i < 0 || ids.includes(-1))
    throw Error("Pair not available in the listening catalog.");
  if (ids[0] >= ids[1]) throw Error("The submitted pair is in reverse order.");
  switchSystem(i, ids);
  if (s.bounds) {
    const rows = structuredClone(catalog[s.host]);
    ids.forEach((pos, j) => (rows[pos].pl_orbper = s.bounds[j][1] / s.scale));
    replay = { rows, id, bps: s.bps, ratio: s.ratio };
    refresh();
  }
}
export function menu(slot) {
  const opposite = selected[1 - slot];
  return data().map((d, i) => ({
    title: d.pl_name + " · " + period(i) + " d",
    disabled: slot ? i <= opposite : i >= opposite,
    act: () => {
      replay = null;
      selected[slot] = i;
      focus = 1 - slot;
      tone(i);
      refresh();
    },
  }));
}
$("prev").onclick = () => switchSystem(system - 1);
$("next").onclick = () => switchSystem(system + 1);
function setZoom(v) {
  $("zoom").value = v;
  zoom = Number($("zoom").value) / 100;
  layout();
}
$("zoom").oninput = (e) => setZoom(e.target.value);
$("zoomIn").onclick = () => setZoom(zoom * 100 + 10);
$("zoomOut").onclick = () => setZoom(zoom * 100 - 10);
$("home").onclick = () => {
  rot = 0;
  anglesReset();
  setZoom(100);
};
stage.onpointerdown = (e) => {
  if (e.target.closest("button,input")) return;
  initAudio();
  stage.setPointerCapture(e.pointerId);
  drag = { origin: e.clientX, rot, last: distances(e), hits: [] };
};
function distances(e) {
  const box = stage.getBoundingClientRect();
  return orbits.map(({ cx, cy, tilt, rx, ry }) => {
    const x = e.clientX - box.left - cx,
      y = e.clientY - box.top - cy;
    return Math.hypot(x / rx, (y - tilt * x) / ry) - 1;
  });
}
stage.onpointermove = (e) => {
  if (!drag) return;
  const now = performance.now(),
    dist = distances(e);
  dist.forEach((r, i) => {
    if (r * drag.last[i] < 0 && now - (drag.hits[i] || -500) > 220) {
      drag.hits[i] = now;
      tone(i);
    }
  });
  drag.last = dist;
  rot = drag.rot + ((e.clientX - drag.origin) * tau) / w;
  layout();
};
stage.onlostpointercapture = () => (drag = null);
function initAudio() {
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.gain.value = muted ? 0 : 0.42;
    gain.connect(audio.destination);
  }
  audio.resume();
}
function voice(i) {
  if (exact && i === selected[1]) {
    const [p, q] = nearest();
    return (period(selected[0]) * p) / q;
  }
  return period(i);
}
function tone(i) {
  initAudio();
  if (!reduced) pulses.unshift({ i, start: performance.now(), opacity: 1 });
  let pitch =
    (Math.max(196, (50 * voice(selected[1])) / period(selected[0])) *
      period(selected[0])) /
    voice(i);
  while (pitch > 3200) pitch /= 2;
  while (pitch < 42) pitch *= 2;
  for (const harmonic of [1, 2, 3]) {
    const source = audio.createOscillator(),
      env = audio.createGain(),
      t = audio.currentTime;
    source.frequency.value = pitch * harmonic;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.37 / harmonic ** 2, t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    source.connect(env).connect(gain);
    source.start();
    source.stop(t + 1.8);
  }
}
function toggle() {
  initAudio();
  playing = !playing;
  $("soundLabel").textContent = playing ? "PAUSE DUET" : "PLAY DUET";
  $("play").setAttribute("aria-label", playing ? "Pause duet" : "Play duet");
  $("sun").setAttribute("aria-label", $("play").getAttribute("aria-label"));
  $("play")
    .querySelector("path")
    .setAttribute(
      "d",
      playing ? "M11 9h6v22h-6ZM23 9h6v22h-6Z" : "M14 9L31 20 14 31Z",
    );
  if (playing) {
    time = 0;
    last = performance.now();
    selected.forEach(tone);
  }
}
$("play").onclick = $("sun").onclick = toggle;
$("speed").onclick = () => {
  speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : speed === 2 ? 0.5 : 1;
  $("speed").textContent = speed + "×";
};
$("mute").onclick = () => {
  muted = !muted;
  if (gain) gain.gain.value = muted ? 0 : 0.42;
  $("mute").textContent = muted ? "∅" : "♫";
  $("mute").setAttribute("aria-pressed", String(muted));
};
function trace() {
  const width = wave.clientWidth,
    height = wave.clientHeight;
  osc.clearRect(0, 0, width, height);
  for (let i = 0; i < width; i += 4) {
    const k = i / width,
      r = voice(selected[1]) / period(selected[0]);
    const amp =
      0.08 +
      0.8 *
        Math.abs(
          Math.sin(k * 17 + time * 4) * Math.cos(k * 42 * r - time * 3),
        ) *
        Math.sin(k * Math.PI);
    osc.fillStyle = k < 0.5 ? "#ceff99" : "#ffac94";
    osc.fillRect(i, height * (1 - amp) * 0.5, 1.6, amp * height);
  }
}
function frame(t) {
  if (pulses.length) {
    pulses = pulses.filter((p) => (p.opacity = 1 - (t - p.start) / 650) > 0);
    if (!playing) layout();
  }
  if (playing && t - last > 25) {
    const dt = Math.min(0.15, (t - last) / 1000) * speed;
    last = t;
    const unit = period(selected[0]);
    for (let i = 0; i < angles.length; i++) {
      const cycle = (1.4 * voice(i)) / unit;
      if (!reduced) angles[i] += (tau * dt) / (cycle * 8);
      if (
        selected.includes(i) &&
        Math.floor((time + dt) / cycle) > Math.floor(time / cycle)
      )
        tone(i);
    }
    time += dt;
    layout();
    trace();
  }
  requestAnimationFrame(frame);
}
resize();
switchSystem(0);
trace();
requestAnimationFrame(frame);
window.addEventListener("resize", () => {
  const crossed = w <= 700 !== stage.clientWidth <= 700;
  resize();
  if (crossed) anglesReset();
  layout();
  trace();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && playing) toggle();
});
export { hosts };
