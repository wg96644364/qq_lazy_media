// qq_lazy_media v1.2.1
// QQNT rich-media lazy-loading controller (LiteLoaderQQNT, main process).
// v1.1.0: adds the in-QQ settings view (renderer.js + preload.js) and a small
// state IPC for it; decision logic is unchanged from v1.0.0.
// v1.2.0: adds the cross-restart history ledger (history.json); every
// download request now updates both the current-run stats and lifetime totals.
// On first upgrade it backfills lifetime totals from the existing plugin log.
// v1.2.1: settings copy now says simply "历史累计" (the private nickname stays out
// of the plugin UI); no behavior or data-format change.
//
// Modes (config.json -> "mode", hot-reloaded by mtime, no QQ restart needed):
//   off           观察/关闭：全部放行，只记日志
//   strict        严格：群聊里 triggerType=1 的自动下载全部拦掉（手动 triggerType=0 放行，私聊放行）
//   follow        仅当前会话自动加载：只有当前激活会话的群自动下载放行，其余群一律拦
//   thumb         仅缩略图：群的自动请求只放行 downloadType=2，原图 downloadType=1 拦下等手动点开
//   follow_thumb  组合：只放行当前激活群的缩略图自动下载
//
// 证据（2026-12-29 探针 trace，见 D:\TEMP\qq_lazy_probe\trace.log）：
//   - 群自动预拉: triggerType=1, downSourceType=0, chatType=2，同时要 Ori(downloadType=1) 和 Thumb(downloadType=2)
//   - 手动点开大图: triggerType=0，只要 Ori
//   - 切群时序: changeRecentContacPeerUid(new) -> enterOrExitAio(old, option:2) -> enterOrExitAio(new, option:1) -> downloadRichMedia(new)
//   - 启动时的 getAioFirstViewLatestMsgsAndAddActiveChat 是批量预取，不能当作“当前会话”信号，这里不用它
"use strict";

const fs = require("fs");
const path = require("path");

const VERSION = "1.2.1";
const PROFILE = process.env.LITELOADERQQNT_PROFILE || "";
const DATA_DIR = PROFILE ? path.join(PROFILE, "data", "qq_lazy_media") : path.join(__dirname, "data");
const CONFIG_FILE = path.join(DATA_DIR, "config.json");
const LOG_FILE = path.join(DATA_DIR, "qq_lazy_media.log");
const HISTORY_FILE = path.join(DATA_DIR, "history.json");
const LOG_MAX_BYTES = 2 * 1024 * 1024;
const FALLBACK_ACTIVE_MS = 5000;

const DEFAULT_CONFIG = { mode: "follow_thumb", log: true };

const MODE_ALIASES = {
  "off": "off",
  "observe": "off",
  "pass": "off",
  "strict": "strict",
  "block_auto": "strict",
  "follow": "follow",
  "current": "follow",
  "thumb": "thumb",
  "thumbnail": "thumb",
  "thumb_only": "thumb",
  "thumb-only": "thumb",
  "follow_thumb": "follow_thumb",
  "current_thumb": "follow_thumb",
};

try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
if (!fs.existsSync(CONFIG_FILE)) {
  try { fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\r\n", "utf8"); } catch (e) {}
}

let logEnabled = true;
function log(line) {
  if (!logEnabled) return;
  try {
    let size = 0;
    try { size = fs.statSync(LOG_FILE).size; } catch (e) {}
    if (size > LOG_MAX_BYTES) {
      try { fs.unlinkSync(LOG_FILE + ".1"); } catch (e) {}
      try { fs.renameSync(LOG_FILE, LOG_FILE + ".1"); } catch (e) {}
    }
    fs.appendFileSync(LOG_FILE, "[" + new Date().toISOString() + "] " + line + "\n", "utf8");
  } catch (e) {}
}

// ---------------------------------------------------------------- config

let cfg = { mode: "follow_thumb", log: true };
let cfgMtime = -1;
let lastCfgError = "";

function loadConfig(force) {
  let st = null;
  try { st = fs.statSync(CONFIG_FILE); } catch (e) {}
  if (!st) {
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\r\n", "utf8");
      st = fs.statSync(CONFIG_FILE);
    } catch (e) { return cfg; }
  }
  if (!force && st.mtimeMs === cfgMtime) return cfg;
  cfgMtime = st.mtimeMs;

  let raw;
  try { raw = fs.readFileSync(CONFIG_FILE, "utf8").replace(/^\uFEFF/, ""); } catch (e) {
    log("CONFIG read failed: " + e.message + " — keeping mode=" + cfg.mode);
    return cfg;
  }
  let o;
  try { o = JSON.parse(raw); } catch (e) {
    const msg = "CONFIG parse failed: " + e.message;
    if (msg !== lastCfgError) { lastCfgError = msg; log(msg + " — keeping mode=" + cfg.mode); }
    return cfg;
  }
  if (!o || typeof o !== "object") return cfg;
  lastCfgError = "";

  const rawMode = String(o.mode == null ? "" : o.mode).trim();
  const mapped = MODE_ALIASES[rawMode.toLowerCase()] || "";
  const nextLog = o.log !== false;
  logEnabled = nextLog;
  if (rawMode && !mapped) log("CONFIG unknown mode \"" + rawMode + "\" — keeping mode=" + cfg.mode);
  const nextMode = mapped || cfg.mode;
  if (nextMode !== cfg.mode) log("CONFIG mode " + cfg.mode + " -> " + nextMode);
  cfg = { mode: nextMode, log: nextLog };
  return cfg;
}

