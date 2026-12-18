/*
 * CyberCall — оверлей входящего звонка в киберпанк-стиле.
 * Этот файл собирает HTML страницы, которую показывает окно оверлея.
 * Никаких импортов: его можно открыть и в обычном браузере для предпросмотра.
 */

export interface OverlayData {
    name: string;
    sub: string;
    avatar: string;
    /** in — звонят мне, out — звоню я, talk — идёт разговор */
    mode: "in" | "out" | "talk";
    /** когда начался разговор (мс), для таймера */
    startedAt?: number;
    acceptKey: string;
    declineKey: string;
    /** compact — горизонтальная панель, big — карточка с большой аватаркой, strip — тонкая полоска */
    layout: Layout;
    /** cyber — глитч и скошенные углы, clean — спокойный скруглённый стиль */
    style?: string;
    /** предпросмотр в настройках: без скриптов, собеседник «говорит» */
    demo?: boolean;
    /** фоновое видео панели (адрес на локальном сервере) и его яркость 0…1 */
    bgVideo?: string;
    bgOpacity?: number;
    /** масштаб, 1 = 100% */
    scale: number;
    /** показывать строку субтитров и подключить распознавание речи (только для разговора) */
    subs?: boolean;
    /** call — панель звонка/собеседника, me — отдельное окно с моей панелью */
    view?: "call" | "me";
    /** в окне звонка: распознавать и мою речь с микрофона (текст уходит в моё окно) */
    own?: boolean;
    /** данные моей панели для view = "me" */
    me?: { name: string; sub: string; avatar: string; } | null;
    /** название готовой палитры или "custom" */
    theme?: string;
    /** свой акцентный цвет (#rrggbb) для палитры "custom" */
    accent?: string;
}

export type Layout = "compact" | "big" | "strip";

export function normLayout(layout?: string): Layout {
    return layout === "big" || layout === "strip" ? layout : "compact";
}

export interface Theme { label: string; accent: string; second: string; danger: string; }

export const THEMES: Record<string, Theme> = {
    neon: { label: "Неон (жёлтый и циан)", accent: "#fcee0a", second: "#00f0ff", danger: "#ff2a4f" },
    blue: { label: "Синий час", accent: "#4fc3ff", second: "#8f9bff", danger: "#ff4f7b" },
    acid: { label: "Кислота (зелёный)", accent: "#b6ff3c", second: "#3cffc0", danger: "#ff4d4d" },
    sunset: { label: "Закат (розовый и фиолетовый)", accent: "#ff5fd2", second: "#a98bff", danger: "#ff5a3c" },
    blood: { label: "Янтарь и красный", accent: "#ffb02e", second: "#ff5a4f", danger: "#e0122f" },
    mono: { label: "Монохром", accent: "#f2f5f8", second: "#9aa7b4", danger: "#ff4f5e" }
};

const HEX = /^#[0-9a-f]{6}$/i;

function toRgb(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
}

function rgbTriplet(hex: string) {
    return toRgb(hex).join(" ");
}

/** Цвет текста, который читается поверх заливки. */
function onColor(hex: string) {
    const [r, g, b] = toRgb(hex).map(v => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? "#0a0a0a" : "#ffffff";
}

/** Поворачивает оттенок, сохраняя яркость: так из одного акцента получается парный цвет. */
function rotateHue(hex: string, degrees: number) {
    const [r, g, b] = toRgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 0;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
    }
    h = ((h * 60 + degrees) % 360 + 360) % 360;
    // парный цвет делаем не темнее 55 %, иначе подписи на тёмной панели не читаются
    const l2 = Math.max(l, 0.55), c = (1 - Math.abs(2 * l2 - 1)) * sat, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l2 - c / 2;
    const [r2, g2, b2] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return "#" + [r2, g2, b2].map(v => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
}

export function resolveTheme(theme?: string, accent?: string): Theme {
    if (theme === "custom" && accent && HEX.test(accent))
        return { label: "", accent: accent.toLowerCase(), second: rotateHue(accent, 126), danger: THEMES.neon.danger };
    return THEMES[theme ?? ""] ?? THEMES.neon;
}

/** размер одной панели и поля вокруг содержимого окна */
const PANEL = { compact: { width: 520, height: 176 }, big: { width: 320, height: 470 }, strip: { width: 460, height: 84 } };
const PAD = 14, GAP = 8;
/** высота строки субтитров под панелью */
const SUBS_HEIGHT = { compact: 74, big: 118, strip: 60 };

export function clampScale(scale: number) {
    return Math.min(2, Math.max(0.5, Number(scale) || 1));
}

/** Размер одного окна оверлея: панель и, если включены субтитры, строка под ней. */
export function overlaySize(layout: string, scale: number, subs = false) {
    const key = normLayout(layout), p = PANEL[key], s = clampScale(scale);
    const height = p.height + (subs ? GAP + SUBS_HEIGHT[key] : 0);
    return { width: Math.ceil((p.width + PAD * 2) * s), height: Math.ceil((height + PAD * 2) * s) };
}

/** Длительность анимации закрытия, мс */
export const CLOSE_MS = 640;

/** Иконки кнопок (рисуются цветом текста кнопки). */
const ICON = {
    phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    hang: '<svg viewBox="0 0 24 24"><path transform="rotate(135 12 12)" d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micOff: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18"/></svg>',
    ears: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="5" height="7" rx="1.5"/><rect x="16" y="14" width="5" height="7" rx="1.5"/></svg>',
    earsOff: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="5" height="7" rx="1.5"/><rect x="16" y="14" width="5" height="7" rx="1.5"/><path d="M3 3l18 18"/></svg>',
    hide: '<svg viewBox="0 0 24 24"><path d="M5 18h14M8 10l4 4 4-4"/></svg>'
};
const toggleIcon = (on: string, off: string) => `<span class="when-on">${on}</span><span class="when-off">${off}</span>`;

function esc(s: string) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[c]!));
}

/*
 * Субтитры. Распознаём речь из общего звука компьютера, но только пока Discord сообщает,
 * что собеседник говорит (плюс короткий хвост): так звуки игры почти не попадают в текст,
 * а процессор в паузах не занят.
 */
