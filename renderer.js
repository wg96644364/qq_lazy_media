// qq_lazy_media renderer v1.4.2
// In-QQ settings view for LiteLoaderQQNT: exported onSettingWindowCreated(view).
// Talks to the main process only through window.qqLazyMedia (see preload.js).

const VERSION = "1.4.2";
const HOMEPAGE_URL = "https://github.com/wg96644364/qq_lazy_media";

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
.qlm-btn.danger { border-color: rgba(226,80,74,.7); color: #e2504a; background: rgba(226,80,74,.08); }
.qlm-btn[disabled] { opacity: .5; cursor: default; }
.qlm-btn-row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.qlm-input, .qlm-select { border: 1px solid var(--qlm-border); background: transparent; color: var(--qlm-text); border-radius: 8px; padding: 6px 10px; font-size: 13px; font-family: inherit; }
.qlm-select { cursor: pointer; }
.qlm-select:disabled, .qlm-input:disabled { opacity: .5; cursor: default; }
.qlm-explain { font-size: 12.5px; color: var(--qlm-sub); line-height: 1.65; margin: 0 0 10px; }
.qlm-group-list { margin: 0; }
.qlm-group-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; flex-wrap: wrap; }
.qlm-group-row + .qlm-group-row { border-top: 1px solid var(--qlm-border); }
.qlm-group-peer { flex: 1; min-width: 150px; font-size: 13px; font-weight: 600; font-family: Consolas, "Cascadia Code", monospace; word-break: break-all; }
.qlm-group-meta { font-weight: 400; color: var(--qlm-sub); font-family: inherit; font-size: 11.5px; margin-left: 6px; }
.qlm-group-empty { font-size: 12.5px; color: var(--qlm-sub); padding: 2px 0 8px; }
.qlm-group-add { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 10px; padding-top: 12px; border-top: 1px solid var(--qlm-border); }
.qlm-group-add .qlm-input { flex: 1; min-width: 180px; }
.qlm-diag-row { display: flex; align-items: flex-start; gap: 10px; }
.qlm-diag-row .qlm-last { flex: 1; min-width: 0; }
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
.qlm-version-link { color: inherit; text-decoration: none; cursor: pointer; border-bottom: 1px dashed transparent; transition: color .15s ease, border-color .15s ease; }
.qlm-version-link:hover { color: var(--qlm-accent); border-bottom-color: var(--qlm-accent); }
.qlm-version-link:focus-visible { outline: 2px solid var(--qlm-accent); outline-offset: 2px; border-radius: 4px; }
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
  if (w.startsWith("follow_thumb-unknown-downloadType")) return "未识别的下载类型，已放行并留痕";
  if (w.startsWith("thumb-unknown-downloadType")) return "未识别的下载类型，已放行并留痕";
  if (w.startsWith("group-thumb-unknown-downloadType")) return "分群规则：未识别的下载类型，已放行并留痕";
  if (w.startsWith("unknown-chatType")) return "未识别的会话类型，已放行并留痕";
  if (w.startsWith("unknown-trigger")) return "未识别的触发类型，已放行并留痕";
  if (w === "group-off") return "分群规则：此群放行全部";
  if (w === "group-strict-block-auto") return "分群规则：此群严格拦截自动请求";
  if (w === "group-thumb-auto-allowed") return "分群规则：此群缩略图自动加载";
  if (w === "group-thumb-block-original") return "分群规则：此群自动原图被拦";
  if (w.startsWith("exempt-emoji")) return "表情类型已放行";
  if (w.startsWith("exempt-gif")) return "GIF 类型已放行";
  if (w.startsWith("follow-block-not-current")) return "非当前会话的自动请求";
  if (w === "follow-auto-current") return "当前会话自动加载";
  if (w === "strict-block-auto") return "严格模式拦截自动请求";
  if (w === "thumb-auto-allowed") return "缩略图自动加载";
  if (w === "thumb-block-original") return "缩略图模式拦下自动原图";
  if (w === "follow_thumb-current-thumb") return "当前会话缩略图自动加载";
  if (w === "follow_thumb-block-original") return "当前会话自动原图被拦";
  if (w === "viewer-open") return "查看器点开，按手动放行";
  if (w === "viewer-open-followup") return "查看器同一次点开的后续请求（不重复计数）";
  if (w === "manual") return "手动点开放行";
  if (w === "off") return "关闭模式放行";
  if (w.startsWith("not-group")) return "非群聊放行";
  return w || "未知原因";
}