// Save config written by the settings UI. Applied immediately: `cfg` is updated
// in place and cfgMtime is refreshed so the next downloadRichMedia sees it.
function saveConfigFromUI(next) {
  const prevMode = cfg.mode;
  const normalized = { mode: next.mode, log: next.log !== false };
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(normalized, null, 2) + "\r\n", "utf8");
    cfg = normalized;
    cfgMtime = fs.statSync(CONFIG_FILE).mtimeMs;
    lastCfgError = "";
    logEnabled = true;
    if (prevMode !== normalized.mode) log("CONFIG mode " + prevMode + " -> " + normalized.mode + " (settings)");
    else log("CONFIG saved from settings mode=" + normalized.mode + " log=" + normalized.log);
    logEnabled = normalized.log;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------------------------------------------------------------- active chat state

// channel -> { peer, chatType, at }
const activeByChannel = new Map();
let lastActive = null; // most recent { peer, chatType, at, channel }

function setActive(channel, peer, chatType, source) {
  if (!peer) return;
  const prev = activeByChannel.get(channel);
  const rec = { peer: String(peer), chatType: chatType == null ? null : Number(chatType), at: Date.now(), channel };
  activeByChannel.set(channel, rec);
  lastActive = rec;
  if (!prev || prev.peer !== rec.peer) {
    log("STATE active peer=" + rec.peer + " chatType=" + rec.chatType + " source=" + source + " channel=" + channel);
  }
}

function clearActive(channel, peer, source) {
  const cur = activeByChannel.get(channel);
  if (!cur) return;
  if (peer && cur.peer !== String(peer)) return;
  activeByChannel.delete(channel);
  if (lastActive && lastActive.channel === channel && lastActive.peer === cur.peer) lastActive = null;
  log("STATE cleared peer=" + cur.peer + " source=" + source + " channel=" + channel);
}

function getActive(channel) {
  const cur = activeByChannel.get(channel);
  if (cur) return cur;
  // Fallback only for a very recent event that arrived on a sibling channel
  // (e.g. main window vs a pooled chat view); never lets a stale chat leak through.
  if (lastActive && Date.now() - lastActive.at < FALLBACK_ACTIVE_MS) return lastActive;
  return null;
}

function handleAio(req, channel) {
  const p0 = req.payload && req.payload[0];
  const list = p0 && p0.info_list;
  if (!Array.isArray(list)) return;
  for (const it of list) {
    if (!it) continue;
    const peerObj = it.peer || {};
    const peer = String(peerObj.peerUid || "");
    const opt = Number(it.option);
    if (!peer) continue;
    if (opt === 1) setActive(channel, peer, peerObj.chatType, "enterOrExitAio:1");
    else if (opt === 2) clearActive(channel, peer, "enterOrExitAio:2");
    else log("AIO unknown option=" + it.option + " peer=" + peer);
  }
}

function handleRecent(req, channel) {
  const p0 = req.payload && req.payload[0];
  const peer = p0 && p0.peerUid != null ? String(p0.peerUid) : "";
  if (peer) setActive(channel, peer, null, "changeRecentContacPeerUid");
}

// ---------------------------------------------------------------- decision