const SUBS_SCRIPT = String.raw`
const subsEl = document.getElementById("subs"), whoEl = subsEl.querySelector(".who"), txtEl = subsEl.querySelector(".txt");
let subsTimer = 0;
const subsHideIn = ms => { clearTimeout(subsTimer); subsTimer = setTimeout(() => subsEl.classList.remove("on"), ms); };
const sendLog = text => { document.title = "cybercall:log:" + encodeURIComponent(text) + ":" + Date.now(); };
const nice = text => { text = String(text || "").trim(); return text ? text[0].toUpperCase() + text.slice(1) : ""; };

window.cyberSubsStatus = (text, hold) => {
  whoEl.textContent = ""; txtEl.textContent = text;
  subsEl.className = "subs on status";
  clearTimeout(subsTimer);
  if (hold) subsHideIn(hold);
};
const caption = (text, final) => {
  text = nice(text);
  if (!text) return;
  whoEl.textContent = document.getElementById("name").textContent;
  txtEl.textContent = text;
  subsEl.className = "subs on" + (final ? "" : " partial");
  subsHideIn(final ? 6000 : 10000);
};
// мои слова уходят в моё окно (его показывает главный процесс)
const mineShow = (who, text, status, hold, partial) => {
  document.title = "cybercall:mine:" + encodeURIComponent(JSON.stringify([who, text, !!status, hold || 0, !!partial])) + ":" + Date.now();
};
const mineCaption = (text, final) => {
  text = nice(text);
  if (text) mineShow("@", text, false, final ? 6000 : 10000, !final);
};
const mineStatus = (text, hold) => mineShow("", text, true, hold);
onSelfMuted = muted => { if (muted) mineStatus("Микрофон выключен — твоя речь не распознаётся", 4000); };

let sttModels = [];
window.cyberSubsInit = async cfg => {
  await new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = cfg.engineUrl; s.onload = ok; s.onerror = () => fail(new Error("движок не загрузился"));
    document.head.appendChild(s);
  });
  const list = cfg.models || [{ lang: "ru", url: cfg.modelUrl }];
  // если модель не поднялась, движок может молчать вечно — поэтому ждём не дольше двух минут
  sttModels = await Promise.race([
    Promise.all(list.map(async m => ({ lang: m.lang, model: await Vosk.createModel(m.url, -1) }))),
    new Promise((_, fail) => setTimeout(() => fail(new Error("модель не загрузилась")), 120000))
  ]);
};

/*
 * Фразы с низкой уверенностью распознавателя — чаще всего шум, игра или чужой язык.
 * Их не показываем. Если включены оба языка, одну и ту же фразу распознают обе модели,
 * и показывается вариант той, что уверена сильнее.
 */
const MIN_CONF = 0.45;
const confOf = r => {
  const words = r.result || [];
  return words.length ? words.reduce((a, w) => a + w.conf, 0) / words.length : 0;
};

/*
 * Один слушатель = один поток звука со своими распознавателями (по одному на язык).
 * signal() возвращает { on, ever, blocked }: говорит ли человек по данным Discord, приходил ли
 * этот сигнал хоть раз, и запрещено ли слушать (микрофон выключен). Если Discord сигнал ни разу
 * не прислал, ориентируемся на громкость.
 */
/*
 * Точное распознавание (Whisper small). Vosk даёт текст сразу, пока человек говорит, а когда
 * реплика закончилась, её звук целиком уходит в Whisper, и его вариант заменяет черновик.
 * Whisper работает в отдельном потоке и обрабатывает реплики по очереди.
 */
let asr = null;
const asrQueue = [];
let asrBusy = false;
const asrStats = { done: 0, ms: 0, skipped: 0 };
// фразы, которые Whisper «слышит» в шуме и тишине
const HALLUCINATIONS = /^(продолжение следует|субтитры (сделал|создавал|делал)|редактор субтитров|спасибо за просмотр|thank you( for watching)?|thanks for watching|you|bye|\.+|…)[.!…\s]*$/i;

window.cyberWhisperStart = async cfg => {
  const t0 = performance.now();
  const { pipeline, env } = await import(cfg.tfUrl);
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  env.localModelPath = cfg.modelsUrl;
  env.backends.onnx.wasm.wasmPaths = cfg.ortUrl;
  // половина ядер, но не больше четырёх: остальное — игре
  const threads = crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1;
  env.backends.onnx.wasm.numThreads = threads;
  env.backends.onnx.wasm.proxy = true;
  asr = await pipeline("automatic-speech-recognition", "whisper", { dtype: "q8", device: "wasm" });
  sendLog("точное распознавание включено: потоков " + threads + ", изоляция " + crossOriginIsolated + ", загрузка " + Math.round(performance.now() - t0) + " мс");
  pumpAsr();
};

async function to16k(chunks, rate) {
  const len = chunks.reduce((a, c) => a + c.length, 0);
  const buf = new AudioBuffer({ length: len, sampleRate: rate, numberOfChannels: 1 });
  let off = 0;
  for (const c of chunks) { buf.copyToChannel(c, 0, off); off += c.length; }
  if (rate === 16000) return buf.getChannelData(0);
  const ctx = new OfflineAudioContext(1, Math.ceil(len * 16000 / rate), 16000);
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start();
  return (await ctx.startRendering()).getChannelData(0);
}

async function pumpAsr() {
  if (asrBusy || !asr || !asrQueue.length) return;
  asrBusy = true;
  const job = asrQueue.shift();
  try {
    // старые реплики уже неактуальны — не тратим на них процессор
    if (Date.now() - job.at > 20000) { asrStats.skipped++; return; }
    const audio = await to16k(job.chunks, job.rate);
    const t0 = performance.now();
    const out = await asr(audio, { language: job.lang === "en" ? "english" : "russian", task: "transcribe" });
    asrStats.done++; asrStats.ms += performance.now() - t0;
    const text = String(out && out.text || "").trim();
    if (text && !HALLUCINATIONS.test(text) && job.isLatest()) job.show(text, true);
  } catch (e) {
    sendLog("ошибка точного распознавания: " + (e && e.message || e));
  } finally {
    asrBusy = false;
    setTimeout(pumpAsr, 0);
  }
}

function queueAsr(job) {
  asrQueue.push(job);
  // если реплики идут быстрее, чем Whisper успевает, пропускаем самые старые
  while (asrQueue.length > 3) { asrQueue.shift(); asrStats.skipped++; }
  pumpAsr();
}

/*
 * Один слушатель = один поток звука со своими распознавателями (по одному на язык).
 * signal() возвращает { on, ever, blocked }: говорит ли человек по данным Discord, приходил ли
 * этот сигнал хоть раз, и запрещено ли слушать (микрофон выключен). Если Discord сигнал ни разу
 * не прислал, ориентируемся на громкость.
 */
function makeListener(signal, show, stats) {
  let recs = [], recRate = 0, wasOpen = false, lastFlag = 0, lastSound = 0;
  // Сигнал «говорит» приходит с опозданием, и без запаса распознаватель теряет начало фразы.
  // Поэтому держим последние ~0,7 с звука и отдаём их, когда сигнал появился.
  let preroll = [], prerollLen = 0;
  /*
   * Реплика — от начала речи до паузы. Если моделей Vosk две, обе слушают реплику: пока она
   * идёт, показываем текст модели, которая выигрывала в прошлый раз, а в конце сравниваем
   * среднюю уверенность моделей по словам; победивший язык уходит в Whisper.
   */
  let favored = null, seg = null, segTimer = 0, segNo = 0;
  const lead = () => favored || recs[0].lang;
  // пока работает Whisper, текст Vosk — только черновик, он заменится точным вариантом
  const draft = (text, final) => show(text, final && !asr);
  const newSeg = () => ({ no: ++segNo, by: {}, audio: [], len: 0, rate: 0 });
  const segAdd = (lang, r) => {
    const s = seg.by[lang] = seg.by[lang] || { texts: [], conf: 0, words: 0 };
    const words = r.result || [];
    if (r.text) s.texts.push(r.text);
    s.conf += words.reduce((a, w) => a + w.conf, 0);
    s.words += words.length;
  };
  const sendToAsr = (done, lang) => {
    if (!asr || !done.len || done.len < done.rate * 0.4) return;
    const no = done.no;
    queueAsr({ chunks: done.audio, rate: done.rate, lang, at: Date.now(), show, isLatest: () => segNo - no <= 1 });
  };
  const closeSeg = () => {
    clearTimeout(segTimer);
    const done = seg; seg = null;
    if (!done) return;
    if (recs.length < 2) return sendToAsr(done, recs[0] ? recs[0].lang : "ru");
    const scored = Object.entries(done.by).filter(([, s]) => s.words)
      .map(([lang, s]) => ({ lang, text: s.texts.join(" "), conf: s.conf / s.words + (lang === lead() ? 0.05 : 0) }))
      .sort((a, b) => b.conf - a.conf);
    const best = scored[0];
    if (!best) return sendToAsr(done, lead());
    stats.langs[best.lang] = (stats.langs[best.lang] || 0) + 1;
    if (best.lang !== lead()) {
      favored = best.lang;
      if (best.conf >= MIN_CONF) draft(best.text, true);
    }
    sendToAsr(done, best.lang);
  };

  const onFinal = (lang, r) => {
    stats.loudSinceText = 0;
    if (recs.length > 1 && seg) segAdd(lang, r);
    if (recs.length > 1 && lang !== lead()) return;
    if (!r.text) return;
    if (confOf(r) < MIN_CONF) { stats.dropped++; return; }
    stats.finals++;
    draft(r.text, true);
  };

  const onPartial = (lang, text) => {
    if (!text) return;
    stats.partials++; stats.loudSinceText = 0;
    if (lang === lead()) draft(text, false);
  };

  const feedAll = (data, rate) => {
    for (const r of recs) r.rec.acceptWaveformFloat(data, rate);
    if (seg) { seg.audio.push(data); seg.len += data.length; seg.rate = rate; }
  };

  return (samples, rate) => {
    if (!sttModels.length) return;
    const now = Date.now(), sig = signal();
    if (sig.on) lastFlag = now;
    let sum = 0;
    for (let i = 0; i < samples.length; i += 4) sum += samples[i] * samples[i];
    const level = Math.sqrt(sum / (samples.length / 4));
    stats.blocks++;
    if (level > stats.peak) stats.peak = level;
    if (level > 0.008) lastSound = now;
    const open = !sig.blocked && (now - lastFlag <= 800 || (!sig.ever && now - lastSound <= 800));
    if (!open) {
      // человек замолчал: дописываем тишину, чтобы распознаватель закончил фразу
      if (wasOpen && recs.length) {
        for (const r of recs) r.rec.acceptWaveformFloat(new Float32Array(Math.round(rate)), rate);
        // поздние результаты моделей ещё в пути — подводим итог реплики чуть позже
        clearTimeout(segTimer);
        segTimer = setTimeout(closeSeg, asr && recs.length < 2 ? 300 : 1500);
      }
      wasOpen = false;
      if (!sig.blocked) {
        preroll.push(samples); prerollLen += samples.length;
        while (preroll.length > 1 && prerollLen - preroll[0].length >= rate * 0.7) prerollLen -= preroll.shift().length;
      }
      return;
    }
    if (!recs.length || recRate !== rate) {
      recs.forEach(r => r.rec.remove());
      recRate = rate;
      recs = sttModels.map(({ lang, model }) => {
        const rec = new model.KaldiRecognizer(rate);
        try { rec.setWords(true); } catch {}
        rec.on("partialresult", m => onPartial(lang, m.result.partial));
        rec.on("result", m => onFinal(lang, m.result));
        return { lang, rec };
      });
    }
    if (!wasOpen) {
      if (seg) closeSeg();
      seg = newSeg();
      if (preroll.length) {
        for (const p of preroll) feedAll(p, rate);
        stats.prerolls = (stats.prerolls || 0) + 1;
      }
    }
    preroll = []; prerollLen = 0;
    wasOpen = true;
    stats.fed++;
    stats.lvlSum += level; stats.lvlN++;
    // сторож: речь слышна давно, а распознаватель молчит — пересоздаём его
    if (level > 0.02) stats.loudSinceText++;
    if (stats.loudSinceText > 240) {
      stats.loudSinceText = 0; stats.restarts++;
      recs.forEach(r => r.rec.remove()); recs = []; wasOpen = false;
      return;
    }
    feedAll(samples, rate);
    // Whisper слушает не больше 30 секунд за раз — длинный монолог режем на куски
    if (seg && seg.len > rate * 25) { closeSeg(); seg = newSeg(); }
  };
}

// счётчики для журнала: по ним видно, где обрывается цепочка «звук → распознавание → текст»
const newStats = () => ({ blocks: 0, fed: 0, peak: 0, partials: 0, finals: 0, lvlSum: 0, lvlN: 0, loudSinceText: 0, restarts: 0, dropped: 0, langs: {} });
const sttStats = newStats(), mineStats = newStats();
window.cyberSubsFeed = makeListener(() => ({ on: speaking, ever: spokeEver, blocked: false }), caption, sttStats);
window.cyberMineFeed = makeListener(() => ({ on: selfSpeaking, ever: selfSpokeEver, blocked: selfMuted }), mineCaption, mineStats);

let sttLogged = "", sttLogs = 0;
// «громкость речи» — средний уровень звука в те моменты, когда он шёл в распознавание, за последние 10 секунд
const statLine = (title, st, ever) => {
  const lvl = st.lvlN ? (st.lvlSum / st.lvlN).toFixed(3) : "—";
  st.lvlSum = 0; st.lvlN = 0;
  return title + ": распознавалось=" + st.fed + "/" + st.blocks + " громкость речи=" + lvl + " сигнал Discord=" + ever
    + " текст=" + st.partials + "/" + st.finals + (st.dropped ? " отброшено=" + st.dropped : "")
    + (Object.keys(st.langs).length ? " языки=" + Object.entries(st.langs).map(([l, n]) => l + ":" + n).join(",") : "")
    + (st.restarts ? " перезапусков=" + st.restarts : "");
};
const asrLine = () => asr ? " | точно: фраз=" + asrStats.done + (asrStats.done ? " в среднем " + Math.round(asrStats.ms / asrStats.done) + " мс" : "")
  + (asrStats.skipped ? " пропущено=" + asrStats.skipped : "") + " очередь=" + asrQueue.length : "";
setInterval(() => {
  const line = statLine("звук", sttStats, spokeEver) + (mineStats.blocks ? " | " + statLine("микрофон", mineStats, selfSpokeEver) : "") + asrLine();
  if (!sttStats.blocks || line === sttLogged || sttLogs >= 18) return;
  sttLogged = line; sttLogs++;
  sendLog(line);
}, 10000);

async function captureSystemAudio() {
  let stream, firstError;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  } catch (e) { firstError = e; }
  if (!stream || !stream.getAudioTracks().length) {
    if (stream) stream.getTracks().forEach(t => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { mandatory: { chromeMediaSource: "desktop" } },
        video: { mandatory: { chromeMediaSource: "desktop" } }
      });
    } catch (e) { throw firstError || e; }
  }
  stream.getVideoTracks().forEach(t => t.stop());
  if (!stream.getAudioTracks().length) throw new Error("система не отдала звук");
  return stream;
}

// Микрофон: берём тот же, что выбран в Discord (ищем по названию), иначе системный по умолчанию
async function captureMic(micLabel) {
  const opts = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  let stream = await navigator.mediaDevices.getUserMedia({ audio: opts });
  const current = stream.getAudioTracks()[0].label;
  if (micLabel && !current.includes(micLabel)) {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.label.includes(micLabel));
    const wanted = devices.find(d => d.deviceId !== "default" && d.deviceId !== "communications") || devices[0];
    if (wanted) {
      stream.getTracks().forEach(t => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...opts, deviceId: { exact: wanted.deviceId } } });
    }
  }
  return stream;
}

function pipe(ctx, stream, feed) {
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 2, 1), mute = ctx.createGain();
  mute.gain.value = 0; // слушаем, но обратно в колонки ничего не отдаём
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
  proc.onaudioprocess = e => {
    const b = e.inputBuffer, l = b.getChannelData(0), mono = new Float32Array(l.length);
    if (b.numberOfChannels > 1) { const r = b.getChannelData(1); for (let i = 0; i < l.length; i++) mono[i] = (l[i] + r[i]) / 2; }
    else mono.set(l);
    feed(mono, ctx.sampleRate);
  };
  return [src, proc, mute];
}

const withTimeout = (promise, ms, text) => Promise.race([promise, new Promise((_, fail) => setTimeout(() => fail(new Error(text)), ms))]);
const cleanLabel = label => String(label || "").replace(/^(Default|Communications|По умолчанию|Связь)\s*-\s*/i, "");

/*
 * Откуда брать голос собеседника. Обычно это «звук компьютера» — то, что играет устройство
 * вывода по умолчанию. Но с виртуальным микшером (Voicemeeter и подобные) Discord может
 * выводить звук в другое устройство, и тогда там тишина. Поэтому в начале звонка слушаем сразу
 * несколько источников и оставляем тот, где громко именно тогда, когда Discord показывает,
 * что собеседник говорит.
 */
const SRC_KEY = "cybercall-source";
let remoteSources = [], activeSource = null, sourceDecided = false;

function addSource(ctx, label, stream) {
  const src = { label, stream, on: 0, onN: 0, off: 0, offN: 0, nodes: null };
  src.nodes = pipe(ctx, stream, (mono, rate) => {
    if (!sourceDecided) {
      let sum = 0;
      for (let i = 0; i < mono.length; i += 4) sum += mono[i] * mono[i];
      const level = Math.sqrt(sum / (mono.length / 4));
      if (speaking && !selfSpeaking) { src.on += level; src.onN++; }
      else if (!speaking) { src.off += level; src.offN++; }
    }
    if (src === activeSource) cyberSubsFeed(mono, rate);
  });
  remoteSources.push(src);
  return src;
}

function dropSource(src) {
  src.stream.getTracks().forEach(t => t.stop());
  src.nodes.forEach(n => { try { n.disconnect(); } catch {} });
  src.nodes[1].onaudioprocess = null;
}

let decideTries = 0, voiceHint = "";

/** Подсказка, куда направить звук Discord, с учётом его устройства вывода и микрофона. */
function makeVoiceHint(output, mic) {
  output = cleanLabel(output || "");
  mic = cleanLabel(mic || "");
  const busOf = s => (/Voicemeeter Out (B\d)/i.exec(s) || [])[1];
  if (/voicemeeter/i.test(output)) {
    const strip = /aux/i.test(output) ? "AUX" : /vaio3|VAIO 3|B3/i.test(output) ? "VAIO3" : "Voicemeeter VAIO";
    const micBus = busOf(mic);
    const bus = ["B3", "B1", "B2"].find(b => b !== micBus);
    return "Голос собеседника не слышен плагину. Discord выводит звук в «" + shortLabel(output) + "»: в Voicemeeter на полосе "
      + strip + " включи шину " + bus + (micBus ? " (не " + micBus + " — это твой микрофон в Discord, собеседник услышит сам себя)" : "");
  }
  return "Голос собеседника не слышен плагину. Discord выводит звук в «" + shortLabel(output || "?")
    + "» — выбери в Discord устройство вывода по умолчанию или направь этот звук в устройство записи";
}
const shortLabel = label => label.replace(/\s*\((VB-Audio[^)]*|[^)]*WDM[^)]*)\)\s*$/, "");

function decideSource() {
  if (sourceDecided || !activeSource) return;
  // ждём несколько секунд речи собеседника и несколько секунд пауз: источник, где одинаково
  // громко и в речи, и в паузах (музыка, игра), — не голос
  const onN = Math.max(...remoteSources.map(s => s.onN)), offN = Math.max(...remoteSources.map(s => s.offN));
  if (onN < 45) return;
  const longWait = onN >= 400; // собеседник говорит без пауз — решаем по тому, что есть
  if (offN < 20 && !longWait) return;
  const mean = (sum, n) => n ? sum / n : 0;
  const scored = remoteSources.map(s => ({ s, on: mean(s.on, s.onN), off: mean(s.off, s.offN) }));
  const voice = x => x.on > 0.008 && (offN >= 20 ? x.on > x.off * 1.5 : true);
  const best = scored.filter(voice).sort((a, b) => (b.on - b.off) - (a.on - a.off))[0];
  decideTries++;

  // по одной строке на источник: в общую строку всё не помещается
  if (decideTries === 1 || best)
    scored.forEach(x => sendLog("источник «" + shortLabel(x.s.label) + "»: при речи собеседника=" + x.on.toFixed(3) + ", в паузах=" + x.off.toFixed(3)));

  if (!best) {
    // голоса нет ни в одном источнике: продолжаем слушать все — вдруг маршрут поменяют прямо во время звонка
    if (decideTries === 1) {
      sendLog("голос собеседника не найден ни в одном источнике");
      cyberSubsStatus(voiceHint || makeVoiceHint("", ""), 45000);
      sendLog("подсказка: " + (voiceHint || makeVoiceHint("", "")));
    }
    remoteSources.forEach(s => { s.on = s.onN = s.off = s.offN = 0; });
    return;
  }

  activeSource = best.s;
  sourceDecided = true;
  try { localStorage.setItem(SRC_KEY, activeSource.label); } catch {}
  sendLog("источник голоса собеседника: " + shortLabel(activeSource.label));
  if (decideTries > 1) cyberSubsStatus("Голос собеседника найден: " + shortLabel(activeSource.label), 4000);
  remoteSources.filter(s => s !== activeSource).forEach(dropSource);
  remoteSources = [activeSource];
}

window.cyberSubsStart = async cfg => {
  let ctx = null, micLabel = "";
  voiceHint = makeVoiceHint(cfg.outputLabel, cfg.micLabel);
  try {
    cyberSubsStatus("Запуск распознавания речи…");
    await cyberSubsInit(cfg);
    ctx = new AudioContext();
  } catch (e) {
    const text = "Субтитры не запустились: " + (e && e.message || e);
    cyberSubsStatus(text, 20000);
    sendLog(text + (e && e.name ? " [" + e.name + "]" : ""));
    return;
  }

  // 1. Мой микрофон (заодно после этого система отдаёт названия устройств)
  if (cfg.own) {
    try {
      const mic = await withTimeout(captureMic(cfg.micLabel), 15000, "микрофон не ответил");
      micLabel = cleanLabel(mic.getAudioTracks()[0].label);
      pipe(ctx, mic, cyberMineFeed);
      mineStatus("Твои субтитры включены", 2500);
      sendLog("мои субтитры включены, микрофон: " + micLabel);
    } catch (e) {
      mineStatus("Микрофон недоступен: " + (e && e.message || e), 20000);
      sendLog("мои субтитры не запустились: " + (e && e.message || e) + (e && e.name ? " [" + e.name + "]" : ""));
    }
  }

  // 2. Голос собеседника: звук компьютера и остальные устройства записи
  let firstError = null;
  try {
    addSource(ctx, "звук компьютера", await withTimeout(captureSystemAudio(), 15000, "система не ответила на запрос звука"));
  } catch (e) { firstError = e; sendLog("звук компьютера недоступен: " + (e && e.message || e) + (e && e.name ? " [" + e.name + "]" : "")); }
  try {
    const seen = new Set([micLabel]);
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications");
    for (const d of inputs) {
      const label = cleanLabel(d.label);
      if (!label || seen.has(label) || remoteSources.length >= 10) continue;
      seen.add(label);
      try {
        addSource(ctx, label, await withTimeout(navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: d.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        }), 5000, "нет ответа"));
      } catch {}
    }
  } catch {}

  if (!remoteSources.length) {
    const text = "Субтитры собеседника не запустились: " + (firstError && firstError.message || "нет источников звука");
    cyberSubsStatus(text, 20000);
    sendLog(text);
    return;
  }

  let saved = null;
  try { saved = localStorage.getItem(SRC_KEY); } catch {}
  activeSource = remoteSources.find(s => s.label === saved) || remoteSources[0];
  if (ctx.state === "suspended") await ctx.resume();
  cyberSubsStatus("Субтитры включены", 2500);
  sendLog("субтитры включены, частота " + ctx.sampleRate + ", слушаю: " + activeSource.label + ", всего источников: " + remoteSources.length);
  const decider = setInterval(() => { decideSource(); if (sourceDecided) clearInterval(decider); }, 2000);
};
`;

