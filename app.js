// The page draws what the core returns and decides nothing.
//
// Each screen is a 16:9 stage. The core names the Manim clips that lead into
// it (`clips`), and this file plays them in order on the stage, then shows the
// screen's buttons over the last frame. The panels the core describes are
// still drawn in full: what a clip already shows stays in the page for screen
// readers, and becomes the visible layout if video can't play. Screens with no
// clip (what the filter learned, the debrief) are drawn
// live in the same style. Every button sends its action back through `act`,
// the core's one door. (After Peter's Mandible.)
import init, { start, act } from "./pkg/tool_shim.js?v=a651cf120e36";

const el = (id) => document.getElementById(id);
const make = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined && text !== "") node.textContent = text;
  if (cls) node.className = cls;
  return node;
};

let state = null;
let content = "";
let glossary = "";
let hints = [];
let sound = null;
let stage = null;
let audio = null;
let queue = [];
let calling = false;
const video = el("clip");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const call = (fn, ...args) => JSON.parse(fn(...args));

function send(name, value) {
  draw(call(act, JSON.stringify(state), content, glossary, name, value));
}

// A label whose text is a glossary term shows the definition on hover.
function mark(node) {
  const hint = hints.find((h) => h.term === node.textContent);
  if (hint) {
    node.dataset.term = hint.term;
    node.title = hint.definition;
  }
}

function button(a) {
  const b = make("button", "", "act");
  b.append(make("span", a.label, "label"));
  b.type = "button";
  b.dataset.tone = a.tone;
  b.dataset.action = a.name;
  b.dataset.value = a.value;
  b.disabled = !a.enabled;
  b.addEventListener("click", () => send(a.name, a.value));
  return b;
}

function row(actions, cls) {
  const box = make("div", "", cls || "choices");
  actions.forEach((a) => box.append(button(a)));
  return box;
}

// A call's voice: its rendered clip under audio/, or, until one exists, the
// stand-in tones from data/sound.json.
let voiceClip = "";
let voicePlayer = null;
function speakCall() {
  if (voicePlayer) voicePlayer.pause();
  if (!voiceClip) return boop();
  const path = "audio/" + voiceClip;
  voicePlayer = new Audio(path);
  voicePlayer.play().catch(() => {});
}
function boop() {
  if (!sound) return;
  audio = audio || new AudioContext();
  let at = audio.currentTime;
  sound.boops.forEach((b) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = sound.wave;
    osc.frequency.value = b.hz;
    gain.gain.value = sound.volume;
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    at += b.seconds;
    osc.stop(at);
    at += sound.gap;
  });
}

// ---- the clips
//
// Each clip is fetched whole and played from a blob, so it can be seeked to
// its last frame whatever the server does with range requests. `turn` drops
// the work of a screen the student has already left.

const fetched = new Map();
let turn = 0;

function fetchClip(name) {
  if (!fetched.has(name)) {
    // A path in a variable: the build stamps a version onto literal fetch paths.
    const path = "clips/" + name + ".webm";
    fetched.set(name, fetch(path).then((r) => {
      if (!r.ok) throw new Error(r.statusText);
      return r.arrayBuffer();
    }).then((bytes) => URL.createObjectURL(new Blob([bytes], { type: "video/webm" }))));
  }
  return fetched.get(name);
}

function settled() {
  document.body.dataset.playing = "false";
  el("skip").hidden = true;
  const first = document.querySelector("#panels .choices button, #panels .doors button, #panels .options button");
  if (first) first.focus({ preventScroll: true });
}

function failed() {
  document.body.dataset.video = "none";
  queue = [];
  settled();
}

function toEnd(mine) {
  video.pause();
  video.addEventListener("seeked", () => mine === turn && settled(), { once: true });
  video.currentTime = video.duration - stage.end;
}

async function load(name, jump) {
  const mine = turn;
  let url;
  try {
    url = await fetchClip(name);
  } catch (e) {
    if (mine === turn) failed();
    return;
  }
  if (mine !== turn) return;
  video.src = url;
  if (jump) {
    video.addEventListener("loadedmetadata", () => mine === turn && toEnd(mine), { once: true });
    return;
  }
  video.play().catch(() => mine === turn && skip());
}

function play(names) {
  turn += 1;
  queue = names.slice();
  queue.forEach(fetchClip);
  document.body.dataset.staged = String(queue.length > 0);
  if (!queue.length) {
    video.removeAttribute("src");
    settled();
    return;
  }
  document.body.dataset.playing = "true";
  el("skip").hidden = false;
  if (still.matches) {
    load(queue.pop(), true);
    queue = [];
    return;
  }
  load(queue.shift(), false);
  if (calling) speakCall();
}

// Jump to the last frame of the last clip.
function skip() {
  if (document.body.dataset.playing !== "true") return;
  const last = queue.pop();
  queue = [];
  if (last) load(last, true);
  else if (video.readyState) toEnd(turn);
}

video.addEventListener("ended", () => (queue.length ? load(queue.shift(), false) : settled()));
video.addEventListener("error", () => video.getAttribute("src") && failed());
el("skip").addEventListener("click", skip);
el("stage").addEventListener("click", (e) => {
  if (e.target === video || e.target === el("panels")) skip();
});

// ---- the panels

