// qq_lazy_media v1.4.2
// QQNT rich-media lazy-loading controller (LiteLoaderQQNT, main process).
// v1.1.0: adds the in-QQ settings view (renderer.js + preload.js) and a small
// state IPC for it; decision logic is unchanged from v1.0.0.
// v1.2.0: adds the cross-restart history ledger (history.json); every
// download request now updates both the current-run stats and lifetime totals.
// On first upgrade it backfills lifetime totals from the existing plugin log.
// v1.2.1: settings copy now says simply "历史累计" (the private nickname stays out
// of the plugin UI); no behavior or data-format change.
// v1.3.0: version-tolerant normalization and diagnostics. QQ's private IPC is
// parsed by field shape, never by QQ version number: recognized trigger /
// chatType / downloadType values drive decisions as before, while missing or
// unrecognized values fail open and are counted in stats.diag (and logged once
// per affected request). Unknown downloadType is no longer treated as an
// original in thumb-based modes. Config and history.json formats are unchanged.
// v1.3.1: (1) viewer-open association. Double-clicking a thumbnail emits
// openMediaViewer (BusinessApi) just before QQ's triggerType=1 original request
// and its triggerType=0 follow-up. The selected item is remembered briefly; if
// normal policy would block that first auto original, it is allowed as the
// user's manual view ("viewer-open", counted once) and the immediate
// triggerType=0 follow-up is passed through without a second count.
// (2) Lifetime diagnostics ledger in diag.json + redacted export for support.
// (3) Maintenance IPC: clear logs, reset history totals. Schema stayed 1.
// v1.4.0: mid-term features. (1) Per-group overrides in config.groupOverrides:
// each group peerUid may pin one of off / thumb / strict, taking precedence over
// the global mode for that group's automatic requests (global "off" remains a
// full pass-through). (2) Type exemptions in config.typeExempt: emoji and/or
// gif automatic requests bypass blocking in the global policy. Size cannot be
// used: downloadRichMedia getReq carries no file size and getFileSize is only
// issued by the viewer after the file is already on disk. Config and history
// schemas remain backwards compatible (both new fields are optional).
// v1.4.1: the settings footer version label is a clickable link that opens the
// project homepage in the default browser via shell.openExternal. No decision
// or data-format changes.
// v1.4.2: videos and files are no longer swallowed by the picture policy.
// A click-to-download for them reaches QQ as downloadRichMedia with
// triggerType=1 + downloadType=1 and no filePath (kind "other"), the same
// shape as an automatic original preload, so blocking it made the click do
// nothing. Group-chat automatic original requests for non-picture media now
// pass through as "pass-non-picture". Picture/emoji decisions, video
// thumbnails and the settings/data formats are unchanged.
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

const VERSION = "1.4.2";
const HOMEPAGE_URL = "https://github.com/wg96644364/qq_lazy_media";
const PROFILE = process.env.LITELOADERQQNT_PROFILE || "";
const DATA_DIR = PROFILE ? path.join(PROFILE, "data", "qq_lazy_media") : path.join(__dirname, "data");
const CONFIG_FILE = path.join(DATA_DIR, "config.json");
const LOG_FILE = path.join(DATA_DIR, "qq_lazy_media.log");
const HISTORY_FILE = path.join(DATA_DIR, "history.json");
const DIAG_FILE = path.join(DATA_DIR, "diag.json");
const LOG_MAX_BYTES = 2 * 1024 * 1024;
const FALLBACK_ACTIVE_MS = 5000;
// openMediaViewer -> first auto original request arrived after ~46 ms in the
// probe trace; the viewer's own triggerType=0 request followed ~0.7-1.0 s later.
const VIEWER_TTL_MS = 4000;
const VIEWER_FOLLOWUP_MS = 5000;

const DEFAULT_CONFIG = { mode: "follow_thumb", log: true };

// Per-group overrides are intentionally limited to stable per-group policies;
// follow / follow_thumb depend on the active chat and are not meaningful as a
// single group's fixed override.
const GROUP_OVERRIDE_MODES = ["off", "thumb", "strict"];
const GROUP_OVERRIDE_ALIASES = {
  off: "off", observe: "off", pass: "off",
  thumb: "thumb", thumbnail: "thumb", thumb_only: "thumb", "thumb-only": "thumb",
  strict: "strict", block_auto: "strict",
};
const EXEMPT_KEYS = ["emoji", "gif"];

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

let cfg = { mode: "follow_thumb", log: true, groupOverrides: {}, typeExempt: { emoji: false, gif: false } };
let cfgMtime = -1;
let lastCfgError = "";

function normalizeGroupOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const k0 of Object.keys(raw)) {
    if (k0 === "__proto__" || k0 === "constructor" || k0 === "prototype") continue;
    const peer = String(k0).trim();
    if (!peer || peer.length > 80) continue;
    const vRaw = raw[k0];
    if (typeof vRaw !== "string") continue;
    const mapped = GROUP_OVERRIDE_ALIASES[vRaw.trim().toLowerCase()] || "";
    if (mapped) out[peer] = mapped;
  }
  return out;
}

function normalizeTypeExempt(raw) {
  const out = { emoji: false, gif: false };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const k of EXEMPT_KEYS) out[k] = raw[k] === true;
  return out;
}

function configToDisk(c) {
  const out = { mode: c.mode, log: c.log !== false };
  const overrides = normalizeGroupOverrides(c.groupOverrides);
  if (Object.keys(overrides).length) out.groupOverrides = overrides;
  const exempt = normalizeTypeExempt(c.typeExempt);
  if (exempt.emoji || exempt.gif) out.typeExempt = exempt;
  return out;
}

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
  cfg = {
    mode: nextMode,
    log: nextLog,
    groupOverrides: normalizeGroupOverrides(o.groupOverrides),
    typeExempt: normalizeTypeExempt(o.typeExempt),
  };
  return cfg;
}

// Save config written by the settings UI. Applied immediately: `cfg` is updated
// in place and cfgMtime is refreshed so the next downloadRichMedia sees it.
function saveConfigFromUI(next) {
  const prevMode = cfg.mode;
  const normalized = {
    mode: next.mode,
    log: next.log !== false,
    groupOverrides: normalizeGroupOverrides(next.groupOverrides !== undefined ? next.groupOverrides : cfg.groupOverrides),
    typeExempt: normalizeTypeExempt(next.typeExempt !== undefined ? next.typeExempt : cfg.typeExempt),
  };
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(configToDisk(normalized), null, 2) + "\r\n", "utf8");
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

// ---------------------------------------------------------------- normalization
// QQ's private IPC is version-dependent. Everything below is normalized by
// field shape (never by QQ version number). Missing or unrecognized values
// become "unknown" and are counted in stats.diag; policy stays fail-open.

