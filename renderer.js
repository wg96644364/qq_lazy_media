// qq_lazy_media renderer v1.2.1
// In-QQ settings view for LiteLoaderQQNT: exported onSettingWindowCreated(view).
// Talks to the main process only through window.qqLazyMedia (see preload.js).

const VERSION = "1.2.1";

const MODES = [
  { id: "follow", name: "仅当前群", tag: "实验", desc: "当前群的自动请求全部放行；本版 QQ 多在打开群时才发请求，拦截收益有限" },
  { id: "thumb", name: "仅缩略图", tag: "省空间", desc: "聊天里先显示小图；原图等你点开时再下载" },
  { id: "follow_thumb", name: "当前群 + 仅缩略图", tag: "推荐", desc: "只自动加载当前群的缩略图，原图点开才下；其他群一律拦" },
  { id: "strict", name: "严格拦截", tag: "最省", desc: "群的自动加载全部拦下，点哪张才下哪张" },
  { id: "off", name: "关闭 / 观察", tag: "", desc: "不拦截任何请求，只在日志里记录" },
];

const MODE_LABEL = {};
for (const m of MODES) MODE_LABEL[m.id] = m.name;

const LOGO_SVG = [
  '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">',
  '<defs><linearGradient id="qlm-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#57a8ff"/><stop offset="1" stop-color="#2153c7"/></linearGradient></defs>',
  '<rect width="64" height="64" rx="15" fill="url(#qlm-g)"/>',
  '<circle cx="44" cy="19" r="6.5" fill="#ffffff" opacity="0.92"/>',
  '<circle cx="44" cy="19" r="10" fill="#ffffff" opacity="0.10"/>',
  '<path d="M0 41c8-6 16-6 24 0s16 6 24 0 12-5 16-2v25H0z" fill="#ffffff" opacity="0.22"/>',
  '<path d="M0 48c8-5 16-5 24 0s16 5 24 0 12-4 16-1v17H0z" fill="#ffffff" opacity="0.42"/>',
  '<path d="M0 55c8-4 16-4 24 0s16 4 24 0 12-3 16 0v9H0z" fill="#ffffff" opacity="0.55"/>',
  '</svg>',
].join("");