function dlLabel(v) {
  if (v === 1) return "原图";
  if (v === 2) return "缩略图";
  if (v === null || v === undefined) return "下载类型未识别";
  return "类型 " + v;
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

  // ---- 分群覆盖规则（v1.4.0）
  const cardGroups = el("div", "qlm-card");
  const headGroups = el("div", "qlm-card-head");
  headGroups.appendChild(el("div", "qlm-card-title", "分群覆盖规则"));
  headGroups.appendChild(el("div", "qlm-card-hint", "指定群不再跟随全局模式"));
  cardGroups.appendChild(headGroups);
  cardGroups.appendChild(el("div", "qlm-explain", "给个别群设例外：放行全部、仅缩略图或严格拦截。分群规则优先于全局模式（全局「关闭 / 观察」仍是全部放行）；私聊、手动点开与未知字段不受影响。"));
  const groupsList = el("div", "qlm-group-list");
  groupsList.id = "qlm-groups-list";
  cardGroups.appendChild(groupsList);
  const groupAdd = el("div", "qlm-group-add");
  const groupPeerInput = document.createElement("input");
  groupPeerInput.type = "text";
  groupPeerInput.className = "qlm-input";
  groupPeerInput.id = "qlm-group-peer-input";
  groupPeerInput.placeholder = "输入群号 / 会话 ID";
  groupPeerInput.setAttribute("aria-label", "群号或会话 ID");
  const groupAddSelect = document.createElement("select");
  groupAddSelect.className = "qlm-select";
  groupAddSelect.id = "qlm-group-add-mode";
  for (const [val, label] of [["thumb", "仅缩略图"], ["strict", "严格拦截"], ["off", "放行全部"]]) {
    const o = document.createElement("option");
    o.value = val;
    o.textContent = label;
    groupAddSelect.appendChild(o);
  }
  groupAddSelect.value = "thumb";
  const groupAddBtn = el("button", "qlm-btn", "添加规则");
  groupAddBtn.type = "button";
  groupAddBtn.id = "qlm-group-add-btn";
  groupAdd.appendChild(groupPeerInput);
  groupAdd.appendChild(groupAddSelect);
  groupAdd.appendChild(groupAddBtn);
  cardGroups.appendChild(groupAdd);
  root.appendChild(cardGroups);

  // ---- 类型放行（v1.4.0）
  const cardType = el("div", "qlm-card");
  const headType = el("div", "qlm-card-head");
  headType.appendChild(el("div", "qlm-card-title", "类型放行"));
  headType.appendChild(el("div", "qlm-card-hint", "不按大小 · 只按可靠类型"));
  cardType.appendChild(headType);
  cardType.appendChild(el("div", "qlm-explain", "自动下载请求里没有文件大小，无法在下载前按 KB 判断。这里只按可靠的文件类型豁免：勾选后，该类的自动缩略图和原图都不受全局模式拦截（私聊、手动点开照常放行；分群规则内的群仍按分群规则）。"));
  function exemptRow(id, title, desc) {
    const row = el("div", "qlm-row");
    const main = el("div", "qlm-row-main");
    main.appendChild(el("div", "qlm-row-title", title));
    main.appendChild(el("div", "qlm-row-desc", desc));
    row.appendChild(main);
    const label = el("label", "qlm-switch");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    label.appendChild(input);
    label.appendChild(el("span", "qlm-slider"));
    row.appendChild(label);
    return { row, input };
  }
  const emojiExempt = exemptRow("qlm-exempt-emoji", "表情（含原图）", "QQ 存进 Emoji 目录的表情：自动缩略图与原图都放行");
  const gifExempt = exemptRow("qlm-exempt-gif", "GIF 动图（含原图）", "路径以 .gif 结尾的动图：自动缩略图与原图都放行");
  cardType.appendChild(emojiExempt.row);
  cardType.appendChild(gifExempt.row);
  root.appendChild(cardType);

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

  const rowClean = el("div", "qlm-row");
  const rowCleanMain = el("div", "qlm-row-main");
  rowCleanMain.appendChild(el("div", "qlm-row-title", "清理本地数据"));
  rowCleanMain.appendChild(el("div", "qlm-row-desc", "清空日志只删日志文件；清零历史累计只重置计数，两者互不影响。都需要连点两次确认。"));
  rowClean.appendChild(rowCleanMain);
  const cleanBtns = el("div", "qlm-btn-row");
  const clearLogsBtn = el("button", "qlm-btn", "清空日志");
  clearLogsBtn.type = "button";
  clearLogsBtn.id = "qlm-clear-logs";
  const resetHistoryBtn = el("button", "qlm-btn", "清零历史累计");
  resetHistoryBtn.type = "button";
  resetHistoryBtn.id = "qlm-reset-history";
  cleanBtns.appendChild(clearLogsBtn);
  cleanBtns.appendChild(resetHistoryBtn);
  rowClean.appendChild(cleanBtns);
  cardLog.appendChild(rowClean);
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
  const diagRow = el("div", "qlm-diag-row");
  const diagEl = el("div", "qlm-last", "兼容诊断：尚未检查");
  diagEl.id = "qlm-diag";
  const copyDiagBtn = el("button", "qlm-btn", "复制脱敏诊断");
  copyDiagBtn.type = "button";
  copyDiagBtn.id = "qlm-copy-diag";
  diagRow.appendChild(diagEl);
  diagRow.appendChild(copyDiagBtn);
  cardStatus.appendChild(diagRow);
  root.appendChild(cardStatus);

  // ---- 说明
  const cardNotes = el("div", "qlm-card qlm-notes");
  cardNotes.appendChild(el("div", "qlm-card-title", "规则说明"));
  const ul = document.createElement("ul");
  const notes = [
    ["手动点开大图永远放行", "（triggerType=0），私聊也不受影响。"],
    ["自动请求靠 triggerType=1 识别", "：缩略图是 downloadType=2，原图是 1。"],
    ["双击缩略图打开查看器时", "插件会把紧随其后的第一条原图请求认作手动查看并直接放行，不用等第二次请求。"],
    ["分群覆盖规则优先于全局模式", "：给某个群设了放行全部 / 仅缩略图 / 严格拦截后，该群的自动请求只按分群规则判断；全局「关闭 / 观察」仍是全部放行。"],
    ["类型放行无法按文件大小判断", "：自动请求不带文件大小，只按 Emoji 目录与 .gif 扩展名做可靠豁免；分群规则优先于类型放行。"],
    ["未知字段或枚举默认放行并计入兼容诊断", "，不按 QQ 版本号硬编码，也不乱拦新请求。"],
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
  const footVer = el("a", "qlm-version-link", "qq_lazy_media v" + VERSION + " ↗");
  footVer.id = "qlm-foot-ver";
  footVer.href = HOMEPAGE_URL;
  footVer.target = "_blank";
  footVer.rel = "noopener noreferrer";
  footVer.title = "打开项目主页：" + HOMEPAGE_URL;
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
  let groupsBusy = false;
  let groupsSig = "";

  const DIAG_LABELS = [
    ["unknownTrigger", "触发类型未知"],
    ["unknownChatType", "会话类型未知"],
    ["unknownDownloadType", "下载类型未知"],
    ["aioUnknownOption", "切群选项未知"],
    ["aioMalformed", "切群事件缺字段"],
    ["recentMalformed", "最近会话缺字段"],
    ["viewerMalformed", "查看器信息缺失"],
    ["noGetReq", "下载请求缺参数"],
    ["handleErrors", "处理异常"],
  ];

  function diagParts(obj) {
    const d = obj || {};
    const parts = [];
    for (const [key, label] of DIAG_LABELS) {
      const v = Number(d[key]) || 0;
      if (v > 0) parts.push(label + " " + fmtNum(v));
    }
    return parts;
  }

  function renderDiag(diag, lifetime) {
    const cur = diagParts(diag);
    const life = lifetime && typeof lifetime === "object" ? lifetime : null;
    const cum = life ? diagParts(life.counts) : [];
    let text = "兼容诊断：本次" + (cur.length
      ? "遇到未知或异常 " + cur.join(" · ")
      : "未遇到未知字段或处理异常");
    if (life && cum.length) {
      text += " ｜ 累计 " + cum.join(" · ");
      const since = Number(life.since) || 0;
      if (since) text += "（自 " + fmtDate(since) + " 起）";
    }
    diagEl.textContent = text;
  }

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

  const GROUP_MODE_LABELS = { off: "放行全部", thumb: "仅缩略图", strict: "严格拦截" };

  function renderGroups(s) {
    const overrides = (s.groupOverrides && typeof s.groupOverrides === "object") ? s.groupOverrides : {};
    const recent = Array.isArray(s.recentGroups) ? s.recentGroups : [];
    const recentByPeer = {};
    for (const r of recent) {
      if (r && r.peer) recentByPeer[String(r.peer)] = r;
    }
    const peers = [];
    for (const p of Object.keys(overrides)) peers.push(p);
    for (const p of Object.keys(recentByPeer)) if (!peers.includes(p)) peers.push(p);
    const sig = JSON.stringify({ overrides, peers });
    if (sig === groupsSig) return;
    groupsSig = sig;
    groupsList.textContent = "";

    // Existing rules first (sorted by peer), then recently seen groups by activity.
    peers.sort((a, b) => {
      const ao = Object.prototype.hasOwnProperty.call(overrides, a);
      const bo = Object.prototype.hasOwnProperty.call(overrides, b);
      if (ao !== bo) return ao ? -1 : 1;
      if (ao && bo) return a.localeCompare(b);
      return (recentByPeer[b].at || 0) - (recentByPeer[a].at || 0);
    });
    if (!peers.length) {
      groupsList.appendChild(el("div", "qlm-group-empty", "还没有可设置的群：在 QQ 里收发几条群消息，或在上方手动输入群号添加。"));
      return;
    }
    for (const peer of peers) {
      const rr = recentByPeer[peer];
      const row = el("div", "qlm-group-row");
      const info = el("div", "qlm-group-peer", "群 " + peer);
      if (rr) {
        info.appendChild(el("span", "qlm-group-meta", "本次启动见过 " + fmtNum(rr.count) + " 次" + (rr.at ? " · " + fmtClock(rr.at) : "")));
      } else {
        info.appendChild(el("span", "qlm-group-meta", "已保存的规则"));
      }
      row.appendChild(info);
      const sel = document.createElement("select");
      sel.className = "qlm-select";
      sel.setAttribute("aria-label", "群 " + peer + " 的覆盖规则");
      for (const [val, label] of [["", "跟随全局"], ["off", "放行全部"], ["thumb", "仅缩略图"], ["strict", "严格拦截"]]) {
        const o = document.createElement("option");
        o.value = val;
        o.textContent = label;
        sel.appendChild(o);
      }
      sel.value = overrides[peer] || "";
      sel.addEventListener("change", async () => {
        const prev = (state && state.groupOverrides && state.groupOverrides[peer]) || "";
        if (groupsBusy) { sel.value = prev; return; }
        if (typeof api.setGroupOverride !== "function") {
          showToast("插件刚更新，重启 QQ 后再试");
          sel.value = prev;
          return;
        }
        groupsBusy = true;
        try {
          const next = await api.setGroupOverride(peer, sel.value);
          if (next && next.error) {
            showToast("分群规则保存失败：" + next.error);
            sel.value = prev;
          } else {
            showToast(sel.value
              ? "群 " + peer + " 已设为「" + (GROUP_MODE_LABELS[sel.value] || sel.value) + "」"
              : "群 " + peer + " 已恢复跟随全局");
          }
          if (next) apply(next);
        } catch (e) {
          showToast("分群规则保存失败：" + ((e && e.message) || e));
          sel.value = prev;
          refresh(false);
        } finally {
          groupsBusy = false;
        }
      });
      row.appendChild(sel);
      groupsList.appendChild(row);
    }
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
    renderDiag(st.diag, s.diagLifetime);
    const te = s.typeExempt || {};
    if (emojiExempt.input.checked !== !!te.emoji) emojiExempt.input.checked = !!te.emoji;
    if (gifExempt.input.checked !== !!te.gif) gifExempt.input.checked = !!te.gif;
    renderGroups(s);
    footVer.textContent = "qq_lazy_media v" + (s.version || VERSION) + " ↗";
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

  // ---- v1.4.0: type exemptions
  function bindExempt(input, key, label) {
    input.addEventListener("change", async () => {
      const prev = !!(state && state.typeExempt && state.typeExempt[key]);
      if (groupsBusy) { input.checked = prev; return; }
      if (typeof api.setTypeExempt !== "function") {
        showToast("插件刚更新，重启 QQ 后再试");
        input.checked = prev;
        return;
      }
      const want = input.checked;
      groupsBusy = true;
      try {
        const next = await api.setTypeExempt(key, want);
        if (next && next.error) {
          showToast("类型放行保存失败：" + next.error);
          input.checked = prev;
        } else {
          showToast(want ? (label + " 已自动放行（含原图）") : (label + " 已恢复按全局模式拦截"));
        }
        if (next) apply(next);
      } catch (e) {
        showToast("类型放行保存失败：" + ((e && e.message) || e));
        input.checked = prev;
        refresh(false);
      } finally {
        groupsBusy = false;
      }
    });
  }
  bindExempt(emojiExempt.input, "emoji", "表情");
  bindExempt(gifExempt.input, "gif", "GIF 动图");

  // ---- v1.4.0: add a group override manually
  groupAddBtn.addEventListener("click", async () => {
    if (groupsBusy) return;
    const peer = groupPeerInput.value.trim();
    if (!peer) {
      showToast("先填群号或会话 ID");
      try { groupPeerInput.focus(); } catch (e) {}
      return;
    }
    if (typeof api.setGroupOverride !== "function") {
      showToast("插件刚更新，重启 QQ 后再试");
      return;
    }
    const mode = groupAddSelect.value;
    groupsBusy = true;
    groupAddBtn.disabled = true;
    try {
      const next = await api.setGroupOverride(peer, mode);
      if (next && next.error) {
        showToast("添加失败：" + next.error);
      } else {
        showToast("已为群 " + peer + " 设置「" + (GROUP_MODE_LABELS[mode] || mode) + "」");
        groupPeerInput.value = "";
      }
      if (next) apply(next);
    } catch (e) {
      showToast("添加失败：" + ((e && e.message) || e));
      refresh(false);
    } finally {
      groupsBusy = false;
      groupAddBtn.disabled = false;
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

  // ---- v1.4.1: footer version label opens the project homepage in the default browser
  footVer.addEventListener("click", (e) => {
    try { e.preventDefault(); } catch (_) {}
    if (api && typeof api.openHomepage === "function") {
      Promise.resolve(api.openHomepage()).then((res) => {
        if (res && res.ok === false) showToast("打开项目主页失败：" + (res.error || "未知错误"));
      }).catch((err) => {
        showToast("打开项目主页失败：" + ((err && err.message) || err));
      });
    } else {
      try { window.open(HOMEPAGE_URL, "_blank", "noopener,noreferrer"); }
      catch (err) { showToast("打开项目主页失败：" + ((err && err.message) || err)); }
    }
  });

  // ---- v1.3.1: redacted diagnostics copy
  async function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  copyDiagBtn.addEventListener("click", async () => {
    if (typeof api.exportDiag !== "function") {
      showToast("插件刚更新，重启 QQ 后再试");
      return;
    }
    try {
      const res = await api.exportDiag();
      if (!res || !res.ok || !res.text) throw new Error((res && res.error) || "没有诊断内容");
      const ok = await copyText(res.text);
      showToast(ok ? "已复制脱敏诊断到剪贴板" : "复制失败，请再点一次试试");
    } catch (e) {
      showToast("导出诊断失败：" + ((e && e.message) || e));
    }
  });

  // ---- v1.3.1: two-step maintenance buttons (clear logs / reset history)
  let maintBusy = false;
  function bindDanger(btn, idleText, confirmText, run) {
    let timer = null;
    btn.addEventListener("click", async () => {
      if (maintBusy || btn.disabled) return;
      if (btn.getAttribute("data-armed") !== "1") {
        btn.setAttribute("data-armed", "1");
        btn.classList.add("danger");
        btn.textContent = confirmText;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          btn.removeAttribute("data-armed");
          btn.classList.remove("danger");
          btn.textContent = idleText;
          timer = null;
        }, 4000);
        return;
      }
      if (timer) { clearTimeout(timer); timer = null; }
      btn.removeAttribute("data-armed");
      btn.classList.remove("danger");
      btn.textContent = idleText;
      if (typeof run !== "function" || (run.check && !run.check())) {
        showToast("插件刚更新，重启 QQ 后再试");
        return;
      }
      maintBusy = true;
      clearLogsBtn.disabled = true;
      resetHistoryBtn.disabled = true;
      try {
        const next = await run.call();
        if (next && next.error) showToast("操作失败：" + next.error);
        else showToast(run.doneText || "已完成");
        if (next) apply(next);
      } catch (e) {
        showToast("操作失败：" + ((e && e.message) || e));
        refresh(false);
      } finally {
        maintBusy = false;
        clearLogsBtn.disabled = false;
        resetHistoryBtn.disabled = false;
      }
    });
  }
  function makeMaintenance(method, doneText) {
    const wrapped = () => api[method]();
    wrapped.doneText = doneText;
    wrapped.check = () => typeof api[method] === "function";
    return wrapped;
  }
  bindDanger(clearLogsBtn, "清空日志", "再点一次确认清空", makeMaintenance("clearLogs", "日志已清空"));
  bindDanger(resetHistoryBtn, "清零历史累计", "再点一次确认清零", makeMaintenance("resetHistory", "历史累计已清零"));

  refresh(true);
  const timer = setInterval(() => {
    if (!document.body.contains(view)) { clearInterval(timer); return; }
    refresh(false);
  }, 1500);
}