const draws = {
  brand(p, box) {
    box.append(make("h1", p.heading, "brand"), make("p", p.text, "tagline"));
  },
  doors(p, box) {
    box.append(row(p.actions, "doors"));
    if (p.text) box.append(make("p", p.text, "note-line"));
  },
  heading(p, box) {
    box.append(make("h2", p.heading));
  },
  prompt(p, box) {
    if (p.heading) box.append(make("h2", p.heading));
    const line = make("p", p.text, "prompt");
    (p.items || []).forEach((i) => line.append(make("span", i.label, "count")));
    box.append(line);
  },
  message(p, box) {
    const card = make("article", "", "card");
    card.dataset.channel = p.tone;
    card.append(make("p", p.heading, "from"));
    if (p.text) card.append(make("p", p.text, "subject"));
    const body = make("p", "", "body");
    (p.segs || []).forEach((s) => {
      const span = make(s.mark ? "mark" : "span", s.text);
      if (s.mark) span.dataset.tone = s.mark;
      body.append(span);
    });
    card.append(body);
    (p.items || []).forEach((i) => {
      const voice = make("div", "", "voice");
      const playButton = make("button", "▶", "act play");
      playButton.type = "button";
      playButton.dataset.tone = i.tone;
      playButton.setAttribute("aria-label", i.detail || i.label);
      playButton.addEventListener("click", speakCall);
      voice.append(playButton, make("span", "", "wave"));
      if (i.detail && i.tone !== "clip") voice.append(make("span", i.detail, "voice-note"));
      card.append(voice);
    });
    box.append(card);
  },
  verdict(p, box) {
    const stamp = make("p", "", "stamp");
    stamp.dataset.tone = p.tone;
    stamp.append(make("span", p.heading, "says"), make("strong", p.text));
    box.append(stamp);
  },
  choices(p, box) {
    box.append(row(p.actions));
  },
  words(p, box) {
    box.append(make("h2", p.heading));
    const chips = make("div", "", "chips");
    chips.dataset.tone = p.tone;
    (p.items || []).forEach((i, n) => {
      const chip = make("span", i.label, "chip");
      chip.style.setProperty("--n", n);
      chips.append(chip);
    });
    box.append(chips, row(p.actions));
  },
  bars(p, box) {
    box.dataset.tone = p.tone;
    box.append(make("h3", p.heading));
    (p.items || []).forEach((i, n) => {
      const bar = make("div", "", "bar");
      bar.append(make("span", i.label));
      const fill = make("i");
      fill.style.setProperty("--w", i.permille);
      fill.style.setProperty("--n", n);
      bar.append(fill);
      box.append(bar);
    });
  },
  reveal(p, box) {
    box.dataset.tone = p.tone;
    box.append(make("h2", p.heading));
    (p.items || []).forEach((i) => box.append(make("p", i.label, "answer")));
    box.append(make("p", p.text, "why"), row(p.actions));
  },
  bin(p, box) {
    box.dataset.tone = p.tone;
    const pile = make("ul", "", "pile");
    (p.items || []).forEach((i, n) => {
      const li = make("li", "");
      li.style.setProperty("--n", n);
      li.append(make("span", i.label, "what"));
      if (i.detail) {
        li.dataset.wrong = "true";
        li.append(make("strong", i.detail, "tag"));
      }
      pile.append(li);
    });
    box.append(pile, make("h3", p.heading));
  },
  note(p, box) {
    if (p.heading) box.append(make("h3", p.heading));
    if (p.text) box.append(make("p", p.text));
    if (p.actions) box.append(row(p.actions));
  },
  intro(p, box) {
    box.append(make("h2", p.heading), make("p", p.text, "lede"), row(p.actions));
  },
  question(p, box) {
    box.append(make("p", p.heading, "count"), make("h2", p.text), row(p.actions, "options"));
  },
  result(p, box) {
    box.append(make("h2", p.heading));
    (p.items || []).forEach((i) => {
      const line = make("div", "", i.tone || "score");
      line.append(make("span", i.label), make("strong", i.detail));
      box.append(line);
    });
    box.append(row(p.actions));
  },
};

function panel(p) {
  const box = make("section", "", "panel");
  box.id = p.id;
  box.dataset.kind = p.kind;
  (draws[p.kind] || draws.note)(p, box);
  return box;
}

function draw(result) {
  if (result.error) {
    el("message").textContent = result.error;
    return;
  }
  const ui = result.ok;
  state = ui.state;
  hints = ui.hints;
  document.title = ui.title;
  el("rank").textContent = ui.rank;
  el("skip").textContent = ui.skip;
  el("panels").replaceChildren(...ui.panels.map(panel));
  document.querySelectorAll("#panels h2, #panels h3, #panels button").forEach(mark);
  el("message").textContent = "";
  document.body.dataset.screen = ui.screen;
  const voiced = ui.panels.flatMap((p) => p.items || []).find((i) => i.tone === "clip");
  voiceClip = voiced ? voiced.label : "";
  if (voicePlayer) voicePlayer.pause();
  calling = ui.panels.some((p) => p.kind === "message" && p.tone === "call") && ui.clips.some((c) => c.endsWith("-in"));
  play(ui.clips);
}

async function main() {
  await init();
  content = await (await fetch("data/academy.json?v=a651cf120e36")).text();
  glossary = await (await fetch("data/glossary.md?v=a651cf120e36")).text();
  sound = await (await fetch("data/sound.json?v=a651cf120e36")).json();
  stage = await (await fetch("data/stage.json?v=a651cf120e36")).json();
  const seed = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  draw(call(start, content, glossary, seed));
  document.body.dataset.ready = "true";
}

main();