const CSS = `
.qlm-root {
  --qlm-accent: #2f7bf6;
  --qlm-accent-soft: rgba(47, 123, 246, .10);
  --qlm-card: var(--bg_bottom_light, rgba(128,128,128,.08));
  --qlm-border: var(--border_dark, rgba(128,128,128,.22));
  --qlm-text: var(--text_primary, #1f2329);
  --qlm-sub: var(--text_secondary, #6b7280);
  color: var(--qlm-text);
  max-width: 880px;
  margin: 0 auto;
  padding: 20px 18px 40px;
  font-size: 14px;
  line-height: 1.55;
  font-family: inherit;
  box-sizing: border-box;
}
.qlm-root * { box-sizing: border-box; }
.qlm-head { display: flex; align-items: center; gap: 14px; margin: 4px 0 18px; }
.qlm-logo { width: 52px; height: 52px; border-radius: 14px; overflow: hidden; flex: 0 0 52px; box-shadow: 0 6px 18px rgba(47,123,246,.28); }
.qlm-logo svg { display: block; width: 100%; height: 100%; }
.qlm-title { font-size: 22px; font-weight: 700; letter-spacing: .2px; margin: 0; }
.qlm-subtitle { color: var(--qlm-sub); font-size: 12.5px; margin-top: 2px; }
.qlm-badge { margin-left: auto; background: var(--qlm-accent-soft); color: var(--qlm-accent); font-weight: 600; font-size: 12px; padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(47,123,246,.25); white-space: nowrap; }
.qlm-card { background: var(--qlm-card); border: 1px solid var(--qlm-border); border-radius: 14px; padding: 16px 16px 14px; margin-bottom: 14px; }
.qlm-card-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.qlm-card-title { font-size: 15px; font-weight: 650; }
.qlm-card-hint { font-size: 12px; color: var(--qlm-sub); }
.qlm-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
.qlm-mode { position: relative; display: block; padding: 12px 38px 12px 14px; border-radius: 11px; border: 1.5px solid var(--qlm-border); cursor: pointer; transition: border-color .15s ease, background .15s ease; user-select: none; margin: 0; }
.qlm-mode:hover { border-color: rgba(47,123,246,.55); }
.qlm-mode input { position: absolute; opacity: 0; pointer-events: none; }
.qlm-mode.selected { border-color: var(--qlm-accent); background: var(--qlm-accent-soft); }
.qlm-mode-top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; padding-right: 2px; }
.qlm-mode-name { font-weight: 650; font-size: 14px; }
.qlm-tag { font-size: 10.5px; color: var(--qlm-accent); background: rgba(47,123,246,.13); padding: 1px 7px; border-radius: 999px; font-weight: 600; white-space: nowrap; }
.qlm-mode-desc { font-size: 12.5px; color: var(--qlm-sub); line-height: 1.5; }
.qlm-radio { position: absolute; right: 13px; top: 14px; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--qlm-border); transition: all .15s; }
.qlm-mode.selected .qlm-radio { border-color: var(--qlm-accent); background: var(--qlm-accent); }
.qlm-mode.selected .qlm-radio::after { content: ""; position: absolute; left: 5px; top: 5px; width: 6px; height: 6px; border-radius: 50%; background: #fff; }
.qlm-row { display: flex; align-items: center; gap: 14px; padding: 4px 0; }
.qlm-row + .qlm-row { border-top: 1px solid var(--qlm-border); margin-top: 12px; padding-top: 14px; }
.qlm-row-main { flex: 1; min-width: 0; }
.qlm-row-title { font-weight: 600; font-size: 14px; }
.qlm-row-desc { color: var(--qlm-sub); font-size: 12.5px; margin-top: 2px; word-break: break-all; }
.qlm-row-desc.mono { font-family: Consolas, "Cascadia Code", monospace; font-size: 12px; }
.qlm-switch { position: relative; display: inline-block; width: 44px; height: 24px; flex: 0 0 44px; }
.qlm-switch input { opacity: 0; width: 0; height: 0; }
.qlm-slider { position: absolute; inset: 0; cursor: pointer; background: rgba(128,128,128,.35); border-radius: 999px; transition: background .2s; }
.qlm-slider::before { content: ""; position: absolute; width: 18px; height: 18px; left: 3px; top: 3px; background: #fff; border-radius: 50%; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
.qlm-switch input:checked + .qlm-slider { background: var(--qlm-accent); }
.qlm-switch input:checked + .qlm-slider::before { transform: translateX(20px); }
.qlm-btn { border: 1px solid var(--qlm-border); background: transparent; color: var(--qlm-text); border-radius: 8px; padding: 7px 14px; font-size: 13px; cursor: pointer; font-family: inherit; transition: all .15s; white-space: nowrap; }
.qlm-btn:hover { border-color: var(--qlm-accent); color: var(--qlm-accent); background: var(--qlm-accent-soft); }
.qlm-body { display: grid; grid-template-columns: 1fr; }
.qlm-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }
.qlm-stat { border: 1px solid var(--qlm-border); border-radius: 11px; padding: 10px 12px; }
.qlm-stat-num { font-size: 24px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
.qlm-stat.green .qlm-stat-num { color: #1a9c66; }
.qlm-stat.red .qlm-stat-num { color: #e2504a; }
.qlm-stat.blue .qlm-stat-num { color: var(--qlm-accent); }
.qlm-stat-label { font-size: 12px; color: var(--qlm-sub); margin-top: 2px; }
.qlm-active { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 9px 12px; border-radius: 10px; background: rgba(47,123,246,.07); border: 1px dashed rgba(47,123,246,.35); margin-bottom: 8px; }
.qlm-dot { width: 8px; height: 8px; border-radius: 50%; background: #1a9c66; box-shadow: 0 0 0 3px rgba(26,156,102,.18); flex: 0 0 8px; }
.qlm-dot.idle { background: #9aa0a6; box-shadow: none; }
.qlm-active strong { font-weight: 650; }
.qlm-active .qlm-muted { color: var(--qlm-sub); font-size: 12px; margin-left: auto; white-space: nowrap; }
.qlm-last { font-size: 12px; color: var(--qlm-sub); padding: 2px 2px 0; word-break: break-all; line-height: 1.7; }
.qlm-last .ok { color: #1a9c66; font-weight: 600; }
.qlm-last .no { color: #e2504a; font-weight: 600; }
.qlm-hist-card { background: linear-gradient(135deg, rgba(47,123,246,.09), rgba(47,123,246,.02)); }
.qlm-hist-detail { font-size: 12px; color: var(--qlm-sub); padding: 2px 2px 0; word-break: break-all; line-height: 1.7; }
.qlm-notes ul { margin: 0; padding-left: 18px; color: var(--qlm-sub); font-size: 12.5px; line-height: 1.8; }
.qlm-notes li b { color: var(--qlm-text); font-weight: 600; }
.qlm-foot { display: flex; justify-content: space-between; gap: 10px; color: var(--qlm-sub); font-size: 11.5px; padding: 4px 4px 0; word-break: break-all; flex-wrap: wrap; }
.qlm-toast { position: fixed; left: 50%; bottom: 30px; transform: translateX(-50%); background: #1f2937; color: #fff; padding: 8px 16px; border-radius: 10px; font-size: 13px; box-shadow: 0 8px 24px rgba(0,0,0,.3); opacity: 0; pointer-events: none; transition: opacity .2s; z-index: 9999; max-width: 80vw; }
.qlm-toast.show { opacity: .96; }
.qlm-warn { padding: 14px 16px; border-radius: 12px; border: 1px solid rgba(226,80,74,.45); background: rgba(226,80,74,.08); color: var(--qlm-text); font-size: 13px; line-height: 1.7; }
@media (max-width: 620px) { .qlm-stats { grid-template-columns: 1fr 1fr; } .qlm-badge { display: none; } }
`;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function fmtNum(n) {
  const v = Number(n) || 0;
  try { return v.toLocaleString("zh-CN"); } catch (e) { return String(v); }
}