export function buildOverlayHtml(d: OverlayData) {
    const out = d.mode === "out";
    const talk = d.mode === "talk";
    const layout = normLayout(d.layout);
    const clean = d.style === "clean";
    const demo = !!d.demo;
    let bgOrigin = "";
    try { if (d.bgVideo) bgOrigin = new URL(d.bgVideo).origin; } catch { }
    const bg = bgOrigin && /^http:\/\/127\.0\.0\.1:\d+$/.test(bgOrigin) ? `<video class="bgv" src="${esc(d.bgVideo!)}" muted loop autoplay playsinline disablepictureinpicture></video><div class="bgv-shade"></div>` : "";
    const t = resolveTheme(d.theme, d.accent);
    const me = d.view === "me" && d.me ? d.me : null;
    const avatarHtml = (url: string) => `<div class="ava-box"><div class="ava">
        <img class="base" src="${esc(url)}" alt="" draggable="false">
        <img class="gr" src="${esc(url)}" alt="" draggable="false">
        <img class="gc" src="${esc(url)}" alt="" draggable="false">
        <img class="slice" src="${esc(url)}" alt="" draggable="false">
        <div class="tint"></div><div class="lines"></div><div class="boot"></div>
      </div></div>`;
    const verdict = (no: string) => `<div class="verdict"><span class="v-ok">СОЕДИНЕНО</span><span class="v-no">${no}</span></div>`;
    const name = esc(d.name);
    const bars = Array.from({ length: out ? 16 : 22 }, (_, i) =>
        `<i style="animation-delay:${out ? i * 90 - 1500 : -((i * 137) % 900)}ms"></i>`).join("");

    return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; media-src blob: data:${bg ? " " + bgOrigin : ""}; style-src 'unsafe-inline'; ${d.subs
            ? "script-src 'unsafe-inline' 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:"
            : "script-src 'unsafe-inline'"}">
<title>cybercall</title>
<style>
:root{
  --bgo:${Math.min(1, Math.max(0.05, Number(d.bgOpacity) || 0.45))};
  --y:${t.accent}; --c:${t.second}; --r:${t.danger}; --bg:rgba(8,10,14,.93);
  --y-rgb:${rgbTriplet(t.accent)}; --c-rgb:${rgbTriplet(t.second)}; --r-rgb:${rgbTriplet(t.danger)}; --on-y:${onColor(t.accent)}; --on-r:${onColor(t.danger)};
  --ca:26px; --cb:22px;
  --font:"Bahnschrift","Segoe UI Semibold","Segoe UI","DejaVu Sans",sans-serif;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;background:transparent;overflow:hidden;user-select:none;font-family:var(--font)}
body{display:flex;flex-direction:column;align-items:flex-start;gap:${GAP}px;padding:${PAD}px;zoom:${clampScale(d.scale)}}
.col{flex:none;display:flex;flex-direction:column;gap:${GAP}px}
.panel{cursor:grab;touch-action:none}
img{-webkit-user-drag:none}
body.dragging .panel,body.dragging button{cursor:grabbing}

/* ---------- каркас ---------- */
.wrap{position:relative;width:520px;height:176px;filter:drop-shadow(0 0 10px rgb(var(--c-rgb) / .22))}
.panel{
  position:absolute;inset:0;background:var(--bg);
  clip-path:polygon(0 0,calc(100% - var(--ca)) 0,100% var(--ca),100% 100%,var(--cb) 100%,0 calc(100% - var(--cb)));
  animation:open .55s cubic-bezier(.2,.9,.2,1) both, flick .5s steps(1) both;
}
.panel::before{ /* рамка */
  content:"";position:absolute;inset:0;
  background:linear-gradient(90deg,var(--y),var(--c));
  clip-path:polygon(0 0,calc(100% - var(--ca)) 0,100% var(--ca),100% 100%,var(--cb) 100%,0 calc(100% - var(--cb)),
    0 0,2px 2px,2px calc(100% - var(--cb) - 1px),calc(var(--cb) + 1px) calc(100% - 2px),calc(100% - 2px) calc(100% - 2px),
    calc(100% - 2px) calc(var(--ca) + 1px),calc(100% - var(--ca) - 1px) 2px,2px 2px);
  opacity:.9;
}
.panel::after{ /* сканлайны */
  content:"";position:absolute;inset:0;pointer-events:none;
  background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 3px);
}
.sweep{position:absolute;left:0;right:0;height:38px;top:-40px;pointer-events:none;
  background:linear-gradient(180deg,transparent,rgb(var(--c-rgb) / .13),transparent);
  animation:sweep 2.6s linear infinite .6s}