function decide(g, channel) {
  const c = loadConfig(false);
  const mode = c.mode;
  const trigger = Number(g.triggerType);
  const chatType = Number(g.chatType);
  const dlType = Number(g.downloadType);
  const peer = String(g.peerUid == null ? "" : g.peerUid);

  if (mode === "off") return { allow: true, why: "off" };
  if (trigger === 0) return { allow: true, why: "manual" };
  if (trigger !== 1) return { allow: true, why: "unknown-trigger-" + g.triggerType };
  if (chatType !== 2) return { allow: true, why: "not-group-chatType-" + g.chatType };
  // From here on: group chat, automatic preload / download (triggerType=1, chatType=2)

  if (mode === "strict") return { allow: false, why: "strict-block-auto" };

  if (mode === "thumb") {
    if (dlType === 2) return { allow: true, why: "thumb-auto-allowed" };
    return { allow: false, why: "thumb-block-original" };
  }

  // follow / follow_thumb: only the currently active chat may auto-load
  const act = getActive(channel);
  if (!act || act.peer !== peer) {
    return { allow: false, why: "follow-block-not-current" + (act ? " active=" + act.peer : " active=none") };
  }
  if (mode === "follow_thumb" && dlType !== 2) {
    return { allow: false, why: "follow_thumb-block-original" };
  }
  return { allow: true, why: mode === "follow_thumb" ? "follow_thumb-current-thumb" : "follow-auto-current" };
}

// ---------------------------------------------------------------- IPC tap

function kindOf(g) {
  const p = String(g.filePath || "");
  if (/[\\/]nt_data[\\/]Emoji[\\/]/i.test(p)) return "emoji";
  if (/[\\/]nt_data[\\/]Pic[\\/]/i.test(p)) return "pic";
  return "other";
}

// ---------------------------------------------------------------- history ledger (v1.2.0)

// stats.json? No: history.json holds lifetime totals only. `stats` below is the
// current QQ run and still starts from zero on every restart.
//   allowed / blocked / manual : same meaning as the current-run counters
//   blockedKind                : BLOCK split by request kind (pic / emoji / other)
//   blockedDl                  : BLOCK split by downloadType ("1" 原图, "2" 缩略图, other)
//   since / updatedAt          : first and latest recorded event (ms)
const HISTORY_SCHEMA = 1;
let history = null;
let historyError = "";

function emptyHistory() {
  return {
    schema: HISTORY_SCHEMA,
    since: 0,
    updatedAt: 0,
    allowed: 0,
    blocked: 0,
    manual: 0,
    blockedKind: { pic: 0, emoji: 0, other: 0 },
    blockedDl: { "1": 0, "2": 0, other: 0 },
  };
}

