# QQ Lazy Media

给 QQNT 用的图片按需加载插件，基于 LiteLoaderQQNT 的 manifest v4 插件接口。

它把「群聊里的图片一进来就全部下载」改成按需加载：聊天界面先显示缩略图，原图等点开再看；也可以只让当前打开的群加载。插件带有 QQ 设置页界面，模式切换即时生效，并保留跨重启的历史累计。

> 非腾讯官方插件。QQNT 与 LiteLoaderQQNT 均为第三方软件，使用前请自行判断风险。

## 功能

- **五种模式**：仅当前群、仅缩略图、当前群 + 仅缩略图、严格拦截、关闭观察
- **设置界面**：QQ 设置 → LiteLoader 分组 → QQ Lazy Media
- **热切换**：改模式、开关日志都会立刻生效，无需重启 QQ
- **历史累计**：跨 QQ 重启记录累计拦下、累计放行、累计手动点开，以及按原图/缩略图、图片/表情的细分
- **纯本地**：不联网、不上传数据、没有遥测；只在本机读写配置、日志与历史计数

## 安装

### 通过 LiteLoader 设置页安装（推荐）

1. 先确认已经安装并成功加载 LiteLoaderQQNT
2. 打开 QQ → 设置 → LiteLoader 分组
3. 在插件安装入口选择本压缩包 `qq_lazy_media-v1.2.1.zip`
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

其他 QQNT 版本和 Linux / macOS 未验证。插件只声明了 `win32`，因为目前只在 Windows 上实测过。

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
- **私聊不受影响**
- 未知的请求类型放行并记日志，不乱拦
- 新安装默认是「当前群 + 仅缩略图」；已有配置升级时不会被覆盖

## 配置与数据

数据位于 LiteLoader 插件数据目录下的 `qq_lazy_media`：

```text
<数据目录>/qq_lazy_media/
├─ config.json          模式与日志开关
├─ qq_lazy_media.log    运行日志，超过 2 MB 自动轮转为 .log.1
└─ history.json         跨重启历史累计
```

设置了 `LITELOADERQQNT_PROFILE` 时，数据目录一般是 `%LITELOADERQQNT_PROFILE%\data\qq_lazy_media\`；没有设置时在插件目录下的 `data\`。

`config.json` 示例：

```json
{
  "mode": "follow_thumb",
  "log": true
}
```

`mode` 可选 `follow` / `thumb` / `follow_thumb` / `strict` / `off`。可以手动编辑，也可以直接在设置页点选；改完会在下一次下载请求时生效。

日志里包含本机的会话 peer、消息与文件名等调试信息。发给别人排查前请自行脱敏。插件的网络相关代码为零，历史累计只做本地计数；它统计的是 QQ 真正发到插件并被处理的下载请求，不会估算 QQ 没有发出的请求。

### 重置历史累计

先退出 QQ，再同时删除 `history.json` 和日志文件（含 `qq_lazy_media.log.1` 如有）。只删 `history.json` 的话，下次启动会从仍存在的日志重新回填一次。

## 卸载 / 回滚

- **临时停用**：设置页选「关闭 / 观察」，或在 `config.json` 把 `mode` 改成 `off`，即时生效
- **彻底停用**：退出 QQ，把 `plugins\qq_lazy_media` 移出插件目录；或通过 LiteLoader 的插件管理功能卸载
- **清除数据**：确认不再需要配置和历史累计后，再删除数据目录里的 `qq_lazy_media` 文件夹

升级旧版时直接覆盖插件目录（先退出 QQ）。已有的 `config.json` 和 `history.json` 不会被插件本体覆盖。

## 历史累计

`history.json` 保存跨重启的累计值，和「本次运行」的计数分开显示：

- **累计拦下请求**：被插件拦掉的下载请求总数
- **累计放行请求**：插件放行的自动或手动请求总数
- **累计手动点开**：用户点开大图触发的 `triggerType=0` 请求数
- **拦下细分**：原图 / 缩略图、图片 / 表情 / 其他

每次处理一条 `downloadRichMedia` 决策都会同步更新计数，采用临时文件加原子重命名；关闭日志不影响历史累计。第一次从旧版本升级且没有 `history.json` 时，会从已有日志回填一次，之后只以 `history.json` 为准，不会重复计数。

## 已知边界

- 只在 **Windows + QQNT 9.9.36-53644 + LiteLoaderQQNT 5.2.1（MrNya907 fork）** 上验证；QQ 更新后 `downloadRichMedia` 的字段或调用方式若变化，可能失效或行为改变
- 被拦请求直接不转发给原处理函数；长时间挂机稳定性仍待长期观察
- 「仅当前群」的当前群识别依赖切群事件与最近会话事件；在返回消息列表后如果不触发退出事件，最后一个群会暂时仍被视为当前
- 文件夹名不保证等于请求类型：QQ 有时把缩略图结果也写进 `Ori` 命名路径，插件统计以日志里的 `downloadType` 为准
- 没有遥测，也没有自动更新；升级需要自行替换插件目录

## 许可证

[MIT](LICENSE)