.tag{position:absolute;right:34px;top:7px;font-size:9px;letter-spacing:.22em;color:rgb(var(--c-rgb) / .55)}
.corner{position:absolute;left:0;top:0;width:64px;height:5px;background:var(--y)}

.content{position:absolute;inset:0;display:flex;gap:18px;padding:20px 22px 18px 22px;
  animation:content .5s ease-out .28s both}

/* ---------- фоновое видео: под содержимым, над тёмной подложкой ---------- */
.panel::before{z-index:2}
.bgv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;opacity:var(--bgo)}
.bgv-shade{position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(90deg,rgba(8,10,14,0) 0%,rgba(8,10,14,.3) 35%,rgba(8,10,14,.55) 100%)}
.big .bgv-shade{background:linear-gradient(180deg,rgba(8,10,14,.05) 0%,rgba(8,10,14,.3) 45%,rgba(8,10,14,.8) 70%)}
.has-bg .name,.has-bg .sub,.has-bg .label{text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 12px rgba(0,0,0,.6)}
.has-bg .panel::after{z-index:1}
.wrap.gone .bgv{opacity:calc(var(--bgo) * .4)}

/* ---------- аватар ---------- */
.ava-box{position:relative;flex:none}
.ava-box::before{content:"";position:absolute;inset:0;border:2px solid var(--y);opacity:0;pointer-events:none;
  clip-path:polygon(0 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%)}