function count(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function normalizeHistory(o) {
  const h = emptyHistory();
  if (!o || typeof o !== "object") return h;
  h.since = count(o.since);
  h.updatedAt = count(o.updatedAt);
  h.allowed = count(o.allowed);
  h.blocked = count(o.blocked);
  h.manual = count(o.manual);
  const bk = o.blockedKind && typeof o.blockedKind === "object" ? o.blockedKind : {};
  h.blockedKind.pic = count(bk.pic);
  h.blockedKind.emoji = count(bk.emoji);
  h.blockedKind.other = count(bk.other);
  const bd = o.blockedDl && typeof o.blockedDl === "object" ? o.blockedDl : {};
  h.blockedDl["1"] = count(bd["1"]);
  h.blockedDl["2"] = count(bd["2"]);
  h.blockedDl.other = count(bd.other);
  return h;
}

function copyHistory(h) {
  if (!h) return null;
  return {
    schema: h.schema,
    since: h.since,
    updatedAt: h.updatedAt,
    allowed: h.allowed,
    blocked: h.blocked,
    manual: h.manual,
    blockedKind: Object.assign({}, h.blockedKind),
    blockedDl: Object.assign({}, h.blockedDl),
  };
}

function saveHistory() {
  if (!history) return;
  try {
    const text = JSON.stringify(history, null, 2) + "\r\n";
    const tmp = HISTORY_FILE + ".tmp";
    fs.writeFileSync(tmp, text, "utf8");
    try {
      fs.renameSync(tmp, HISTORY_FILE);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch (_) {}
      fs.writeFileSync(HISTORY_FILE, text, "utf8");
    }
    historyError = "";
  } catch (e) {
    const msg = "HISTORY save failed: " + e.message;
    if (msg !== historyError) { historyError = msg; log(msg); }
  }
}

// One-time migration for users coming from v1.0/v1.1: their past work only
// exists as DL lines in the log (current file + one rotated generation), so
// turn those lines into lifetime totals. After this, history.json is the source
// of truth and the log is never re-counted on normal restarts.
function seedHistoryFromLog() {
  const h = emptyHistory();
  const re = /^\[([^\]]+)\] DL (ALLOW|BLOCK) mode=\S+ why=\S+(?: active=\S+)? kind=(\S+) trigger=(\d+) downSrc=\d+ chatType=\d+ dlType=(\d+)/;
  let events = 0;
  for (const file of [LOG_FILE + ".1", LOG_FILE]) {
    let text = "";
    try { text = fs.readFileSync(file, "utf8"); } catch (e) { continue; }
    for (const line of text.split(/\r?\n/)) {
      const m = re.exec(line);
      if (!m) continue;
      const ts = Date.parse(m[1]) || 0;
      const allow = m[2] === "ALLOW";
      const kind = (m[3] === "pic" || m[3] === "emoji" || m[3] === "other") ? m[3] : "other";
      const dl = m[5];
      events++;
      if (allow) h.allowed++;
      else {
        h.blocked++;
        h.blockedKind[kind]++;
        if (dl === "1") h.blockedDl["1"]++;
        else if (dl === "2") h.blockedDl["2"]++;
        else h.blockedDl.other++;
      }
      if (Number(m[4]) === 0) h.manual++;
      if (ts && (!h.since || ts < h.since)) h.since = ts;
      if (ts > h.updatedAt) h.updatedAt = ts;
    }
  }
  return { history: h, events };
}

function initHistory() {
  if (fs.existsSync(HISTORY_FILE)) {
    try {
      const raw = fs.readFileSync(HISTORY_FILE, "utf8").replace(/^\uFEFF/, "");
      history = normalizeHistory(JSON.parse(raw));
      return;
    } catch (e) {
      log("HISTORY read failed: " + e.message + " — will rebuild from log");
    }
  }
  const seeded = seedHistoryFromLog();
  history = seeded.history;
  if (seeded.events > 0) {
    log("HISTORY backfilled from log: events=" + seeded.events + " allowed=" + history.allowed + " blocked=" + history.blocked + " manual=" + history.manual);
  }
  saveHistory();
}

function recordHistory(d, kind, g) {
  if (!history) return;
  const now = Date.now();
  if (!history.since) history.since = now;
  history.updatedAt = now;
  if (d.allow) history.allowed++;
  else {
    history.blocked++;
    const k = (kind === "pic" || kind === "emoji" || kind === "other") ? kind : "other";
    history.blockedKind[k]++;
    const dl = Number(g.downloadType);
    if (dl === 1) history.blockedDl["1"]++;
    else if (dl === 2) history.blockedDl["2"]++;
    else history.blockedDl.other++;
  }
  if (Number(g.triggerType) === 0) history.manual++;
  saveHistory();
}

// ---------------------------------------------------------------- settings IPC

const stats = { since: Date.now(), allowed: 0, blocked: 0, manual: 0, byReason: Object.create(null), last: null };

function getState() {
  loadConfig(false);
  const active = [];
  for (const [channel, rec] of activeByChannel) {
    active.push({ channel, peer: rec.peer, chatType: rec.chatType, at: rec.at });
  }
  return {
    version: VERSION,
    mode: cfg.mode,
    log: cfg.log,
    dataDir: DATA_DIR,
    configFile: CONFIG_FILE,
    logFile: LOG_FILE,
    historyFile: HISTORY_FILE,
    active,
    lastActive: lastActive ? { peer: lastActive.peer, chatType: lastActive.chatType, at: lastActive.at } : null,
    stats: {
      since: stats.since,
      allowed: stats.allowed,
      blocked: stats.blocked,
      manual: stats.manual,
      byReason: Object.assign({}, stats.byReason),
      last: stats.last ? Object.assign({}, stats.last) : null,
    },
    history: copyHistory(history),
  };
}

