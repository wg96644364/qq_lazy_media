# QQ Lazy Media

给 QQNT 用的图片按需加载插件，基于 LiteLoaderQQNT 的 manifest v4 插件接口。

它把「群聊里的图片一进来就全部下载」改成按需加载：聊天界面先显示缩略图，原图等点开再看；也可以只让当前打开的群加载。v1.4.0 起还能给个别群设覆盖规则，并让表情或 GIF 动图自动放行。插件带有 QQ 设置页界面，模式切换即时生效，并保留跨重启的历史累计。

> 非腾讯官方插件。QQNT 与 LiteLoaderQQNT 均为第三方软件，使用前请自行判断风险。

## 功能

- **五种模式**：仅当前群、仅缩略图、当前群 + 仅缩略图、严格拦截、关闭观察
- **设置界面**：QQ 设置 → LiteLoader 分组 → QQ Lazy Media
- **热切换**：改模式、开关日志都会立刻生效，无需重启 QQ
- **历史累计**：跨 QQ 重启记录累计拦下、累计放行、累计手动点开，以及按原图/缩略图、图片/表情的细分
- **查看器直接放行（v1.3.1）**：双击缩略图打开查看器时，紧随其后的第一条原图请求按手动查看直接放行，不再先记一次拦截、也不用等第二次请求
- **兼容诊断（v1.3.1）**：未知字段/异常在本次启动和跨重启累计两层留痕，设置页可一键复制脱敏诊断
- **本地数据管理（v1.3.1）**：设置页可一键清空日志、清零历史累计，均需连点两次确认
- **分群覆盖规则（v1.4.0）**：在全局模式之上，给个别群单独设「放行全部 / 仅缩略图 / 严格拦截」，优先于全局模式与类型放行
- **类型放行（v1.4.0）**：可勾选自动放行表情（Emoji 目录）和/或 GIF 动图（`.gif`）的自动缩略图与原图。自动请求里没有文件大小，所以不做按 KB 判断
- **项目主页链接（v1.4.1）**：页脚版本号 `qq_lazy_media v1.4.1 ↗` 可点击，用系统默认浏览器打开 [GitHub 项目主页](https://github.com/wg96644364/qq_lazy_media)
- **视频/文件放行（v1.4.2）**：视频、文件等非图片的原文件下载不再被图片拦截策略拦下，群里点击即可下载；视频缩略图仍按当前模式管理
- **纯本地**：不联网、不上传数据、没有遥测；只在本机读写配置、日志、历史计数与诊断计数

## 安装

### 通过 LiteLoader 设置页安装（推荐）

1. 先确认已经安装并成功加载 LiteLoaderQQNT
2. 打开 QQ → 设置 → LiteLoader 分组
3. 在插件安装入口选择本压缩包 `qq_lazy_media-v1.4.1.zip`
4. 按提示重启 QQ，设置页出现「QQ Lazy Media」即可

压缩包根目录就是 `manifest.json`，LiteLoader 会按清单里的 `slug` 解压到 `plugins\qq_lazy_media\`，不需要手动再解一层目录。

### 手动安装

1. 完全退出 QQ
2. 把压缩包解压到 LiteLoader 的插件目录，保证路径形如：

   ```text
   <plugins>/
   └─ qq_lazy_media/
      ├─ manifest.json
      ├─ main.js
      ├─ preload.js
      ├─ renderer.js
      ├─ README.md
      ├─ LICENSE
      └─ assets/
         └─ icon.svg
   ```

3. 重新启动 QQ

如果你设置了 `LITELOADERQQNT_PROFILE`，插件目录通常是 `%LITELOADERQQNT_PROFILE%\plugins`；没有设置时就在 LiteLoader 本体目录下的 `plugins`。

### 环境说明

开发和真实 QQ 验证环境：

| 项目 | 版本 |
|---|---|
| 系统 | Windows 11 x64 |
| QQNT | 9.9.36-53644 |
| LiteLoaderQQNT | [5.2.1](https://github.com/MrNya907/LiteLoaderQQNT/releases/tag/5.2.1)（[MrNya907 的社区维护 fork](https://github.com/MrNya907/LiteLoaderQQNT)） |

[LiteLoaderQQNT 原仓库](https://github.com/LiteLoaderQQNT/LiteLoaderQQNT)已归档，最后发布是 1.4.1；当前适配新版 QQNT 的 [5.2.1](https://github.com/MrNya907/LiteLoaderQQNT/releases/tag/5.2.1) 来自 [MrNya907 的社区维护 fork](https://github.com/MrNya907/LiteLoaderQQNT)。它的安装方式、文件校验处理与插件数据目录设置请以该 fork 的说明为准。本插件不包含 LiteLoaderQQNT 本体，也不代替它绕过 QQ 的文件校验。

插件只声明了 `win32`，因为目前只在 Windows 上实测过；Linux / macOS 未验证。

### QQNT 兼容性实测（v1.3.0 功能实测 + 2026-12-31 探针、v1.3.1 / v1.4.0 / v1.4.1 复核、v1.4.2 修复）

| QQNT | 实测结果 | 说明 |
|---|---|---|
| `9.9.36-53644` | 主力环境 | 开发与日常使用版本；v1.2.1 的设置页、历史累计与手动放行在主力机验证过，v1.3.0 在主力机试运行。v1.3.1 已于 2026-12-31 换装到主力机并加载（Electron 40.0.0 / Node 24.11.1，`mode=follow_thumb`，历史累计 247/152/15 保留）；新增交互在该机上的日常体验待实际使用观察 |
| `9.9.25-42941` | 核心拦截通过，查看器原图可用 | 沙盒真实登录：默认 `follow_thumb`、热切 `off` / `thumb` / `strict` 均按预期；历史累计与日志一致。新探针确认：`follow_thumb` 下双击真实照片缩略图、`thumb` 下双击 GIF 缩略图，QQ 都先发 `openMediaViewer`，再发一条 `triggerType=1` 原图请求，约 0.7–1 秒后发 `triggerType=0` 手动请求；插件放行后者后原图落盘、`manual` 递增。此前“旧版只打开本地小图、不发 `triggerType=0`”的结论是当时点到了别的入口，已被探针推翻 |
| `9.9.38-55173` | 核心拦截通过，手动原图可用 | 同一沙盒覆盖安装后保持登录；`follow_thumb`、热切 `off` / `thumb` / `strict` 均按预期，历史累计跨版本保留并与日志一致。清空沙盒 Pic/Emoji 缓存后：`follow_thumb` 下 pic 缩略图 `ALLOW`、自动原图 `BLOCK`；双击 GIF 缩略图发出 `triggerType=0` 手动原图请求并放行，`manual` 增至 3。此前“手动点开原图未单独取得样本”已由探针补齐 |

**旧版受限的只有一处**：`strict` 且没有缩略图占位页时，双击占位图 QQ 渲染层直接显示「加载失败」，不会发出任何下载请求；这不是插件漏放行，插件也不伪造请求。其它模式下双击缩略图打开查看器都能加载原图。

#### v1.3.1 沙箱复测（2026-12-31）

- **Windows 11 沙箱 + QQ 9.9.25-42941**（Electron 37.1.0 / Node 22.16.0）：启动日志 `qq_lazy_media v1.3.1 installed ... mode=follow_thumb`。进入群聊后自动缩略图 `ALLOW`、自动原图 `BLOCK`。双击一张真实照片缩略图（该原图在 `follow_thumb` 下本应被拦）：日志依次出现 `VIEWER open` → `VIEWER matched ... -> allow as manual view` → `DL ALLOW why=viewer-open kind=pic trigger=1 dlType=1`，随即弹出原图查看器窗口；没有第二条 `triggerType=0` 请求。累计从 21/14/0 变为 22/14/1（这次查看只让放行 +1、手动 +1，拦截保持 14），原图 `534d33304913bee496ea1496fd8ecd75.jpg` 写入 `Ori`（106,549 字节），`diag.json` 各类计数全为 0
- **同一沙箱覆盖安装 QQ 9.9.38-55173**（Electron 40.0.0 / Node 24.11.1）：v1.3.1 重新加载，历史累计原样保留（22/14/1）。进入群聊后自动缩略图 `ALLOW`、自动原图 `BLOCK`。双击一张此前自动原图被拦过的缩略图：日志 `VIEWER open` → `VIEWER matched` → `DL ALLOW why=viewer-open kind=emoji trigger=1 dlType=1`，查看器窗口打开；没有后续重复请求。累计从 23/18/1 变为 24/18/2（该次查看只加一次放行与一次手动，拦截数 18 不变），`diag.json` 全部为 0
- **未覆盖/仅离线**：设置页新增按钮、复制脱敏诊断、清空日志/清零历史累计的真实 UI 点击与剪贴板复制未在沙箱内操作（`preload`/`renderer` 通过语法检查，主进程接口、脱敏导出与持久化由 163 条离线用例覆盖）；主力机 9.9.36 已加载 v1.3.1（日志 `installed pid=33188 electron=40.0.0 node=24.11.1 ... mode=follow_thumb`），新增交互在该机上的实际体验待日常使用观察
- 复测证据存于 `D:\LiteloaderQQNT-sandbox\output\v131-old\`、`output\v131-latest\`；离线测试脚本为工作区 `工具小抄\脚本\调查\qq_lazy_media_test.js`

#### v1.4.0 沙箱验证（2026-12-31）

- **环境**：同一 Windows Sandbox 保持登录，QQ 9.9.25-42941（Electron 37.1.0 / Node 22.16.0）；插件日志 `qq_lazy_media v1.4.0 installed pid=5900 ... mode=follow_thumb`
- **兼容旧配置**：v1.4.0 直接读取 v1.3.1 留下的 `{"mode":"follow_thumb","log":true}`，行为保持不变；`config.json` 里没有新字段时 `groupOverrides` 默认为空、`typeExempt` 全部关闭
- **类型放行（真实请求）**：热改配置加入 `typeExempt: {"emoji":true,"gif":true}`，在 `follow_thumb` 下当前群（peer `763672897`）原先会被拦的表情自动原图，日志出现 `DL ALLOW mode=follow_thumb why=exempt-emoji kind=emoji trigger=1 dlType=1`（2 条）；普通图片原图仍按原策略拦截。真实 QQ 这轮只自然出现了表情豁免样本，GIF 豁免与两种类型同时命中的优先级由离线用例覆盖
- **分群覆盖规则（真实请求）**：对活跃群 peer `158495204` 依次热改覆盖规则并向上滚动加载历史消息（已清空沙盒 Pic/Emoji 缓存）：
  - `strict`（同时全局 `emoji`/`gif` 豁免仍开启）：15 条自动请求（表情原图 + 缩略图、图片缩略图）全部 `DL BLOCK ... why=group-strict-block-auto`，证明分群规则优先于全局模式与类型放行
  - `off`：继续滚动产生的 10 条自动请求全部 `DL ALLOW ... why=group-off`
  - `thumb`：继续滚动产生 3 条原图 `DL BLOCK ... why=group-thumb-block-original` 与 3 条缩略图 `DL ALLOW ... why=group-thumb-auto-allowed`，全部命中分群规则、未走全局豁免
- **结果核对**：`history.json` 跨重启保留并继续累计到 `allowed=61 / blocked=45 / manual=2`；测试结束后沙盒 `config.json` 已恢复为 `{"mode":"follow_thumb","log":true}`，群覆盖与类型放行清空。日志证据在沙盒映射目录 `profiles\old\data\qq_lazy_media\qq_lazy_media.log`（副本存 `output\old\v140-evidence\`）
- **未覆盖/仅离线**：设置页分群下拉、手动添加输入框、类型勾选的真实 UI 点击未在沙箱内操作（`preload`/`renderer` 语法检查通过，设置接口、规则决策、配置持久化与重启保留由离线用例覆盖）；`gif` 类型放行的真实 QQ 样本未捕获
- **主力机试用**：主力机 9.9.36-53644 已于 2026-12-31 `17:45:40` 加载 v1.4.0（`installed pid=29080 electron=40.0.0 node=24.11.1 mode=follow_thumb`），Master 已在主力机试用；实际体感以 Master 反馈为准

#### v1.4.1 验证（2026-12-31）

- 变更只在页脚：版本号从普通文本改为链接样式 `qq_lazy_media v1.4.1 ↗`，悬停变为主题蓝并出现下划线；点击时阻止默认跳转，通过 `preload.js` 的 `openHomepage()` → 主进程 `qq_lazy_media:open-homepage` → `shell.openExternal("https://github.com/wg96644364/qq_lazy_media")` 用系统默认浏览器打开项目主页；主进程只接受固定 URL，不接受渲染层传入任意地址；`api.openHomepage` 不可用时回退 `window.open`
- Node 离线测试：`passed=241 failed=0 total=241`（新增 2 条：IPC 注册、调用固定项目 URL 且记录 `shell.openExternal` 被调用；原有 239 条继续通过）
- `main.js` / `preload.js` / `renderer.js` 语法检查通过，`manifest.version=1.4.1`
- 未在真实 QQ 界面内实际点击页脚链接（无头环境无法验证系统默认浏览器被拉起）；若点击无反应，请确认 QQ 已完全退出后重启以加载 v1.4.1 的 main/preload/renderer 三个文件

#### v1.4.2 验证（2027-01-02）

- 修复：视频和文件的点击下载被图片策略拦掉。主力机日志里，非图片请求以 `kind=other trigger=1 downSrc=0 chatType=2 dlType=1 path=`（`filePath` 为空）出现，在 `follow_thumb` 下命中 `follow_thumb-block-original`；另存为能成，是因为它随后发 `triggerType=0` 的手动请求（日志有 `ALLOW ... why=manual ... .mp4`）
- 变更：`main.js` 的 `decide()` 在群聊自动分支里，对 `kind === "other"` 且不是缩略图的请求返回 `{ allow: true, why: "pass-non-picture" }`；图片来源（Pic / Emoji）的拦截、视频缩略图（`dlType=2`）策略、手动请求与私聊均不变。版本 1.4.2，配置、历史与诊断格式不变
- 离线验证：`node --check main.js`、`node --check preload.js` 通过；`manifest.json` 可解析；离线用例 `passed=255 failed=0 total=255`（新增 14 条，覆盖视频/文件原文件在 `follow_thumb` / `thumb` / `strict` 下放行、视频缩略图仍按当前群策略、图片原图仍被拦、手动原因不变）
- 真机验证：待完全退出并重启 QQ 加载 v1.4.2 后，点击群聊里的视频/文件，再核对日志出现 `DL ALLOW ... why=pass-non-picture kind=other trigger=1 ... dlType=1`

兼容性设计不按 QQ 版本号分支：请求按字段形状归一化，已知的 `triggerType=0/1`、`chatType=1/2`、`downloadType=1/2` 维持原有决策；缺失或未知的字段/枚举默认放行，并在设置页「兼容诊断」和日志 `DIAG ...` 行里留痕。v1.3.1 的查看器关联只认 `openMediaViewer` 选中项 `context` 里的 `peerUid` / `msgId` / `elementId`，与随后下载请求完全一致才会生效；字段对不上时记入 `viewerMalformed` 并退回原来的“自动请求拦截、`triggerType=0` 手动放行”路径，不会扩大放行范围。

详细测试记录另行保存在项目文档中，不随安装包分发。

## 使用

打开 QQ 设置里的「QQ Lazy Media」，选择加载模式：

| 模式 | 说明 | 适合 |
|---|---|---|
| 仅当前群 | 只放行当前打开的群，其他群拦截 | 实验；本版 QQ 常在打开群后才发请求，拦截收益有限 |
| 仅缩略图 | 所有群都只自动加载缩略图，原图等点开再下 | 想保留聊天小图又不想存原图 |
| 当前群 + 仅缩略图 | 只自动加载当前群的缩略图，当前群原图也拦 | **默认推荐**，日常占空间最少 |
| 严格拦截 | 群聊自动下载全部拦截，点哪张才下哪张 | 最省空间；聊天里可能只看到占位 |
| 关闭 / 观察 | 全部放行，只在日志里记录 | 排查问题或临时停用 |

所有模式共同遵守：

- **手动点开大图永远放行**
- **视频和文件不归图片策略管（v1.4.2）**：视频、文件等非图片（不在 `nt_data\Pic` 或 `nt_data\Emoji` 下）的原文件请求一律放行（`why=pass-non-picture`），群里点击下载不再被吞；视频缩略图仍按当前模式管理
- **双击缩略图打开查看器直接放行（v1.3.1）**：插件把紧随 `openMediaViewer` 的第一条原图请求认作本次手动查看并立即放行；同一动作约 1 秒后的 `triggerType=0` 请求照常通过，但不会重复计数。正常策略本来就放行时（如 `off`）不改原因、不加计
- **私聊不受影响**
- 未知字段、未知枚举或无法解析的请求默认放行并计入「兼容诊断」，不乱拦
- 缩略图相关模式遇到未知的 `downloadType` 时也按放行处理，不再误当成原图拦截；只有明确的原图（`1`）才会被拦
- 新安装默认是「当前群 + 仅缩略图」；已有配置升级时不会被覆盖

### 分群覆盖规则（v1.4.0）

设置页「分群覆盖规则」会给每个群一个下拉框：

| 选择 | 该群的自动请求怎么处理 |
|---|---|
| 跟随全局 | 不单独设规则，按上面的全局模式判断 |
| 放行全部 | 该群自动缩略图与原图都放行（`why=group-off`） |
| 仅缩略图 | 该群自动缩略图放行、原图拦截（`group-thumb-auto-allowed` / `group-thumb-block-original`） |
| 严格拦截 | 该群自动缩略图与原图全部拦截（`group-strict-block-auto`） |

- 设置页会自动列出**本次启动见过的群**（来自切群事件或群自动请求，最多保留最近 30 个）；也可以手动输入群号 / 会话 ID 后点「添加规则」
- 规则保存在 `config.json` 的 `groupOverrides`，跨重启保留；设置页修改后下一个请求生效，不用重启 QQ
- **优先级**：全局「关闭 / 观察」仍是全部放行（总开关）；其余全局模式下，分群规则优先于全局模式和类型放行。手动点开、私聊、未知触发/会话类型仍照常放行

### 类型放行（v1.4.0）

- 为什么没有「按大小过滤」：真实探针里 `downloadRichMedia` 的 `getReq` 字段没有 `fileSize`，`getFileSize` 只在查看器打开后对已经落盘的文件发起，无法在自动下载前可靠拿到大小。因此不做拍脑袋的 KB 阈值
- 实现的是两种可靠类型：**表情**按 QQ 存储路径里的 `\nt_data\Emoji\` 识别；**GIF 动图**按路径扩展名 `.gif` 识别
- 勾选后，该类型的自动请求（缩略图和原图）在全局模式本来会拦截时改为放行：`why=exempt-emoji` / `why=exempt-gif`；分群规则优先，带分群规则的群不受类型放行影响；手动点开、私聊、全局关闭模式的原因保持不变
- 设置保存在 `config.json` 的 `typeExempt`（如 `{"emoji":true,"gif":true}`），跨重启保留、热生效

## 配置与数据

数据位于 LiteLoader 插件数据目录下的 `qq_lazy_media`：

```text
<数据目录>/qq_lazy_media/
├─ config.json          模式与日志开关
├─ qq_lazy_media.log    运行日志，超过 2 MB 自动轮转为 .log.1
├─ history.json         跨重启历史累计
└─ diag.json            跨重启兼容诊断累计（v1.3.1）
```

设置了 `LITELOADERQQNT_PROFILE` 时，数据目录一般是 `%LITELOADERQQNT_PROFILE%\data\qq_lazy_media\`；没有设置时在插件目录下的 `data\`。

`config.json` 示例：

```json
{
  "mode": "follow_thumb",
  "log": true,
  "typeExempt": { "emoji": true, "gif": false },
  "groupOverrides": { "857148428": "thumb", "763672897": "off" }
}
```

`mode` 可选 `follow` / `thumb` / `follow_thumb` / `strict` / `off`。`typeExempt` 与 `groupOverrides` 是 v1.4.0 的可选字段，省略时分别等同 `{"emoji":false,"gif":false}` 与 `{}`；`groupOverrides` 的键是群的 peer / 会话 ID，值只能是 `off` / `thumb` / `strict`。可以手动编辑，也可以直接在设置页点选；改完会在下一次下载请求时生效。

日志里包含本机的会话 peer、消息与文件名等调试信息，不要直接发给别人。需要发给维护者排查时，用设置页「复制脱敏诊断」：报告只含版本、运行环境、模式、统计计数和诊断计数与脱敏摘要，peer、消息/元素 ID、文件名、路径、数据目录都不导出。插件的网络相关代码为零，历史累计只做本地计数；它统计的是 QQ 真正发到插件并被处理的下载请求，不会估算 QQ 没有发出的请求。

### 重置历史累计

设置页「日志与数据」→「清理本地数据」：

- 点一次「清零历史累计」按钮会变为「再点一次确认清零」，4 秒内再点一次才会把历史累计（累计拦下/放行/手动及细分）归零；只重置历史，本次运行统计、日志、诊断累计都不受影响
- 点一次「清空日志」按钮会变为「再点一次确认清空」，再点一次会删除 `qq_lazy_media.log` 与轮转出来的 `.log.1`；只删日志，历史累计和诊断累计不受影响，之后的新日志照常写入
- 手动清理：先退出 QQ，再删除对应文件。只删 `history.json` 的话，下次启动会从仍存在的日志回填一次；想同时清掉累计诊断，可一并删除 `diag.json`

## 卸载 / 回滚

- **临时停用**：设置页选「关闭 / 观察」，或在 `config.json` 把 `mode` 改成 `off`，即时生效
- **彻底停用**：退出 QQ，把 `plugins\qq_lazy_media` 移出插件目录；或通过 LiteLoader 的插件管理功能卸载
- **清除数据**：确认不再需要配置和历史累计后，再删除数据目录里的 `qq_lazy_media` 文件夹

升级旧版时直接覆盖插件目录（先退出 QQ）。已有的 `config.json`、`history.json`、`diag.json` 不会被插件本体覆盖；v1.3.1 的旧 `config.json` 没有 `groupOverrides` / `typeExempt` 时按默认空规则处理。若从 v1.4.0 回滚到旧版，旧版保存设置时可能丢掉这两个新字段，回滚前先留一份配置副本。

## 历史累计

`history.json` 保存跨重启的累计值，和「本次运行」的计数分开显示：

- **累计拦下请求**：被插件拦掉的下载请求总数
- **累计放行请求**：插件放行的自动或手动请求总数
- **累计手动点开**：用户点开大图触发的 `triggerType=0` 请求数
- **拦下细分**：原图 / 缩略图、图片 / 表情 / 其他

每次处理一条 `downloadRichMedia` 决策都会同步更新计数，采用临时文件加原子重命名；关闭日志不影响历史累计。第一次从旧版本升级且没有 `history.json` 时，会从已有日志回填一次，之后只以 `history.json` 为准，不会重复计数。v1.3.1 起，双击缩略图打开查看器时，紧随 `openMediaViewer` 的第一条自动原图请求会被认作本次手动查看：只计一次放行和一次手动点开、不计拦截；约 1 秒后的 `triggerType=0` 请求照常转发给 QQ 但不重复计数。`history.json` 的 schema 仍为 1，v1.3.0 与 v1.3.1 都没有改动它的数据格式。

### 兼容诊断

设置页「运行状态」的「兼容诊断」一行同时显示两层：

- **本次 QQ 启动**：`stats.diag`，随 QQ 重启清零
- **跨重启累计**：`diag.json`（schema 1），记录每一类异常累计次数、首次时间、最后时间和最近一次异常摘要（类别、时间、原始字段值/原因）

统计的类别：未知触发类型、未知会话类型、未知下载类型、切群事件未知 option、切群事件缺字段、最近会话缺字段、查看器 `openMediaViewer` 信息缺失、下载请求缺 `getReq`、处理异常。

日志只在异常出现时追加 `DIAG ...` 行；`log=false` 时日志不写，但本次诊断计数与跨重启累计仍会更新（`diag.json` 照常落盘），正常请求的 `DL ALLOW/BLOCK` 行格式与之前一致，旧日志回填仍可用。

设置页「复制脱敏诊断」会把一份 JSON 报告复制到剪贴板，内容包括版本、运行环境（平台/Electron/Node 版本）、当前模式与日志开关、本次统计、历史累计、本次与累计诊断计数及脱敏后的最近摘要。报告不包含 peer、消息/元素 ID、文件名、路径、数据目录；原因文本里的 `active=<会话>` 和疑似原始标识的值会替换为 `<redacted>`。

## 已知边界

- 真实 QQ 只在 **Windows + QQNT 9.9.25-42941 / 9.9.36-53644 / 9.9.38-55173 + LiteLoaderQQNT 5.2.1（MrNya907 fork）** 上验证过，各版本覆盖范围见上面的兼容性实测表
- `strict` 且聊天里没有缩略图占位页时（9.9.25 实测），双击占位图不会发出任何下载请求，QQ 渲染层直接显示「加载失败」；插件不伪造请求。其它模式下双击缩略图打开查看器都能加载原图
- v1.3.1 的查看器关联依赖 `openMediaViewer` 选中项与随后下载请求的 `peerUid` / `msgId` / `elementId` 一致；对不上时记入 `viewerMalformed` 并退回原来的「自动请求拦截 → `triggerType=0` 手动放行」路径（功能仍可用，只是多一次拦截计数和约 1 秒延迟）
- 主力机 `9.9.36-53644` 已加载过 v1.4.0（2026-12-31 `17:45:40`，pid `29080`）并由 Master 试用；v1.4.1 只增加页脚主页链接，需重启 QQ 加载后才能点击，真实点击拉起默认浏览器尚未实测
- v1.4.0 的分群覆盖与类型放行在沙箱 QQ 9.9.25-42941 上由真实请求验证；真实 QQ 这轮未自然出现 GIF 自动原图样本，GIF 放行由离线测试覆盖
- 分群覆盖用的群 ID 是 QQ IPC 里的 `peerUid`；设置页「本次启动见过的群」只包含本次运行观察到的群，重启后的群列表需要新消息或切群事件才会重新出现，已保存的规则不受影响
- 「类型放行」只按 QQ 存储路径与扩展名，不按文件大小；QQ 若改变表情存储目录或文件的扩展名，对应豁免可能不再命中（不会误放行普通图片）
- QQ 更新后若出现全新的字段名或枚举值，未识别请求会按 fail-open 放行并进入「兼容诊断」；拿到真实样本后才能确定是否需要把它纳入自动/原图拦截
- 被拦请求直接不转发给原处理函数；长时间挂机稳定性仍待长期观察
- 「仅当前群」的当前群识别依赖切群事件与最近会话事件；在返回消息列表后如果不触发退出事件，最后一个群会暂时仍被视为当前
- 文件夹名不保证等于请求类型：QQ 有时把缩略图结果也写进 `Ori` 命名路径，插件统计以日志里的 `downloadType` 为准
- v1.4.2 起，视频、文件等 `kind=other` 的原文件请求统一放行（实际日志里它们的 `filePath` 为空，无法从路径识别图片）；插件只管理 Pic / Emoji 图片，不再阻挡视频或文件下载
- 没有遥测，也没有自动更新；升级需要自行替换插件目录

## 许可证

[MIT](LICENSE)