.mode-in .ava-box::before{animation:ripple 1.5s ease-out infinite .7s}
.mode-talk .wrap.speaking .ava-box::before{animation:ripple 1.1s ease-out infinite}
.ava{position:relative;flex:none;width:112px;height:136px;
  clip-path:polygon(0 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%);
  background:#05070a;outline:1px solid var(--c)}
.ava::after{content:"";position:absolute;inset:0;border:1px solid var(--c);pointer-events:none;transition:border-color .15s}
.ava img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ava .base{filter:saturate(.75) contrast(1.15) brightness(.95)}
.ava .tint{position:absolute;inset:0;background:linear-gradient(180deg,rgb(var(--c-rgb) / .28),rgb(var(--c-rgb) / .08));mix-blend-mode:screen}
.ava .gr{mix-blend-mode:screen;opacity:0;filter:saturate(3) hue-rotate(-35deg);animation:splitR 3.1s steps(1) infinite}
.ava .gc{mix-blend-mode:screen;opacity:0;filter:saturate(3) hue-rotate(150deg);animation:splitC 3.1s steps(1) infinite}
.ava .slice{animation:slice 3.1s steps(1) infinite;opacity:0}
.ava .lines{position:absolute;inset:0;
  background:repeating-linear-gradient(0deg,rgba(0,0,0,.42) 0 1px,transparent 1px 3px);animation:roll 1s linear infinite}
.ava .boot{position:absolute;inset:0;background:var(--c);animation:boot .6s steps(6) .25s both}

/* ---------- текст ---------- */
.info{flex:1;min-width:0;display:flex;flex-direction:column}
.label{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.26em;color:var(--y)}
.label b{width:8px;height:8px;background:var(--r);box-shadow:0 0 8px var(--r);animation:blink 1s steps(2) infinite}
.name{position:relative;margin-top:6px;font-size:30px;line-height:36px;font-weight:700;letter-spacing:.03em;
  color:#f4f7fa;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  text-shadow:0 0 12px rgb(var(--c-rgb) / .45)}
.name::before,.name::after{content:attr(data-t);position:absolute;left:0;top:0;width:100%;overflow:hidden;
  white-space:nowrap;text-overflow:ellipsis;opacity:0}
.name::before{color:var(--r);animation:txtR 2.7s steps(1) infinite}
.name::after{color:var(--c);animation:txtC 2.7s steps(1) infinite}
.sub{font-size:12px;letter-spacing:.12em;color:rgb(var(--c-rgb) / .8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.wave{display:flex;align-items:center;gap:3px;height:20px;margin-top:8px}
.wave i{width:3px;height:100%;background:var(--c);transform-origin:center;animation:wave .9s ease-in-out infinite;opacity:.85}

/* ---------- кнопки ---------- */
.btns{display:flex;gap:10px;margin-top:auto}
button{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;height:30px;padding:0 14px 0 6px;
  font:700 12px var(--font);letter-spacing:.14em;
  clip-path:polygon(0 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%);
  transition:filter .12s, transform .12s}
button kbd{font:700 11px var(--font);min-width:24px;height:20px;padding:0 5px;display:grid;place-items:center;
  background:rgba(0,0,0,.82)}
button{position:relative;overflow:hidden}
button svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
button::after{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;pointer-events:none;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.35),transparent);transform:skewX(-18deg);opacity:0}
button:hover{filter:brightness(1.2);transform:translateY(-1px)}
button:hover::after{opacity:1;animation:shine .55s ease-out}
button:active{transform:translateY(1px);filter:brightness(.95)}
.when-on{display:contents}
.when-off{display:none}
body.s-mute [data-a=mic] .when-on,body.s-deaf [data-a=deaf] .when-on{display:none}
body.s-mute [data-a=mic] .when-off,body.s-deaf [data-a=deaf] .when-off{display:contents}
button.ico{width:30px;padding:0;justify-content:center;background:transparent;color:rgb(var(--c-rgb) / .9);
  outline:1px solid rgb(var(--c-rgb) / .5);outline-offset:-1px}
body.s-mute .ico[data-a=mic],body.s-deaf .ico[data-a=deaf]{background:rgb(var(--r-rgb) / .2);color:var(--r);outline-color:var(--r)}
.dec.end{padding:0 14px 0 10px}
.acc{background:var(--y);color:var(--on-y)}
.acc kbd{background:var(--on-y)}
.acc kbd{color:var(--y)}
.dec{background:var(--r);color:var(--on-r)}
.dec kbd{color:#ff8298}
.acc{animation:pulse 1.4s ease-in-out infinite}

/* ---------- крупный вид: карточка с большой аватаркой ---------- */
.big .wrap{width:320px;height:470px}
.big .content{flex-direction:column;gap:14px;padding:22px 22px 20px 22px}
.big .ava{width:100%;height:252px;clip-path:polygon(0 0,100% 0,100% calc(100% - 24px),calc(100% - 24px) 100%,0 100%)}
.big .info{flex:1;width:100%}
.big .name{font-size:26px;line-height:32px;margin-top:4px}
.big .wave{margin-top:10px;justify-content:space-between}
.big .btns{gap:8px}
.big .btns button{flex:1;justify-content:center;padding:0 8px 0 6px;font-size:11px;letter-spacing:.08em;height:32px}
.big .btns button.ico{flex:none;width:32px;padding:0}
.big .ava-box{width:100%}
.big .ava-box::before{clip-path:polygon(0 0,100% 0,100% calc(100% - 24px),calc(100% - 24px) 100%,0 100%)}

/* ---------- полоска: тонкая панель в одну строку ---------- */
.strip{--ca:16px;--cb:14px}
.strip .wrap{width:${PANEL.strip.width}px;height:${PANEL.strip.height}px}
.strip .content{padding:12px 14px 12px 16px;gap:12px;align-items:center}
.strip .ava{width:56px;height:56px;clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.strip .ava-box::before{clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.strip .info{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto auto;column-gap:12px;align-items:center}
.strip .label{grid-column:1;grid-row:1;font-size:10px;letter-spacing:.2em;gap:6px}
.strip .label b{width:6px;height:6px;flex:none}
.strip .label{white-space:nowrap}
.strip .name{grid-column:1;grid-row:2;font-size:19px;line-height:22px;margin-top:1px}
.strip .wave,.strip .tag,.strip .sweep{display:none}
.strip .sub{grid-column:1;grid-row:3;font-size:11px;line-height:13px;letter-spacing:.08em}
.strip .btns{grid-column:2;grid-row:1 / 4;margin:0;gap:6px}
.strip button{height:32px;padding:0 9px 0 5px}
.strip button .t{display:none}
.strip button.ico,.strip .dec.end{width:32px;padding:0;justify-content:center}
.strip .corner{width:40px;height:4px}
.strip .subs{width:${PANEL.strip.width}px;height:${SUBS_HEIGHT.strip}px;font-size:15px;line-height:19px}
.strip .verdict{font-size:14px}
.big .tag{top:8px}

/* ---------- исходящий вызов ---------- */
.mode-out .label{color:var(--c)}
.mode-out .label b{background:var(--y);box-shadow:0 0 8px var(--y)}
.mode-out .corner{background:var(--c)}
.mode-out .panel::before{background:linear-gradient(90deg,var(--c),var(--y))}
.mode-out .wave{gap:4px}
.mode-out .wave i{width:9px;height:4px;opacity:.18;animation:dial 1.5s linear infinite}
.dots{margin-left:-8px}
.dots i{font-style:normal;animation:dots 1.2s steps(1) infinite}
.dots i:nth-child(2){animation-delay:.3s}
.dots i:nth-child(3){animation-delay:.6s}
@keyframes dial{0%{opacity:1;background:var(--y)}18%{opacity:.9;background:var(--c)}45%,100%{opacity:.18;background:var(--c)}}
@keyframes dots{0%{opacity:0}35%,100%{opacity:1}}

/* ---------- разговор ----------
   Панель висит весь звонок, поэтому в покое ничего не анимируется и не грузит видеокарту.
   Движение включается только пока собеседник говорит. */
.mode-talk .sweep{display:none}
.mode-talk .label{color:var(--c)}
.mode-talk .label b{background:#39ff88;box-shadow:0 0 8px #39ff88;animation:none}
.mode-talk .timer{margin-left:auto;color:#f4f7fa;letter-spacing:.12em}
.mode-talk .ava .lines,.mode-talk .ava .gr,.mode-talk .ava .gc,.mode-talk .ava .slice,
.mode-talk .name::before,.mode-talk .name::after{animation:none}
.mode-talk .wave i{animation:none;transform:scaleY(.14);opacity:.4;transition:background-color .35s}
.mode-talk .ava{transition:outline-color .15s, box-shadow .15s}
.mode-talk .wrap.speaking .ava::after{border:3px solid var(--y)}
.mode-talk .wrap.speaking .ava .gr{animation:splitR 1.4s steps(1) infinite}
.mode-talk .wrap.speaking .ava .gc{animation:splitC 1.4s steps(1) infinite}
.mode-talk .wrap.speaking .ava .lines{animation:roll 1s linear infinite}
.mode-talk .wrap.speaking .wave i{background:var(--y)}
.mode-talk .ava::after{transition:border-color .3s, border-width .3s}
.mode-talk .wrap.speaking .name{text-shadow:0 0 14px rgb(var(--y-rgb) / .5)}
.ghost{background:transparent;color:rgb(var(--c-rgb) / .85);outline:1px solid rgb(var(--c-rgb) / .5);outline-offset:-1px;padding:0 12px}
@keyframes talk{0%,100%{transform:translateY(0) scale(1)}30%{transform:translateY(-3px) scale(1.035)}65%{transform:translateY(1px) scale(.99)}}
@keyframes talkImg{0%,100%{transform:scale(1.02)}50%{transform:scale(1.09)}}

/* ---------- субтитры ---------- */
.subs{flex:none;width:520px;height:${SUBS_HEIGHT.compact}px;padding:6px 12px 7px;overflow:hidden;
  display:flex;flex-direction:column;justify-content:flex-end;
  background:rgba(4,6,9,.94);border-left:3px solid var(--y);
  font-size:17px;line-height:21px;font-weight:700;color:#fff;letter-spacing:.01em;
  text-shadow:0 0 2px #000,0 1px 2px #000;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;
  opacity:0;transition:opacity .35s}
.subs .txt{transition:color .2s}
.subs.partial .txt{color:#c4ccd4}
.big .subs{width:320px;height:${SUBS_HEIGHT.big}px}
.subs.on{opacity:1}
.subs .who{color:var(--y);font-weight:800;font-size:14px;letter-spacing:.06em;text-transform:uppercase;margin-right:8px}
.subs.status{font-size:12px;letter-spacing:.08em;font-weight:400;color:rgb(var(--c-rgb) / .9);border-left-color:var(--c)}
body.out .subs{opacity:0;transition:opacity .12s}

/* ---------- собеседник вышел из звонка: панель серая ---------- */
.on-gone{display:none}
.wrap.gone .on-live{display:none}
.wrap.gone .on-gone{display:inline}
.wrap.gone{filter:grayscale(1) brightness(.72)}
.wrap.gone .label{color:#aeb6bf}
.wrap.gone .label b{background:#8a929b;box-shadow:none}
.wrap.gone .ava .base{filter:grayscale(1) brightness(.5)}
.wrap.gone .name{color:#aeb6bf;text-shadow:none}
.wrap,.wrap .ava .base{transition:filter .35s}

/* ---------- моё окно: та же панель, но про меня ---------- */
.wrap.me .label b{background:#39ff88;box-shadow:0 0 8px #39ff88}
.wrap.me.muted .label{color:var(--r)}
.wrap.me.muted .label b{background:var(--r);box-shadow:0 0 8px var(--r)}
.wrap.me.muted .ava .base{filter:grayscale(1) brightness(.55)}
.wrap.me .on-muted,.wrap.me.muted .on-live{display:none}
.wrap.me.muted .on-muted{display:contents}
.wrap.me:not(.muted) button .on-live{display:contents}

/* ---------- закрытие: сначала итог («СОЕДИНЕНО», «ОТКЛОНЁН»), потом панель схлопывается ---------- */
.verdict{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:none;
  font-size:22px;font-weight:800;letter-spacing:.3em;text-align:center;padding:0 20px}
.verdict span{display:none}
body.out.ok .verdict,body.out.no .verdict{display:flex}
body.out.ok .v-ok{display:block;color:var(--y);text-shadow:0 0 14px rgb(var(--y-rgb) / .7)}
body.out.no .v-no{display:block;color:var(--r);text-shadow:0 0 14px rgb(var(--r-rgb) / .7)}
body.out .verdict span{animation:verdict .3s steps(5) .12s both}
body.out .panel{animation:close ${CLOSE_MS}ms cubic-bezier(.7,0,.8,.2) both}
body.out.x .panel{animation:closeFast ${CLOSE_MS}ms cubic-bezier(.7,0,.8,.2) both}
body.out .content{animation:contentOut .16s steps(3) both}
body.ok .panel::before{background:var(--y)}
body.no .panel::before{background:var(--r)}

@keyframes open{0%{transform:scaleY(.012) scaleX(0)}45%{transform:scaleY(.012) scaleX(1)}100%{transform:none}}
@keyframes close{0%,48%{transform:none}78%{transform:scaleY(.012) scaleX(1)}100%{transform:scaleY(.012) scaleX(0)}}
@keyframes closeFast{0%{transform:none}38%{transform:scaleY(.012) scaleX(1)}62%,100%{transform:scaleY(.012) scaleX(0)}}
@keyframes verdict{0%{opacity:0;transform:translateX(-8px)}40%{opacity:1;transform:translateX(4px)}60%{opacity:.3}100%{opacity:1;transform:none}}
@keyframes ripple{0%{opacity:.85;transform:scale(1)}100%{opacity:0;transform:scale(1.16)}}
@keyframes shine{from{left:-60%}to{left:130%}}
@keyframes openClean{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
@keyframes closeClean{0%,48%{opacity:1;transform:none}100%{opacity:0;transform:translateY(6px) scale(.96)}}
@keyframes closeCleanFast{0%{opacity:1;transform:none}55%,100%{opacity:0;transform:translateY(6px) scale(.96)}}
@keyframes flick{0%{opacity:0}8%{opacity:1}16%{opacity:.25}24%{opacity:1}52%{opacity:.55}60%,100%{opacity:1}}
@keyframes content{0%{opacity:0;transform:translateX(-14px);filter:blur(3px)}60%{opacity:1}100%{opacity:1;transform:none;filter:none}}
@keyframes contentOut{to{opacity:0;transform:translateX(10px)}}
@keyframes sweep{to{top:110%}}
@keyframes blink{50%{opacity:.15}}
@keyframes roll{to{background-position:0 3px}}
@keyframes boot{0%{opacity:1}40%{opacity:.75}60%{opacity:.2}80%{opacity:.5}100%{opacity:0}}
@keyframes wave{0%,100%{transform:scaleY(.18)}50%{transform:scaleY(1)}}
@keyframes pulse{50%{box-shadow:0 0 0 0 transparent;filter:brightness(1.22)}}
@keyframes splitR{0%,100%{opacity:0;transform:none}
  62%{opacity:.75;transform:translate(5px,0)}64%{opacity:.75;transform:translate(-4px,1px)}66%{opacity:0}
  88%{opacity:.7;transform:translate(3px,-1px)}90%{opacity:0}}
@keyframes splitC{0%,100%{opacity:0;transform:none}
  62%{opacity:.75;transform:translate(-5px,0)}64%{opacity:.75;transform:translate(4px,-1px)}66%{opacity:0}
  88%{opacity:.7;transform:translate(-3px,1px)}90%{opacity:0}}
@keyframes slice{0%,100%{opacity:0}
  30%{opacity:1;clip-path:inset(22% 0 62% 0);transform:translateX(9px)}
  32%{opacity:1;clip-path:inset(58% 0 24% 0);transform:translateX(-11px)}
  34%{opacity:0}
  63%{opacity:1;clip-path:inset(40% 0 44% 0);transform:translateX(13px)}
  65%{opacity:1;clip-path:inset(8% 0 80% 0);transform:translateX(-7px)}
  67%{opacity:0}}
@keyframes txtR{0%,100%{opacity:0}
  41%{opacity:.9;transform:translate(3px,0);clip-path:inset(0 0 55% 0)}
  43%{opacity:.9;transform:translate(-3px,0);clip-path:inset(50% 0 0 0)}45%{opacity:0}
  79%{opacity:.9;transform:translate(2px,0);clip-path:inset(30% 0 30% 0)}81%{opacity:0}}
@keyframes txtC{0%,100%{opacity:0}
  41%{opacity:.9;transform:translate(-3px,0);clip-path:inset(45% 0 0 0)}
  43%{opacity:.9;transform:translate(3px,0);clip-path:inset(0 0 50% 0)}45%{opacity:0}
  79%{opacity:.9;transform:translate(-2px,0);clip-path:inset(0 0 65% 0)}81%{opacity:0}}

/* ---------- стиль «Чистый»: скруглённые углы, без глитча и сканлайнов ---------- */
.clean .wrap{filter:drop-shadow(0 10px 22px rgba(0,0,0,.5))}
.clean .panel{clip-path:none;border-radius:16px;
  background:radial-gradient(120% 140% at 0% 0%,rgb(var(--c-rgb) / .13),transparent 55%),
    radial-gradient(90% 120% at 100% 100%,rgb(var(--y-rgb) / .08),transparent 60%),rgba(15,17,23,.94);animation:openClean .38s cubic-bezier(.2,.9,.2,1) both}
.clean .panel::before{clip-path:none;border-radius:16px;padding:1.5px;opacity:.7;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.clean .panel::after,.clean .sweep,.clean .corner,.clean .tag{display:none}
.clean .content{animation:content .4s ease-out .1s both}
.clean .ava,.clean .ava-box::before{clip-path:none;border-radius:12px}
.clean .ava{outline:none;overflow:hidden}
.clean .ava::after{border:2px solid rgb(var(--c-rgb) / .35);border-radius:12px}
.clean .ava .base{filter:none}
.clean .ava .gr,.clean .ava .gc,.clean .ava .slice,.clean .ava .lines,.clean .ava .boot,.clean .ava .tint{display:none}
.clean .name{text-transform:none;letter-spacing:0;text-shadow:none}
.clean .name::before,.clean .name::after{display:none}
.clean .label{letter-spacing:.16em}
.clean .label b{border-radius:50%;animation-name:softBlink}
.clean button{clip-path:none;border-radius:10px}
.clean button kbd{border-radius:6px}
.clean .acc{animation:cleanPulse 1.6s ease-in-out infinite}
.clean .wave i{border-radius:2px}
.clean button.ico{background:rgb(var(--c-rgb) / .1);outline-color:rgb(var(--c-rgb) / .3)}
.clean button.ico:hover{background:rgb(var(--c-rgb) / .18)}
.clean .sub{letter-spacing:.04em}
.clean .name{font-weight:700}
.clean .subs{border-radius:12px;border-left-width:4px}
.clean .verdict{letter-spacing:.14em}
.clean.strip .ava,.clean.strip .ava-box::before,.clean.strip .ava::after{border-radius:50%}
.clean.big .ava,.clean.big .ava-box::before,.clean.big .ava::after{border-radius:14px}
body.clean.out .panel{animation:closeClean ${CLOSE_MS}ms ease-in both}
body.clean.out.x .panel{animation:closeCleanFast ${CLOSE_MS}ms ease-in both}
@keyframes softBlink{50%{opacity:.35}}
@keyframes cleanPulse{50%{filter:brightness(1.15)}}

/* ---------- предпросмотр в настройках ---------- */
.demo.mode-talk .wrap.speaking .wave i{animation:wave .9s ease-in-out infinite;opacity:.9}

/* ---------- система просит меньше движения ---------- */
@media (prefers-reduced-motion: reduce){
  .ava .gr,.ava .gc,.ava .slice,.ava .lines,.name::before,.name::after,.sweep,.ava-box::before{animation:none!important;opacity:0}
  .acc,.label b{animation:none!important}
}
</style></head>
<body class="mode-${esc(d.mode)}${layout === "compact" ? "" : " " + layout}${clean ? " clean" : ""}${demo ? " demo" : ""}">
${me ? `<div class="col">
<div class="wrap me${demo ? " speaking" : ""}" id="wMe">
  <div class="panel">
    <div class="corner"></div>
    <div class="tag">HOLO // SELF</div>
    <div class="content">
      ${avatarHtml(me.avatar)}
      <div class="info">
        <div class="label"><b></b><span class="on-live">ЭТО ТЫ</span><span class="on-muted">МИКРОФОН ВЫКЛЮЧЕН</span></div>
        <div class="name" id="myName" data-t="${esc(me.name)}">${esc(me.name)}</div>
        <div class="sub">${esc(me.sub)}</div>
        <div class="wave">${bars}</div>
        <div class="btns">
          <button class="ghost" data-a="mic" title="Микрофон"><span class="on-live">${ICON.mic}<span class="t">ВЫКЛЮЧИТЬ МИКРОФОН</span></span><span class="on-muted">${ICON.micOff}<span class="t">ВКЛЮЧИТЬ МИКРОФОН</span></span></button>
        </div>
      </div>
    </div>
    ${verdict("ЗВОНОК ЗАВЕРШЁН")}
  </div>
</div>
${d.subs ? `<div class="subs${demo ? " on" : ""}" id="mine"><div><span class="who">${demo ? esc(me.name) : ""}</span><span class="txt">${demo ? "Да, всё отлично слышно" : ""}</span></div></div>` : ""}
</div>` : `<div class="col">
<div class="wrap${demo && talk ? " speaking" : ""}${bg ? " has-bg" : ""}" id="wOther">
  <div class="panel">
    ${bg}
    <div class="corner"></div>
    <div class="tag">${out ? "HOLO // DIAL" : talk ? "HOLO // LIVE" : "HOLO // LINK"}</div>
    <div class="sweep"></div>
    <div class="content">
      ${avatarHtml(d.avatar)}
      <div class="info">
        <div class="label"><b></b>${out ? 'ИСХОДЯЩИЙ ВЫЗОВ<span class="dots"><i>.</i><i>.</i><i>.</i></span>' : talk ? `<span class="on-live">НА СВЯЗИ</span><span class="on-gone">ОТКЛЮЧЁН</span><span class="timer" id="timer">${demo ? "12:34" : "00:00"}</span>` : "ВХОДЯЩИЙ ВЫЗОВ"}</div>
        <div class="name" id="name" data-t="${name}">${name}</div>
        <div class="sub" id="sub">${esc(d.sub)}</div>
        <div class="wave">${bars}</div>
        <div class="btns">
          ${talk ? `<button class="dec end" data-a="decline" title="Завершить звонок">${ICON.hang}<span class="t">ЗАВЕРШИТЬ</span></button>
          <button class="ico" data-a="mic" title="Микрофон: выключить или включить">${toggleIcon(ICON.mic, ICON.micOff)}</button>
          <button class="ico" data-a="deaf" title="Звук: выключить или включить">${toggleIcon(ICON.ears, ICON.earsOff)}</button>
          <button class="ico" data-a="dismiss" title="Скрыть панель до конца звонка">${ICON.hide}</button>` : `
          ${out ? "" : `<button class="acc" data-a="accept" title="Принять (${esc(d.acceptKey)})">${d.acceptKey ? `<kbd>${esc(d.acceptKey)}</kbd>` : ""}${ICON.phone}<span class="t">ПРИНЯТЬ</span></button>`}
          <button class="dec" data-a="decline" title="${out ? "Сбросить" : "Отклонить"} (${esc(d.declineKey)})">${d.declineKey ? `<kbd>${esc(d.declineKey)}</kbd>` : ""}${ICON.hang}<span class="t">${out ? "СБРОСИТЬ" : "ОТКЛОНИТЬ"}</span></button>`}
        </div>
      </div>
    </div>
    ${verdict(talk ? "ЗВОНОК ЗАВЕРШЁН" : out ? "ВЫЗОВ СБРОШЕН" : "ВЫЗОВ ОТКЛОНЁН")}
  </div>
</div>
${d.subs ? `<div class="subs${demo ? " on" : ""}" id="subs"><div><span class="who">${demo ? name : ""}</span><span class="txt">${demo ? "Привет! Слышно меня нормально?" : ""}</span></div></div>` : ""}
</div>`}
<script>
// Клик по кнопке передаётся в главный процесс через заголовок окна.
document.querySelectorAll("button").forEach(b =>
  b.addEventListener("click", () => { document.title = "cybercall:" + b.dataset.a + ":" + Date.now(); }));

// Разговор: собеседник говорит / сменился говорящий (в групповом звонке)
let speaking = false, lastVoice = 0, spokeEver = false;
/*
 * Плавная волна в разговоре: громкость «огибающей» поднимается за ~0,1 с и спадает за ~0,5 с,
 * а столбики бегут синусоидой. Анимация крутится только пока кто-то говорит или волна ещё не
 * затихла, в тишине ничего не рисуется.
 */
const meters = [];
function makeMeter(wrap) {
  if (!wrap || !document.body.classList.contains("mode-talk")) return null;
  const m = { bars: [...wrap.querySelectorAll(".wave i")], ava: wrap.querySelector(".ava"), env: 0, target: 0, t: Math.random() * 9 };
  meters.push(m);
  return m;
}
let meterRaf = 0, meterLast = 0;
function meterFrame(now) {
  const dt = Math.min(0.05, (now - (meterLast || now)) / 1000);
  meterLast = now;
  let busy = false;
  for (const m of meters) {
    const tau = m.target > m.env ? 0.09 : 0.45;
    m.env += (m.target - m.env) * (1 - Math.exp(-dt / tau));
    if (m.target === 0 && m.env < 0.004) m.env = 0;
    if (m.env > 0 || m.target > 0) busy = true;
    m.t += dt;
    const e = m.env, n = m.bars.length;
    m.bars.forEach((bar, i) => {
      const wave = 0.5 + 0.5 * Math.sin(m.t * 7.5 - i * 0.62);
      const wobble = 0.65 + 0.35 * Math.sin(m.t * 2.9 + i * 1.7);
      const edge = Math.sin(Math.PI * (i + 0.5) / n); // по краям ниже, к середине выше
      bar.style.transform = "scaleY(" + (0.14 + e * 0.86 * wave * wobble * (0.45 + 0.55 * edge)).toFixed(3) + ")";
      bar.style.opacity = (0.4 + 0.5 * e).toFixed(3);
    });
    if (m.ava) {
      const bob = Math.sin(m.t * 10.1);
      m.ava.style.transform = e ? "translateY(" + (-3 * e * Math.abs(bob)).toFixed(2) + "px) scale(" + (1 + 0.03 * e * (0.5 + 0.5 * bob)).toFixed(4) + ")" : "";
    }
  }
  meterRaf = busy ? requestAnimationFrame(meterFrame) : 0;
  if (!busy) meterLast = 0;
}
function meterSet(m, on) {
  if (!m) return;
  m.target = on ? 1 : 0;
  if (!meterRaf) meterRaf = requestAnimationFrame(meterFrame);
}
const otherMeter = makeMeter(document.getElementById("wOther"));

window.cyberSpeak = on => {
  speaking = !!on;
  if (speaking) { lastVoice = Date.now(); spokeEver = true; }
  const w = document.getElementById("wOther");
  if (w) w.classList.toggle("speaking", speaking);
  meterSet(otherMeter, speaking);
};
// Собеседник вышел из звонка или вернулся
window.cyberGone = on => {
  const w = document.getElementById("wOther");
  if (!w) return;
  w.classList.toggle("gone", !!on);
  if (on) { speaking = false; w.classList.remove("speaking"); meterSet(otherMeter, false); }
};
// Ctrl + колесо мыши над окном меняет его размер (считает и запоминает главный процесс)
let wheelAt = 0;
window.addEventListener("wheel", e => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  const now = Date.now();
  if (now - wheelAt < 40) return;
  wheelAt = now;
  document.title = "cybercall:zoom:" + (e.deltaY < 0 ? "in" : "out") + ":" + now;
}, { passive: false });
window.cyberZoom = scale => { document.body.style.zoom = scale; };
// Моё окно: текст моей речи приходит из окна звонка, где работает распознавание
let myCapTimer = 0;
window.cyberMineShow = (who, text, status, hold, partial) => {
  const el = document.getElementById("mine");
  if (!el) return;
  el.querySelector(".who").textContent = who === "@" ? document.getElementById("myName").textContent : who;
  el.querySelector(".txt").textContent = text;
  el.className = "subs" + (text ? " on" : "") + (status ? " status" : "") + (partial ? " partial" : "");
  clearTimeout(myCapTimer);
  if (hold) myCapTimer = setTimeout(() => el.classList.remove("on"), hold);
};
// Моё окно: сигналы «я говорю» и «я выключил микрофон» от Discord
const wMe = document.getElementById("wMe");
let selfSpeaking = false, selfSpokeEver = false, selfMuted = false, onSelfMuted = null;
const meMeter = makeMeter(wMe);
window.cyberSelfSpeak = on => {
  selfSpeaking = !!on;
  if (selfSpeaking) selfSpokeEver = true;
  if (wMe) wMe.classList.toggle("speaking", selfSpeaking && !selfMuted);
  meterSet(meMeter, selfSpeaking && !selfMuted);
};
window.cyberSelfMuted = (on, deaf) => {
  selfMuted = !!on || !!deaf;
  document.body.classList.toggle("s-mute", selfMuted);
  document.body.classList.toggle("s-deaf", !!deaf);
  if (wMe) { wMe.classList.toggle("muted", selfMuted); if (selfMuted) { wMe.classList.remove("speaking"); meterSet(meMeter, false); } }
  if (onSelfMuted) onSelfMuted(selfMuted);
};
window.cyberUser = (name, sub, avatar) => {
  const n = document.getElementById("name");
  n.textContent = name; n.dataset.t = name;
  document.getElementById("sub").textContent = sub;
  document.querySelectorAll("#wOther .ava img").forEach(i => { if (i.src !== avatar) i.src = avatar; });
};
const timer = document.getElementById("timer");
if (timer) {
  const t0 = ${Number(d.startedAt) || 0} || Date.now();
  const tick = () => {
    const s = Math.max(0, Math.floor((Date.now() - t0) / 1000)), p = v => String(v).padStart(2, "0");
    timer.textContent = (s >= 3600 ? p(Math.floor(s / 3600)) + ":" : "") + p(Math.floor(s / 60) % 60) + ":" + p(s % 60);
  };
  tick(); setInterval(tick, 1000);
}

// Перетаскивание: страница только сообщает о начале и конце, окно двигает главный процесс.
// Встроенное перетаскивание браузера (картинки аватарки) выключено: когда компьютер занят
// (игра, распознавание речи), окно чуть отстаёт от курсора, курсор съезжает по аватарке,
// браузер начинал тащить картинку и отменял наше перетаскивание (pointercancel).
document.addEventListener("dragstart", e => e.preventDefault());
let dragging = false;
const endDrag = () => {
  if (!dragging) return;
  dragging = false;
  document.body.classList.remove("dragging");
  document.title = "cybercall:dragend:" + Date.now();
};
document.querySelectorAll(".panel").forEach(panel => {
  panel.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button")) return;
    dragging = true;
    document.body.classList.add("dragging");
    try { panel.setPointerCapture(e.pointerId); } catch {}
    document.title = "cybercall:dragstart:" + Date.now();
  });
  panel.addEventListener("pointerup", endDrag);
  panel.addEventListener("pointercancel", endDrag);
  panel.addEventListener("lostpointercapture", endDrag);
});

${d.subs && !me ? SUBS_SCRIPT : ""}
let audio = null;
window.cyberClose = kind => {
  document.body.classList.add("out", kind === "accept" ? "ok" : kind === "decline" ? "no" : "x");
  if (audio) { audio.pause(); audio = null; }
};
window.cyberRing = (b64, mime, volume) => {
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  audio = new Audio(URL.createObjectURL(new Blob([buf], { type: mime })));
  audio.loop = true; audio.volume = volume; audio.play().catch(() => {});
};
</script>
</body></html>`;
}