function registerSettingsIpc(ipcMain) {
  const handlers = {
    "qq_lazy_media:get-state": () => getState(),
    "qq_lazy_media:set-mode": (_ev, mode) => {
      const m = String(mode == null ? "" : mode).trim();
      if (!["off", "strict", "follow", "thumb", "follow_thumb"].includes(m)) {
        return Object.assign(getState(), { ok: false, error: "unknown mode" });
      }
      const res = saveConfigFromUI({ mode: m, log: cfg.log });
      return Object.assign(getState(), res);
    },
    "qq_lazy_media:set-log": (_ev, enabled) => {
      const res = saveConfigFromUI({ mode: cfg.mode, log: !!enabled });
      return Object.assign(getState(), res);
    },
  };
  for (const ch of Object.keys(handlers)) {
    try { ipcMain.handle(ch, handlers[ch]); } catch (e) { log("register " + ch + " failed: " + e.message); }
  }
}

function handle(channel, args) {
  if (typeof channel !== "string") return true;
  if (!(channel.startsWith("RM_IPCFROM_RENDERER") || channel.startsWith("ns-"))) return true;
  // Electron calls ipcMain.emit(channel, event, ...sentArgs)
  const sent = args.slice(1);
  let req = null;
  for (const a of sent) {
    if (a && typeof a === "object" && typeof a.cmdName === "string") { req = a; break; }
  }
  if (!req) return true;
  const cmd = req.cmdName;

  if (cmd === "nodeIKernelMsgService/enterOrExitAio") { handleAio(req, channel); return true; }
  if (cmd === "changeRecentContacPeerUid") { handleRecent(req, channel); return true; }
  if (cmd !== "nodeIKernelMsgService/downloadRichMedia") return true;

  const p0 = req.payload && req.payload[0];
  const g = p0 && p0.getReq;
  if (!g) { log("DL ALLOW no-getReq cmdType=" + req.cmdType); return true; }

  const d = decide(g, channel);
  const kind = kindOf(g);
  stats[d.allow ? "allowed" : "blocked"]++;
  if (Number(g.triggerType) === 0) stats.manual++;
  stats.byReason[d.why] = (stats.byReason[d.why] || 0) + 1;
  stats.last = {
    at: Date.now(), allow: d.allow, why: d.why, mode: cfg.mode, kind,
    trigger: Number(g.triggerType), downloadType: Number(g.downloadType),
    chatType: Number(g.chatType), peer: String(g.peerUid == null ? "" : g.peerUid),
    base: path.basename(String(g.filePath || "")),
  };
  recordHistory(d, kind, g);
  const line = "DL " + (d.allow ? "ALLOW" : "BLOCK") +
    " mode=" + cfg.mode + " why=" + d.why + " kind=" + kind +
    " trigger=" + g.triggerType + " downSrc=" + g.downSourceType +
    " chatType=" + g.chatType + " dlType=" + g.downloadType +
    " peer=" + g.peerUid + " msg=" + g.msgId + " elem=" + g.elementId +
    " path=" + g.filePath;
  log(line);
  return d.allow;
}

function install() {
  let ipcMain = null;
  try { ipcMain = require("electron").ipcMain; } catch (e) { log("require electron failed: " + e.message); return; }
  const FLAG = Symbol.for("qq_lazy_media.ipc_wrapper");
  if (ipcMain[FLAG]) { log("qq_lazy_media already installed in this process; skip double wrap"); return; }
  const origEmit = ipcMain.emit;
  ipcMain.emit = function (channel, ...args) {
    let allow = true;
    try { allow = handle(channel, args); } catch (e) { try { log("ERR handle " + e.stack); } catch (_) {} }
    if (allow === false) return undefined;
    return origEmit.apply(this, [channel, ...args]);
  };
  try { Object.defineProperty(ipcMain, FLAG, { value: true, enumerable: false }); } catch (e) { ipcMain[FLAG] = true; }
  loadConfig(true);
  initHistory();
  log("=== qq_lazy_media v" + VERSION + " installed pid=" + process.pid + " electron=" + process.versions.electron + " node=" + process.versions.node + " dataDir=" + DATA_DIR + " mode=" + cfg.mode + " ===");
  registerSettingsIpc(ipcMain);
}

install();

// LiteLoaderQQNT calls this hook for every BrowserWindow it instruments.
function onBrowserWindowCreated(window) {
  try { log("WINDOW created id=" + window.id + " url=" + window.webContents.getURL()); } catch (e) {}
}

module.exports = { onBrowserWindowCreated, VERSION };