function readFirst(obj, names) {
  if (!obj || typeof obj !== "object") return undefined;
  for (const name of names) {
    const v = obj[name];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function toNumberOrNull(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function textOrEmpty(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

function rawText(v) {
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  return String(v);
}

function logNum(raw, num) {
  return num === null ? rawText(raw) : String(num);
}

function payloadFirst(req) {
  const p = req && req.payload;
  if (Array.isArray(p)) return p[0];
  return p;
}

function classifyDownload(g) {
  const rawTrigger = readFirst(g, ["triggerType", "trigger_type"]);
  const triggerNum = toNumberOrNull(rawTrigger);
  let trigger = "unknown";
  if (triggerNum === 0) trigger = "manual";
  else if (triggerNum === 1) trigger = "auto";

  const rawChat = readFirst(g, ["chatType", "chat_type"]);
  const chatNum = toNumberOrNull(rawChat);
  let chatKind = "unknown";
  if (chatNum === 2) chatKind = "group";
  else if (chatNum === 1) chatKind = "private";

  const rawDl = readFirst(g, ["downloadType", "download_type"]);
  const dlNum = toNumberOrNull(rawDl);
  let mediaKind = "unknown";
  if (dlNum === 1) mediaKind = "original";
  else if (dlNum === 2) mediaKind = "thumbnail";

  const rawDownSrc = readFirst(g, ["downSourceType", "down_source_type"]);
  const downSrcNum = toNumberOrNull(rawDownSrc);

  return {
    trigger, triggerNum, rawTrigger,
    chatKind, chatNum, rawChat,
    mediaKind, dlNum, rawDl,
    downSrcNum, rawDownSrc,
    peer: textOrEmpty(readFirst(g, ["peerUid", "peer_uid"])),
    msgId: textOrEmpty(readFirst(g, ["msgId", "msg_id"])),
    elementId: textOrEmpty(readFirst(g, ["elementId", "element_id"])),
    filePath: textOrEmpty(readFirst(g, ["filePath", "file_path"])),
    unknownTrigger: trigger === "unknown" ? rawText(rawTrigger) : "",
    unknownChat: chatKind === "unknown" ? rawText(rawChat) : "",
    unknownMedia: mediaKind === "unknown" ? rawText(rawDl) : "",
  };
}

function commandAction(cmd) {
  const s = String(cmd || "");
  const slash = s.lastIndexOf("/");
  const base = (slash >= 0 ? s.slice(slash + 1) : s).toLowerCase();
  if (base === "enterorexitaio") return "aio";
  if (base === "changerecentcontacpeeruid" || base === "changerecentcontactpeeruid") return "recent";
  if (base === "downloadrichmedia") return "download";
  if (base === "openmediaviewer") return "viewer";
  return "";
}

// ---------------------------------------------------------------- active chat state

// channel -> { peer, chatType, at }
const activeByChannel = new Map();
let lastActive = null; // most recent { peer, chatType, at, channel }

// Groups observed during this run (enterOrExitAio chatType=2 or automatic group
// download requests). Only used to populate the settings picker; the actual
// override rules live in config.json and persist independently.
const recentGroups = new Map(); // peer -> { peer, at, count }
function noteGroupPeer(peer) {
  const p = String(peer || "").trim();
  if (!p) return;
  const cur = recentGroups.get(p) || { peer: p, at: 0, count: 0 };
  cur.at = Date.now();
  cur.count++;
  recentGroups.set(p, cur);
  if (recentGroups.size > 30) {
    const oldest = Array.from(recentGroups.values()).sort((a, b) => a.at - b.at);
    while (recentGroups.size > 30 && oldest.length) {
      const rec = oldest.shift();
      if (recentGroups.get(rec.peer) === rec) recentGroups.delete(rec.peer);
    }
  }
}

function setActive(channel, peer, chatType, source) {
  if (!peer) return;
  const prev = activeByChannel.get(channel);
  const rec = { peer: String(peer), chatType: chatType == null ? null : Number(chatType), at: Date.now(), channel };
  activeByChannel.set(channel, rec);
  lastActive = rec;
  if (rec.chatType === 2) noteGroupPeer(rec.peer);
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
  const p0 = payloadFirst(req);
  const list = readFirst(p0, ["info_list", "infoList"]);
  if (!Array.isArray(list)) {
    bumpDiag("aioMalformed", "reason=info-list-missing");
    log("DIAG aio-malformed reason=info-list-missing");
    return;
  }
  for (const it of list) {
    if (!it || typeof it !== "object") {
      bumpDiag("aioMalformed", "reason=item-not-object");
      log("DIAG aio-malformed reason=item-not-object");
      continue;
    }
    const peerObj = readFirst(it, ["peer"]);
    const peerRaw = peerObj && typeof peerObj === "object"
      ? readFirst(peerObj, ["peerUid", "peer_uid", "uid"])
      : readFirst(it, ["peerUid", "peer_uid"]);
    const peer = textOrEmpty(peerRaw);
    const chatRaw = peerObj && typeof peerObj === "object"
      ? readFirst(peerObj, ["chatType", "chat_type"])
      : undefined;
    const chatType = toNumberOrNull(chatRaw !== undefined ? chatRaw : readFirst(it, ["chatType", "chat_type"]));
    const optionRaw = readFirst(it, ["option"]);
    const opt = toNumberOrNull(optionRaw);
    if (!peer) {
      bumpDiag("aioMalformed", "reason=peer-missing option=" + rawText(optionRaw));
      log("DIAG aio-malformed reason=peer-missing option=" + rawText(optionRaw));
      continue;
    }
    if (opt === 1) setActive(channel, peer, chatType, "enterOrExitAio:1");
    else if (opt === 2) clearActive(channel, peer, "enterOrExitAio:2");
    else {
      bumpDiag("aioUnknownOption", "option=" + rawText(optionRaw));
      log("AIO unknown option=" + rawText(optionRaw) + " peer=" + peer);
    }
  }
}

function handleRecent(req, channel) {
  const p0 = payloadFirst(req);
  const peer = textOrEmpty(readFirst(p0, ["peerUid", "peer_uid"]));
  if (peer) {
    setActive(channel, peer, null, "changeRecentContacPeerUid");
    return;
  }
  bumpDiag("recentMalformed", "reason=peer-missing");
  log("DIAG recent-malformed reason=peer-missing");
}

// ---------------------------------------------------------------- decision

function exemptionFor(norm, kind, c) {
  const te = normalizeTypeExempt(c.typeExempt);
  if (kind === "emoji" && te.emoji) return "emoji";
  if (te.gif) {
    const p = String(norm.filePath || "").split(/[?#]/)[0];
    if (/\.gif$/i.test(p)) return "gif";
  }
  return "";
}

function decide(norm, channel, kind) {
  const c = loadConfig(false);
  const mode = c.mode;

  // Global "off" stays a full pass-through (emergency/observation switch);
  // per-group overrides and type exemptions only refine the blocking modes.
  if (mode === "off") return { allow: true, why: "off" };
  if (norm.trigger === "manual") return { allow: true, why: "manual" };
  if (norm.trigger !== "auto") return { allow: true, why: "unknown-trigger-" + norm.unknownTrigger };
  if (norm.chatKind !== "group") {
    if (norm.chatKind === "private") return { allow: true, why: "not-group-chatType-" + norm.chatNum };
    return { allow: true, why: "unknown-chatType-" + norm.unknownChat };
  }
  // From here on: group chat, automatic preload / download (triggerType=1, chatType=2)

  // v1.4.2: only pictures (Pic / Emoji storage paths) are governed here.
  // Video and file originals arrive as downloadType=1 + triggerType=1 with
  // no filePath even when the user clicks download, so the picture policy
  // must not decide them; leave them to QQ untouched.
  if (kind === "other" && norm.mediaKind !== "thumbnail") {
    return { allow: true, why: "pass-non-picture" };
  }

  // v1.4.0: explicit per-group override wins over the global mode and over
  // global type exemptions for that group's automatic requests.
  const override = c.groupOverrides[norm.peer] || "";
  if (override === "off") return { allow: true, why: "group-off" };
  if (override === "strict") return { allow: false, why: "group-strict-block-auto" };
  if (override === "thumb") {
    if (norm.mediaKind === "thumbnail") return { allow: true, why: "group-thumb-auto-allowed" };
    if (norm.mediaKind === "original") return { allow: false, why: "group-thumb-block-original" };
    return { allow: true, why: "group-thumb-unknown-downloadType-" + norm.unknownMedia };
  }

  let base;
  if (mode === "strict") {
    base = { allow: false, why: "strict-block-auto" };
  } else if (mode === "thumb") {
    if (norm.mediaKind === "thumbnail") base = { allow: true, why: "thumb-auto-allowed" };
    else if (norm.mediaKind === "original") base = { allow: false, why: "thumb-block-original" };
    else base = { allow: true, why: "thumb-unknown-downloadType-" + norm.unknownMedia };
  } else {
    // follow / follow_thumb: only the currently active chat may auto-load
    const act = getActive(channel);
    if (!act || act.peer !== norm.peer) {
      base = { allow: false, why: "follow-block-not-current" + (act ? " active=" + act.peer : " active=none") };
    } else if (mode === "follow_thumb") {
      if (norm.mediaKind === "thumbnail") base = { allow: true, why: "follow_thumb-current-thumb" };
      else if (norm.mediaKind === "original") base = { allow: false, why: "follow_thumb-block-original" };
      else base = { allow: true, why: "follow_thumb-unknown-downloadType-" + norm.unknownMedia };
    } else {
      base = { allow: true, why: "follow-auto-current" };
    }
  }

  // v1.4.0 type exemptions: when the global policy would block an automatic
  // request, exempt types (Emoji storage path / .gif path) are allowed whole.
  if (!base.allow) {
    const ex = exemptionFor(norm, kind, c);
    if (ex) return { allow: true, why: "exempt-" + ex };
  }
  return base;
}

// ---------------------------------------------------------------- IPC tap

function kindOf(g) {
  const p = String(readFirst(g, ["filePath", "file_path"]) || "");
  if (/[\\/]nt_data[\\/]Emoji[\\/]/i.test(p)) return "emoji";
  if (/[\\/]nt_data[\\/]Pic[\\/]/i.test(p)) return "pic";
  return "other";
}

// ---------------------------------------------------------------- viewer-open association (v1.3.1)
// Probe trace (2026-12-30, QQ 9.9.25 and 9.9.38):
//   openMediaViewer {index, mediaList:[{context:{peerUid,msgId,elementId,...}}]}
//   +46 ms  downloadRichMedia triggerType=1 downloadType=1 (same msg/element)
//   +~0.97s downloadRichMedia triggerType=0 downloadType=1 (same msg/element)
// The first one is what the user's click caused, not an automatic preload. When
// the ordinary policy would block it we allow it as the user's manual view and
// mark the ledger once; the immediate triggerType=0 follow-up is passed through
// untouched (it is QQ's own request) but not counted a second time.

const viewerPending = new Map(); // key -> { at, followUntil, counted, chatType, channel }

function viewerKeyOf(peer, msgId, elementId) {
  if (!peer || !msgId || !elementId) return "";
  return peer + "|" + msgId + "|" + elementId;
}

function pruneViewer(now) {
  for (const [key, rec] of viewerPending) {
    if (now - rec.at > VIEWER_TTL_MS && (!rec.followUntil || now > rec.followUntil)) viewerPending.delete(key);
  }
}

function handleViewer(req, channel) {
  const p0 = payloadFirst(req);
  const list = p0 && typeof p0 === "object" ? readFirst(p0, ["mediaList", "media_list"]) : undefined;
  if (!Array.isArray(list) || !list.length) {
    bumpDiag("viewerMalformed", "reason=media-list-missing");
    log("DIAG viewer-malformed reason=media-list-missing");
    return;
  }
  let idx = toNumberOrNull(readFirst(p0, ["index"]));
  if (idx === null || idx < 0 || idx >= list.length || Math.floor(idx) !== idx) idx = 0;
  const item = list[idx];
  if (!item || typeof item !== "object") {
    bumpDiag("viewerMalformed", "reason=item-not-object index=" + idx);
    log("DIAG viewer-malformed reason=item-not-object index=" + idx);
    return;
  }
  const ctx = readFirst(item, ["context"]);
  if (!ctx || typeof ctx !== "object") {
    bumpDiag("viewerMalformed", "reason=context-missing");
    log("DIAG viewer-malformed reason=context-missing");
    return;
  }
  const peer = textOrEmpty(readFirst(ctx, ["peerUid", "peer_uid"]));
  const msgId = textOrEmpty(readFirst(ctx, ["msgId", "msg_id"]));
  const elementId = textOrEmpty(readFirst(ctx, ["elementId", "element_id"]));
  const chatType = toNumberOrNull(readFirst(ctx, ["chatType", "chat_type"]));
  const key = viewerKeyOf(peer, msgId, elementId);
  if (!key) {
    bumpDiag("viewerMalformed", "reason=context-fields-missing");
    log("DIAG viewer-malformed reason=context-fields-missing");
    return;
  }
  const now = Date.now();
  pruneViewer(now);
  viewerPending.set(key, { at: now, followUntil: 0, counted: false, chatType, channel });
  log("VIEWER open peer=" + peer + " msg=" + msgId + " elem=" + elementId +
    " chatType=" + (chatType === null ? "null" : chatType));
}

// Only consulted for original-media requests. Returns:
//   { action: "open" }     -> allow as viewer-open manual view, count once
//   { action: "followup" } -> allow the same view's triggerType=0, do not count
//   null                   -> ordinary policy applies untouched
function matchViewer(norm, baseDecision) {
  if (norm.mediaKind !== "original") return null;
  const key = viewerKeyOf(norm.peer, norm.msgId, norm.elementId);
  if (!key) return null;
  const rec = viewerPending.get(key);
  if (!rec) return null;
  const now = Date.now();

  if (norm.trigger === "auto") {
    if (now - rec.at > VIEWER_TTL_MS) {
      if (!rec.followUntil || now > rec.followUntil) viewerPending.delete(key);
      return null;
    }
    // If normal policy already allows it (off / follow in current chat), keep
    // that decision and its normal counting; nothing was mis-counted.
    if (baseDecision.allow || rec.counted) return null;
    rec.counted = true;
    rec.followUntil = now + VIEWER_FOLLOWUP_MS;
    log("VIEWER matched msg=" + norm.msgId + " elem=" + norm.elementId + " -> allow as manual view");
    return { action: "open" };
  }

  if (norm.trigger === "manual" && rec.counted && rec.followUntil && now <= rec.followUntil) {
    return { action: "followup" };
  }
  return null;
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

function recordHistory(d, kind, norm, countAsManual) {
  if (!history) return;
  const now = Date.now();
  if (!history.since) history.since = now;
  history.updatedAt = now;
  if (d.allow) history.allowed++;
  else {
    history.blocked++;
    const k = (kind === "pic" || kind === "emoji" || kind === "other") ? kind : "other";
    history.blockedKind[k]++;
    const dl = norm.dlNum;
    if (dl === 1) history.blockedDl["1"]++;
    else if (dl === 2) history.blockedDl["2"]++;
    else history.blockedDl.other++;
  }
  if (countAsManual) history.manual++;
  saveHistory();
}

// ---------------------------------------------------------------- settings IPC

const DIAG_KEYS = [
  "unknownTrigger", "unknownChatType", "unknownDownloadType",
  "aioUnknownOption", "aioMalformed", "recentMalformed",
  "viewerMalformed", "noGetReq", "handleErrors",
];

function emptyDiag() {
  const d = {};
  for (const k of DIAG_KEYS) d[k] = 0;
  return d;
}

// Lifetime diagnostics ledger (v1.3.1). Kept in its own diag.json so the
// history.json schema stays 1 and clearing history does not wipe diagnostics.
const DIAG_SCHEMA = 1;
let diagLifetime = null;
let diagSaveError = "";

function emptyDiagLedger() {
  return { schema: DIAG_SCHEMA, since: 0, updatedAt: 0, counts: emptyDiag(), last: null };
}

function clipText(v, maxLen) {
  return String(v == null ? "" : v).slice(0, maxLen);
}

function normalizeDiagLedger(o) {
  const d = emptyDiagLedger();
  if (!o || typeof o !== "object") return d;
  d.since = count(o.since);
  d.updatedAt = count(o.updatedAt);
  const c = o.counts && typeof o.counts === "object" ? o.counts : {};
  for (const k of DIAG_KEYS) d.counts[k] = count(c[k]);
  if (o.last && typeof o.last === "object") {
    d.last = {
      at: count(o.last.at),
      key: DIAG_KEYS.includes(o.last.key) ? o.last.key : "other",
      detail: clipText(o.last.detail, 120),
    };
  }
  return d;
}

function copyDiagLedger(d) {
  if (!d) return null;
  return {
    schema: d.schema,
    since: d.since,
    updatedAt: d.updatedAt,
    counts: Object.assign({}, d.counts),
    last: d.last ? { at: d.last.at, key: d.last.key, detail: d.last.detail } : null,
  };
}

function saveDiagLedger() {
  if (!diagLifetime) return;
  try {
    const text = JSON.stringify(diagLifetime, null, 2) + "\r\n";
    const tmp = DIAG_FILE + ".tmp";
    fs.writeFileSync(tmp, text, "utf8");
    try {
      fs.renameSync(tmp, DIAG_FILE);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch (_) {}
      fs.writeFileSync(DIAG_FILE, text, "utf8");
    }
    diagSaveError = "";
  } catch (e) {
    const msg = "DIAG save failed: " + e.message;
    if (msg !== diagSaveError) { diagSaveError = msg; log(msg); }
  }
}

function initDiagLedger() {
  if (fs.existsSync(DIAG_FILE)) {
    try {
      const raw = fs.readFileSync(DIAG_FILE, "utf8").replace(/^\uFEFF/, "");
      diagLifetime = normalizeDiagLedger(JSON.parse(raw));
      return;
    } catch (e) {
      log("DIAG read failed: " + e.message + " — starting a fresh lifetime ledger");
    }
  }
  diagLifetime = emptyDiagLedger();
  saveDiagLedger();
}

const stats = {
  since: Date.now(), allowed: 0, blocked: 0, manual: 0,
  byReason: Object.create(null), last: null, diag: emptyDiag(),
};

function bumpDiag(key, detail) {
  if (stats && stats.diag && typeof stats.diag[key] === "number") stats.diag[key]++;
  if (diagLifetime && typeof diagLifetime.counts[key] === "number") {
    const now = Date.now();
    if (!diagLifetime.since) diagLifetime.since = now;
    diagLifetime.updatedAt = now;
    diagLifetime.counts[key]++;
    diagLifetime.last = { at: now, key, detail: clipText(detail == null ? key : detail, 120) };
    saveDiagLedger();
  }
}

function noteDownloadDiagnostics(norm) {
  const issues = [];
  if (norm.trigger === "unknown") {
    bumpDiag("unknownTrigger", "raw=" + norm.unknownTrigger);
    issues.push("unknown-trigger raw=" + norm.unknownTrigger);
  }
  if (norm.chatKind === "unknown") {
    bumpDiag("unknownChatType", "raw=" + norm.unknownChat);
    issues.push("unknown-chatType raw=" + norm.unknownChat);
  }
  if (norm.mediaKind === "unknown") {
    bumpDiag("unknownDownloadType", "raw=" + norm.unknownMedia);
    issues.push("unknown-downloadType raw=" + norm.unknownMedia);
  }
  if (issues.length) {
    log("DIAG " + issues.join(" | ") + " peer=" + norm.peer +
      " msg=" + norm.msgId + " elem=" + norm.elementId);
  }
}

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
    groupOverrides: Object.assign({}, cfg.groupOverrides),
    typeExempt: normalizeTypeExempt(cfg.typeExempt),
    recentGroups: Array.from(recentGroups.values()).sort((a, b) => b.at - a.at).map((r) => ({ peer: r.peer, at: r.at, count: r.count })),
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
      diag: Object.assign({}, stats.diag),
    },
    diagLifetime: copyDiagLedger(diagLifetime),
    history: copyHistory(history),
  };
}

// Redacted export for support requests. Nothing here may carry peer ids,
// message/element ids, file names/paths or the data directory.
function exportSafeToken(raw) {
  const s = String(raw == null ? "" : raw);
  return /^[A-Za-z0-9_.+=-]{1,24}$/.test(s) ? s : "<redacted>";
}

function exportSafeReason(why) {
  let s = String(why == null ? "" : why);
  s = s.replace(/\bactive=[^\s]+/g, "active=<redacted>");
  const m = /^(unknown-trigger|unknown-chatType|unknown-downloadType|thumb-unknown-downloadType|follow_thumb-unknown-downloadType|group-thumb-unknown-downloadType)-(.+)$/.exec(s);
  if (m) s = m[1] + "-" + exportSafeToken(m[2]);
  return clipText(s, 80);
}

function exportSafeDetail(raw) {
  const s = String(raw == null ? "" : raw);
  // Detail is generated by this plugin: "raw=<token>", "option=<token>",
  // "reason=...", "cmdType=..." or "handle: <error text>". Anything with a
  // slash, backslash, long id-like run or unexpected shape is withheld.
  if (/\d{8,}/.test(s) || /[\\/]/.test(s)) return "<redacted>";
  return /^[A-Za-z0-9_.:=+ -]{0,80}$/.test(s) ? s : "<redacted>";
}

function buildDiagExport() {
  loadConfig(false);
  const d = diagLifetime || emptyDiagLedger();
  const byReason = {};
  for (const [why, n] of Object.entries(stats.byReason)) {
    const key = exportSafeReason(why);
    byReason[key] = (byReason[key] || 0) + n;
  }
  const report = {
    tool: "qq_lazy_media",
    version: VERSION,
    generatedAt: new Date().toISOString(),
    runtime: {
      platform: process.platform,
      electron: process.versions.electron || null,
      node: process.versions.node || null,
    },
    mode: cfg.mode,
    log: cfg.log,
    session: {
      since: stats.since,
      allowed: stats.allowed,
      blocked: stats.blocked,
      manual: stats.manual,
      byReason,
      diag: Object.assign({}, stats.diag),
    },
    history: copyHistory(history),
    diagLifetime: {
      schema: d.schema,
      since: d.since,
      updatedAt: d.updatedAt,
      counts: Object.assign({}, d.counts),
      last: d.last ? { at: d.last.at, key: d.last.key, detail: exportSafeDetail(d.last.detail) } : null,
    },
    redacted: ["dataDir", "peer", "msgId", "elementId", "msg", "elem", "filePath", "fileName", "last.base", "last.peer"],
  };
  return "=== qq_lazy_media diagnostic report (redacted) ===\r\n" +
    JSON.stringify(report, null, 2).replace(/\n/g, "\r\n") + "\r\n";
}

function registerSettingsIpc(ipcMain) {
  const handlers = {
    "qq_lazy_media:get-state": () => getState(),
    "qq_lazy_media:set-mode": (_ev, mode) => {
      loadConfig(false);
      const m = String(mode == null ? "" : mode).trim();
      if (!["off", "strict", "follow", "thumb", "follow_thumb"].includes(m)) {
        return Object.assign(getState(), { ok: false, error: "unknown mode" });
      }
      const res = saveConfigFromUI({ mode: m, log: cfg.log });
      return Object.assign(getState(), res);
    },
    "qq_lazy_media:set-log": (_ev, enabled) => {
      loadConfig(false);
      const res = saveConfigFromUI({ mode: cfg.mode, log: !!enabled });
      return Object.assign(getState(), res);
    },
    "qq_lazy_media:set-group-override": (_ev, peer, mode) => {
      loadConfig(false);
      const p = String(peer == null ? "" : peer).trim();
      if (!p || p.length > 80 || p === "__proto__" || p === "constructor" || p === "prototype") {
        return Object.assign(getState(), { ok: false, error: "invalid group peer" });
      }
      const m = String(mode == null ? "" : mode).trim().toLowerCase();
      const next = Object.assign({}, cfg.groupOverrides);
      if (!m || m === "inherit" || m === "default" || m === "global") {
        delete next[p];
        log("CONFIG group override removed peer=" + p);
      } else if (GROUP_OVERRIDE_MODES.includes(m)) {
        next[p] = m;
        log("CONFIG group override peer=" + p + " mode=" + m);
      } else {
        return Object.assign(getState(), { ok: false, error: "unknown group override mode" });
      }
      const res = saveConfigFromUI({ mode: cfg.mode, log: cfg.log, groupOverrides: next });
      return Object.assign(getState(), res);
    },
    "qq_lazy_media:set-type-exempt": (_ev, key, enabled) => {
      loadConfig(false);
      const k = String(key == null ? "" : key).trim().toLowerCase();
      if (!EXEMPT_KEYS.includes(k)) {
        return Object.assign(getState(), { ok: false, error: "unknown exempt type" });
      }
      const te = normalizeTypeExempt(cfg.typeExempt);
      te[k] = !!enabled;
      const res = saveConfigFromUI({ mode: cfg.mode, log: cfg.log, typeExempt: te });
      return Object.assign(getState(), res);
    },
    "qq_lazy_media:open-homepage": () => {
      try {
        const { shell } = require("electron");
        if (!shell || typeof shell.openExternal !== "function") {
          return { ok: false, error: "shell unavailable" };
        }
        Promise.resolve(shell.openExternal(HOMEPAGE_URL)).catch((e) => {
          try { log("HOMEPAGE open failed: " + ((e && e.message) || e)); } catch (_) {}
        });
        return { ok: true, url: HOMEPAGE_URL };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
    "qq_lazy_media:export-diag": () => {
      try {
        return { ok: true, text: buildDiagExport() };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    },
    "qq_lazy_media:clear-logs": () => {
      try {
        let removed = 0;
        for (const f of [LOG_FILE + ".1", LOG_FILE]) {
          try { if (fs.existsSync(f)) { fs.unlinkSync(f); removed++; } } catch (e) {}
        }
        if (cfg.log) log("LOGS cleared from settings files=" + removed);
        return Object.assign(getState(), { ok: true, removed });
      } catch (e) {
        return Object.assign(getState(), { ok: false, error: e.message });
      }
    },
    "qq_lazy_media:reset-history": () => {
      try {
        history = emptyHistory();
        saveHistory();
        if (cfg.log) log("HISTORY reset from settings");
        if (historyError) return Object.assign(getState(), { ok: false, error: historyError });
        return Object.assign(getState(), { ok: true });
      } catch (e) {
        return Object.assign(getState(), { ok: false, error: e.message });
      }
    },
  };
  for (const ch of Object.keys(handlers)) {
    try { ipcMain.handle(ch, handlers[ch]); } catch (e) { log("register " + ch + " failed: " + e.message); }
  }
}

function handle(channel, args) {
  // Electron calls ipcMain.emit(channel, event, ...sentArgs)
  const sent = args.slice(1);
  let req = null;
  for (const a of sent) {
    if (a && typeof a === "object" && typeof a.cmdName === "string") { req = a; break; }
  }
  if (!req) return true;
  const action = commandAction(req.cmdName);
  if (!action) return true;

  if (action === "aio") { handleAio(req, channel); return true; }
  if (action === "recent") { handleRecent(req, channel); return true; }
  if (action === "viewer") { handleViewer(req, channel); return true; }

  const p0 = payloadFirst(req);
  let g = readFirst(p0, ["getReq", "get_req"]);
  if (!g && p0 && typeof p0 === "object") {
    const direct = readFirst(p0, ["triggerType", "trigger_type", "downloadType", "download_type", "filePath", "file_path"]);
    if (direct !== undefined) g = p0;
  }
  if (!g || typeof g !== "object") {
    bumpDiag("noGetReq", "cmdType=" + rawText(req.cmdType));
    log("DIAG no-getReq cmdType=" + rawText(req.cmdType));
    log("DL ALLOW no-getReq cmdType=" + rawText(req.cmdType));
    return true;
  }

  const norm = classifyDownload(g);
  noteDownloadDiagnostics(norm);
  const kind = kindOf(g);
  if (norm.chatKind === "group") noteGroupPeer(norm.peer);
  let d = decide(norm, channel, kind);
  const viewer = matchViewer(norm, d);
  let countThis = true;
  let countAsManual = norm.trigger === "manual";
  if (viewer && viewer.action === "open") {
    d = { allow: true, why: "viewer-open" };
    countAsManual = true;
  } else if (viewer && viewer.action === "followup") {
    d = { allow: true, why: "viewer-open-followup" };
    countThis = false;
    countAsManual = false;
  }
  if (countThis) {
    stats[d.allow ? "allowed" : "blocked"]++;
    if (countAsManual) stats.manual++;
    stats.byReason[d.why] = (stats.byReason[d.why] || 0) + 1;
    stats.last = {
      at: Date.now(), allow: d.allow, why: d.why, mode: cfg.mode, kind,
      trigger: norm.triggerNum, triggerKind: norm.trigger,
      downloadType: norm.dlNum, mediaKind: norm.mediaKind,
      chatType: norm.chatNum, chatKind: norm.chatKind,
      peer: norm.peer,
      base: path.basename(norm.filePath),
    };
    recordHistory(d, kind, norm, countAsManual);
  }
  const line = "DL " + (d.allow ? "ALLOW" : "BLOCK") +
    " mode=" + cfg.mode + " why=" + d.why + " kind=" + kind +
    " trigger=" + logNum(norm.rawTrigger, norm.triggerNum) +
    " downSrc=" + logNum(norm.rawDownSrc, norm.downSrcNum) +
    " chatType=" + logNum(norm.rawChat, norm.chatNum) +
    " dlType=" + logNum(norm.rawDl, norm.dlNum) +
    " peer=" + norm.peer + " msg=" + norm.msgId + " elem=" + norm.elementId +
    " path=" + norm.filePath;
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
    try { allow = handle(channel, args); } catch (e) {
      try { bumpDiag("handleErrors", "handle: " + (e && e.message ? e.message : "error")); log("ERR handle " + e.stack); } catch (_) {}
    }
    if (allow === false) return undefined;
    return origEmit.apply(this, [channel, ...args]);
  };
  try { Object.defineProperty(ipcMain, FLAG, { value: true, enumerable: false }); } catch (e) { ipcMain[FLAG] = true; }
  loadConfig(true);
  initHistory();
  initDiagLedger();
  log("=== qq_lazy_media v" + VERSION + " installed pid=" + process.pid + " electron=" + process.versions.electron + " node=" + process.versions.node + " dataDir=" + DATA_DIR + " mode=" + cfg.mode + " ===");
  registerSettingsIpc(ipcMain);
}

install();

// LiteLoaderQQNT calls this hook for every BrowserWindow it instruments.
function onBrowserWindowCreated(window) {
  try { log("WINDOW created id=" + window.id + " url=" + window.webContents.getURL()); } catch (e) {}
}

module.exports = { onBrowserWindowCreated, VERSION };