function fmtClock(ms) {
  try {
    const d = new Date(ms);
    const p = (x) => String(x).padStart(2, "0");
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  } catch (e) { return ""; }
}

function fmtDate(ms) {
  try {
    const d = new Date(ms);
    const p = (x) => String(x).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  } catch (e) { return ""; }
}

function reasonLabel(why) {
  const w = String(why || "");
  if (w.startsWith("follow-block-not-current")) return "非当前会话的自动请求";
  if (w === "follow-auto-current") return "当前会话自动加载";
  if (w === "strict-block-auto") return "严格模式拦截自动请求";
  if (w === "thumb-auto-allowed") return "缩略图自动加载";
  if (w === "thumb-block-original") return "缩略图模式拦下自动原图";
  if (w === "follow_thumb-current-thumb") return "当前会话缩略图自动加载";
  if (w === "follow_thumb-block-original") return "当前会话自动原图被拦";
  if (w === "manual") return "手动点开放行";
  if (w === "off") return "关闭模式放行";
  if (w.startsWith("not-group")) return "非群聊放行";
  if (w.startsWith("unknown-trigger")) return "其他触发放行";
  return w || "未知原因";
}

function dlLabel(n) {
  const v = Number(n);
  if (v === 1) return "原图";
  if (v === 2) return "缩略图";
  return "类型 " + n;
}

function kindLabel(k) {
  if (k === "pic") return "图片";
  if (k === "emoji") return "表情";
  return "其他";
}

function peerLabel(rec) {
  if (!rec || !rec.peer) return "";
  if (rec.chatType === 2) return "群 " + rec.peer;
  if (rec.chatType === 1) return "私聊";
  return "会话 " + rec.peer;
}

export function onSettingWindowCreated(view) {
  const api = window.qqLazyMedia;

  const style = document.createElement("style");
  style.textContent = CSS;
  view.appendChild(style);

  const root = el("div", "qlm-root");

  const head = el("div", "qlm-head");
  const logo = el("div", "qlm-logo");
  logo.innerHTML = LOGO_SVG;
  const headText = el("div", "");
  headText.appendChild(el("div", "qlm-title", "QQ Lazy Media"));
  headText.appendChild(el("div", "qlm-subtitle", "QQ 图片按需加载 · v" + VERSION));
  const badge = el("div", "qlm-badge", "读取中…");
  badge.id = "qlm-mode-badge";
  head.appendChild(logo);
  head.appendChild(headText);
  head.appendChild(badge);
  root.appendChild(head);

  if (!api || typeof api.getState !== "function") {
    const warn = el("div", "qlm-warn",
      "设置接口没有就绪：preload 桥接（window.qqLazyMedia）未注入。请确认插件文件完整并重启 QQ；主进程的按需加载功能不受影响，仍可通过 config.json 切换模式。");
    root.appendChild(warn);
    view.appendChild(root);
    return;
  }

  // ---- 加载模式
  const cardMode = el("div", "qlm-card");
  const headMode = el("div", "qlm-card-head");
  headMode.appendChild(el("div", "qlm-card-title", "加载模式"));
  headMode.appendChild(el("div", "qlm-card-hint", "点选后立刻生效，不用重启 QQ"));
  cardMode.appendChild(headMode);
  const modeWrap = el("div", "qlm-modes");
  modeWrap.setAttribute("role", "radiogroup");
  modeWrap.setAttribute("aria-label", "加载模式");
  for (const m of MODES) {
    const label = el("label", "qlm-mode");
    label.setAttribute("data-mode", m.id);
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "qlm-mode";
    input.value = m.id;
    label.appendChild(input);
    const top = el("div", "qlm-mode-top");
    top.appendChild(el("span", "qlm-mode-name", m.name));
    if (m.tag) top.appendChild(el("span", "qlm-tag", m.tag));
    label.appendChild(top);
    label.appendChild(el("div", "qlm-mode-desc", m.desc));
    label.appendChild(el("span", "qlm-radio"));
    modeWrap.appendChild(label);
  }
  cardMode.appendChild(modeWrap);
  root.appendChild(cardMode);

  // ---- 日志与数据
  const cardLog = el("div", "qlm-card");
  const rowLog = el("div", "qlm-row");
  const rowLogMain = el("div", "qlm-row-main");
  rowLogMain.appendChild(el("div", "qlm-row-title", "写入日志"));
  rowLogMain.appendChild(el("div", "qlm-row-desc", "把每条图片下载请求的放行/拦截原因记到本地日志，超过 2 MB 自动轮转"));
  rowLog.appendChild(rowLogMain);
  const switchLabel = el("label", "qlm-switch");
  const logInput = document.createElement("input");
  logInput.type = "checkbox";
  logInput.id = "qlm-log";
  const slider = el("span", "qlm-slider");
  switchLabel.appendChild(logInput);
  switchLabel.appendChild(slider);
  rowLog.appendChild(switchLabel);
  cardLog.appendChild(rowLog);

  const rowData = el("div", "qlm-row");
  const rowDataMain = el("div", "qlm-row-main");
  rowDataMain.appendChild(el("div", "qlm-row-title", "数据与日志位置"));
  const logPathEl = el("div", "qlm-row-desc mono", "…");
  logPathEl.id = "qlm-logpath";
  rowDataMain.appendChild(logPathEl);
  rowData.appendChild(rowDataMain);
  const openBtn = el("button", "qlm-btn", "打开数据目录");
  openBtn.type = "button";
  rowData.appendChild(openBtn);
  cardLog.appendChild(rowData);
  root.appendChild(cardLog);

  // ---- 历史累计（v1.2.0：跨重启保留）
  const cardHist = el("div", "qlm-card qlm-hist-card");
  const headHist = el("div", "qlm-card-head");
  headHist.appendChild(el("div", "qlm-card-title", "历史累计"));
  const histSince = el("div", "qlm-card-hint", "跨重启保留");
  histSince.id = "qlm-hist-since";
  headHist.appendChild(histSince);
  cardHist.appendChild(headHist);

  const histWrap = el("div", "qlm-stats");
  function statBox(parent, cls, id, label) {
    const box = el("div", "qlm-stat " + cls);
    const num = el("div", "qlm-stat-num", "0");
    num.id = id;
    box.appendChild(num);
    box.appendChild(el("div", "qlm-stat-label", label));
    parent.appendChild(box);
  }
  statBox(histWrap, "red", "qlm-hist-blocked", "累计拦下请求");
  statBox(histWrap, "green", "qlm-hist-allowed", "累计放行请求");
  statBox(histWrap, "blue", "qlm-hist-manual", "累计手动点开");
  cardHist.appendChild(histWrap);
  const histDetail = el("div", "qlm-hist-detail", "还没有历史记录");
  histDetail.id = "qlm-hist-detail";
  cardHist.appendChild(histDetail);
  root.appendChild(cardHist);

  // ---- 运行状态
  const cardStatus = el("div", "qlm-card");
  const headStatus = el("div", "qlm-card-head");
  headStatus.appendChild(el("div", "qlm-card-title", "运行状态"));
  const sinceHint = el("div", "qlm-card-hint", "本次 QQ 启动以来");
  sinceHint.id = "qlm-since";
  headStatus.appendChild(sinceHint);
  cardStatus.appendChild(headStatus);

  const statsWrap = el("div", "qlm-stats");
  statBox(statsWrap, "green", "qlm-allowed", "已放行请求");
  statBox(statsWrap, "red", "qlm-blocked", "已拦截请求");
  statBox(statsWrap, "blue", "qlm-manual", "其中手动点开");
  cardStatus.appendChild(statsWrap);

  const activeBox = el("div", "qlm-active");
  const dot = el("span", "qlm-dot idle");
  dot.id = "qlm-dot";
  const activeStrong = el("strong", "", "未进入会话");
  activeStrong.id = "qlm-active-text";
  const activeMuted = el("span", "qlm-muted", "");
  activeMuted.id = "qlm-active-time";
  activeBox.appendChild(dot);
  activeBox.appendChild(activeStrong);
  activeBox.appendChild(activeMuted);
  cardStatus.appendChild(activeBox);

  const lastEl = el("div", "qlm-last", "本次启动还没有处理过图片下载请求");
  lastEl.id = "qlm-last";
  cardStatus.appendChild(lastEl);
  root.appendChild(cardStatus);

  // ---- 说明
  const cardNotes = el("div", "qlm-card qlm-notes");
  cardNotes.appendChild(el("div", "qlm-card-title", "规则说明"));
  const ul = document.createElement("ul");
  const notes = [
    ["手动点开大图永远放行", "（triggerType=0），私聊也不受影响。"],
    ["自动请求靠 triggerType=1 识别", "：缩略图是 downloadType=2，原图是 1。"],
    ["「当前群」由切群的 enterOrExitAio / changeRecentContacPeerUid 实时识别", "，刚切走群的残留请求会被拦下。"],
    ["部分小图或表情会由 QQ 存进 Ori 目录", "，判定以日志里的 dlType 为准，不是漏拦。"],
  ];
  for (const [b, rest] of notes) {
    const li = document.createElement("li");
    const strong = document.createElement("b");
    strong.textContent = b;
    li.appendChild(strong);
    li.appendChild(document.createTextNode(rest));
    ul.appendChild(li);
  }
  cardNotes.appendChild(ul);
  root.appendChild(cardNotes);

  const foot = el("div", "qlm-foot");
  const footVer = el("span", "", "qq_lazy_media v" + VERSION);
  footVer.id = "qlm-foot-ver";
  const footData = el("span", "", "数据目录：-");
  footData.id = "qlm-foot-data";
  foot.appendChild(footVer);
  foot.appendChild(footData);
  root.appendChild(foot);

  view.appendChild(root);

  const toast = el("div", "qlm-toast");
  view.appendChild(toast);
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = String(msg);
    toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.classList.remove("show"); toastTimer = null; }, 2200);
  }

  const modeEls = {};
  root.querySelectorAll(".qlm-mode").forEach((node) => {
    modeEls[node.getAttribute("data-mode")] = node;
  });
  const $ = (id) => root.querySelector("#" + id);

  let state = null;
  let busy = false;

  function renderActive(s) {
    let list = [];
    if (Array.isArray(s.active) && s.active.length) list = s.active.slice();
    else if (s.lastActive && s.lastActive.peer) list = [s.lastActive];
    const seen = {};
    const recs = [];
    for (const r of list) {
      const key = String(r.peer) + "|" + String(r.chatType);
      if (!seen[key]) { seen[key] = true; recs.push(r); }
    }
    const dotEl = $("qlm-dot");
    const textEl = $("qlm-active-text");
    const timeEl = $("qlm-active-time");
    if (!recs.length) {
      dotEl.classList.add("idle");
      textEl.textContent = "未进入会话";
      timeEl.textContent = "";
      return;
    }
    dotEl.classList.remove("idle");
    textEl.textContent = recs.map(peerLabel).join("、");
    let latest = 0;
    for (const r of recs) if (Number(r.at) > latest) latest = Number(r.at);
    timeEl.textContent = latest ? "更新于 " + fmtClock(latest) : "";
  }

  function renderLast(last) {
    lastEl.textContent = "";
    if (!last) {
      lastEl.textContent = "本次启动还没有处理过图片下载请求";
      return;
    }
    lastEl.appendChild(document.createTextNode("[" + fmtClock(last.at) + "] "));
    lastEl.appendChild(el("span", last.allow ? "ok" : "no", last.allow ? "已放行" : "已拦截"));
    let txt = " · " + reasonLabel(last.why) + " · " + dlLabel(last.downloadType) + " · " + kindLabel(last.kind);
    if (last.chatType === 2) txt += " · 群 " + last.peer;
    else if (last.chatType === 1) txt += " · 私聊";
    else if (last.peer) txt += " · 会话 " + last.peer;
    if (last.base) txt += " · " + last.base;
    lastEl.appendChild(document.createTextNode(txt));
  }

  function apply(s) {
    if (!s || typeof s !== "object") return;
    state = s;

    for (const id of Object.keys(modeEls)) {
      const on = id === s.mode;
      const node = modeEls[id];
      node.classList.toggle("selected", on);
      const input = node.querySelector("input");
      if (input && input.checked !== on) input.checked = on;
    }
    badge.textContent = MODE_LABEL[s.mode] || s.mode || "未知";
    logPathEl.textContent = s.logFile || "-";
    if (logInput.checked !== !!s.log) logInput.checked = !!s.log;

    const st = s.stats || {};
    $("qlm-allowed").textContent = fmtNum(st.allowed);
    $("qlm-blocked").textContent = fmtNum(st.blocked);
    $("qlm-manual").textContent = fmtNum(st.manual);
    if (st.since) sinceHint.textContent = "本次 QQ 启动以来 · 自 " + fmtClock(st.since);

    const hi = s.history || {};
    $("qlm-hist-blocked").textContent = fmtNum(hi.blocked);
    $("qlm-hist-allowed").textContent = fmtNum(hi.allowed);
    $("qlm-hist-manual").textContent = fmtNum(hi.manual);
    if (hi.since) {
      histSince.textContent = "跨重启保留 · 自 " + fmtDate(hi.since) + " 起";
      const dl = hi.blockedDl || {};
      const kd = hi.blockedKind || {};
      let detail = "拦下的自动请求里：原图 " + fmtNum(dl["1"]) + " · 缩略图 " + fmtNum(dl["2"]);
      if (Number(dl.other) > 0) detail += " · 其他 " + fmtNum(dl.other);
      detail += " ｜ 图片 " + fmtNum(kd.pic) + " · 表情 " + fmtNum(kd.emoji);
      if (Number(kd.other) > 0) detail += " · 其他 " + fmtNum(kd.other);
      histDetail.textContent = detail;
    } else {
      histSince.textContent = "跨重启保留 · 还没有记录";
      histDetail.textContent = "开始处理图片下载请求后，这里会累计记下每一笔功劳";
    }
    renderActive(s);
    renderLast(st.last);
    footVer.textContent = "qq_lazy_media v" + (s.version || VERSION);
    footData.textContent = "数据目录：" + (s.dataDir || "-");
  }

  async function refresh(showError) {
    if (busy) return;
    try {
      const s = await api.getState();
      apply(s);
    } catch (e) {
      if (showError) showToast("读取状态失败：" + ((e && e.message) || e));
    }
  }

  // ---- mode click
  for (const id of Object.keys(modeEls)) {
    const input = modeEls[id].querySelector("input");
    input.addEventListener("change", async () => {
      if (!input.checked || busy || !state || state.mode === id) return;
      busy = true;
      try {
        const next = await api.setMode(id);
        if (next && next.error) showToast("保存失败：" + next.error);
        else showToast("已切换到「" + (MODE_LABEL[id] || id) + "」，立刻生效");
        if (next) apply(next);
      } catch (e) {
        showToast("保存失败：" + ((e && e.message) || e));
        refresh(false);
      } finally {
        busy = false;
      }
    });
  }

  // ---- log switch
  logInput.addEventListener("change", async () => {
    if (busy) {
      // Another save is in flight; restore the checkbox to the last known state.
      if (state) logInput.checked = !!state.log;
      return;
    }
    const want = logInput.checked;
    busy = true;
    try {
      const next = await api.setLog(want);
      if (next && next.error) showToast("保存失败：" + next.error);
      else showToast(want ? "日志已开启" : "日志已关闭");
      if (next) apply(next);
    } catch (e) {
      showToast("保存失败：" + ((e && e.message) || e));
      refresh(false);
    } finally {
      busy = false;
    }
  });

  // ---- open data dir
  openBtn.addEventListener("click", () => {
    try {
      if (state && state.dataDir && window.LiteLoader && LiteLoader.api && LiteLoader.api.openPath) {
        LiteLoader.api.openPath(state.dataDir);
      } else {
        showToast("数据目录：" + ((state && state.dataDir) || "-"));
      }
    } catch (e) {
      showToast("打开目录失败：" + ((e && e.message) || e));
    }
  });

  refresh(true);
  const timer = setInterval(() => {
    if (!document.body.contains(view)) { clearInterval(timer); return; }
    refresh(false);
  }, 1500);
}
