# dsh-sidebar-overflow

> **把左侧边栏里不常用的入口收进「更多」，哪些留在外面由你决定。**
> 点一下收起、点一下放回，改完立刻生效，DSH 重启后依然记得。

[![release](https://img.shields.io/badge/release-v0.4.1-2ea44f)](https://github.com/cxv117793-blip/dsh-sidebar-overflow/releases/latest)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4d6bfe)](https://github.com/deepseek-ai)
[![node](https://img.shields.io/badge/node-%5E22.19%20%7C%7C%20%3E%3D24-339933)](package.json)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**中文** ｜ [English](#english)

DSH 的左侧边栏装得下十几个入口之后就开始拥挤：插件、插件市场、自动化任务、灵枢、上下文洞察、WSL…… 常用的其实没几个。

这个插件通过官方 `sidebar.panellist.actions` 槽位扩展「更多」菜单，并通过 `settings.section` 在 DSH 设置页提供独立的「侧边栏收纳」配置面板：原生菜单里的固定/取消固定都会同步进持久化配置并在重启后回放，同时补上搜索、底部工具区收纳、分级恢复、失败重试和失效项清理。DSH **0.4.0-rc.1 / rc.2** 与 **0.3.0-rc.4** 都自带行内取消固定和「更多」内恢复固定；插件检测到原生实现后会把未固定列表交给官方渲染，自己只追加增强区，避免同一浮层出现两套重复的恢复按钮。更老的 DSH 没有原生入口时，插件仍会自绘完整清单。

收进去的没有消失 —— 点「更多」照样能打开，点「显示到侧边栏」就回来。

## 效果

| 收起之后 | 菜单里可以逐个切换 |
|---|---|
| ![收起态](docs/sidebar.png) | ![v0.2.0 在 DSH 0.3.0-rc.4 的实测菜单（v0.3.0 沿用同一布局）](docs/menu-v020.png) |

菜单顶部的搜索框，入口多了以后按名字筛：

![搜索过滤](docs/search.png)

也可以直接在 **设置 → 侧边栏收纳** 管理同一份配置：全宽搜索、按「已收进更多 / 留在侧边栏」分组、逐项切换并看到实时保存结果。

![设置页里的侧边栏收纳配置面板](docs/settings-v040.png)

## 功能

| | |
|---|---|
| **逐个选择** | 在插件自己的清单里逐行收起/放回；DSH 0.3.0-rc.4 的原生未固定行由官方菜单渲染，可直接打开或固定 |
| **设置页配置面板** | DSH 0.4.0-rc.1 的 `设置 → 侧边栏收纳` 提供全量面板管理、搜索、分组计数、底部工具区与恢复动作；与「更多」菜单共享同一个表单和侧栏状态，任一处切换另一处立即同步 |
| **搜索过滤** | 搜索框筛选本插件列出的仍在侧栏面板与底部按钮；无匹配时给明确空态。官方原生未固定区不受它过滤 |
| **分级还原** | 「仅恢复插件收起项」只放回插件接管的条目并保留原生手动取消固定；「全部恢复」才清空全部配置并固定所有可固定面板 |
| **原生双向同步** | 从官方行内图钉或自带「更多」取消固定也会被接管并写入 `hidden`；原生固定回来则移除配置，重启不回退、不反弹 |
| **失败可恢复** | 原生同步写入失败保留待保存意图，自动指数退避，并在菜单顶部显示尚未保存数量与「立即重试」 |
| **失效条目清理** | 「清理失效项」只移除已失效、越界或无法识别的键，保留其它有效面板/底部选择；不再用「全部恢复」连带清空 |
| **底部工具区** | 侧边栏底部那排小按钮（用量、余额之类）也能隐藏；0.4.0-rc.1 起优先按官方条目 id 记忆（`footer-entry:<id>`），插拔插件不再错位 |
| **即时生效** | 点完就变，不用刷新、不用重启 |
| **重启保留** | 选择写进 profile 的 `cordis.patch.yml`，DSH 重启后自动回放 |
| **8 种语言** | 跟随 DSH 语言设置：简体中文、English、日本語、Español、Français、Deutsch、Русский、Português |
| **失败有提示** | 写入失败时显示错误并保持原状态，不会出现界面已变、刷新又变回去 |
| **状态可读** | 读取中、只读、保存失败都有文字说明；切换成功后把焦点交给同名动作并通过 live region 播报 |

## 安装

桌面版**不要**用 `dsh plugin --profile desktop ...` 改 profile —— 该 profile 由应用内的插件管理器独占，命令行会直接拒绝（`profile "desktop" is managed exclusively by the Electron application`）。

三种装法，任选其一：

### 1. 从本地目录（开发/自用最常见）

`设置 → 插件 → 添加插件 → 从本地目录`，选中本仓库根目录。

### 2. 从 GitHub 仓库

在同一个安装框里粘贴：

```text
https://github.com/cxv117793-blip/dsh-sidebar-overflow
```

### 3. 从 Release 的 `.tgz`

三个地址，按需选：

| 用途 | 地址 |
|---|---|
| 永远指向最新版（文件名固定） | `https://github.com/cxv117793-blip/dsh-sidebar-overflow/releases/latest/download/dsh-sidebar-overflow.tgz` |
| 锁定 v0.4.1 | `https://github.com/cxv117793-blip/dsh-sidebar-overflow/releases/download/v0.4.1/dsh-sidebar-overflow-0.4.1.tgz` |

也可以先下载再装：

```bash
curl -L -o dsh-sidebar-overflow.tgz \
  https://github.com/cxv117793-blip/dsh-sidebar-overflow/releases/latest/download/dsh-sidebar-overflow.tgz
```

非 desktop 的 profile 才可以用命令行：

```bash
dsh plugin --profile <你的profile> add file:<本仓库绝对路径>
```

### 装完之后

**完全退出应用**（`文件 → 退出`，或托盘右键退出）再启动。

客户端模块在应用启动时装配。装好后在 DSH 0.4.0-rc.1 / rc.2 / 0.3.0-rc.4 中原生「更多」始终存在，本插件的增强区排在其后；编辑器/热刷新场景仅在宿主明确重新加载该插件代码后才会生效。

## 使用

点侧边栏里的「更多」。在 DSH 0.4.0-rc.1 / rc.2（0.3.0-rc.4 布局相同）：

- 上方是**官方原生未固定区**：每行有图标，点名称直接打开、不改固定状态；右侧图钉把该入口放回侧边栏，本插件把这次原生恢复写入配置，之后巡检不会抢回收起；直接点侧栏行内图钉取消固定也会自动加入 `hidden`；
- 插件增强区顶部是「搜索仍在侧边栏的面板…」，随后是「已收进更多 · N」计数与「清理失效项」「仅恢复插件收起项」「全部恢复」；
- **留在侧边栏** 只列当前确实钉在侧栏且未被配置收起的入口，点右侧「收进更多」把它移到上方原生区；
- **底部工具区** 可逐项隐藏/显示；只隐藏底部按钮时不会误显示「还没有收起的面板」。0.4.0-rc.1 的官方槽位会为每个条目渲染 `[data-slot-item]` 包裹层，插件据此把按钮映射回条目 id，写入稳定的 `footer-entry:<id>`；旧配置里的 `footer:<序号>` 照常生效，下次切换该项时自动迁移；
- 原生写入失败或宿主只读时，搜索框下方显示未保存数量与「立即重试」；恢复写入后自动消失；
- 操作成功后有屏读状态播报；切换导致行卸载/重排时焦点跟到新的同名动作（原生模式跟到同名官方固定按钮，回车即可执行），全部恢复/清理后回到搜索框；

也可以打开 **设置 → 侧边栏收纳**。设置面板读取官方面板与固定状态，列出全部可配置面板（不包含不可收起的「插件」入口）和底部工具区条目：已收纳与仍在侧栏的面板分别成组，搜索框同时筛选面板名与底部按钮名，每行右侧按钮直接切换，操作结果在面板顶部显示。它不依赖「更多」菜单是否打开，与菜单及侧栏行内图钉实时同步；保存失败、原生待保存队列与重试行为也完全一致。

没有原生 `entry-customization` 的旧 DSH 上，插件自绘「已收进『更多』」分组，行为与 0.1.3 相同。

「插件」这个入口是**故意锁死**的 —— 它是插件管理器的入口，收起来就没地方装插件了。0.4.0-rc.1 的「更多」菜单 `entries` 已由官方排除 `plugins`，因此增强区不再列出它；旧版宿主里它仍显示为锁定行并提示「该面板不能收起」，历史配置里的 `panel:plugins` 只会被当作失效项提示清理。

旧 DSH 上「更多」按钮由非空的 `sidebar.panellist.actions` 槽位撑起来；0.3.0-rc.4 的官方插件本来就往该槽位注册了原生内容，所以按钮常驻且由官方拥有。全部恢复且没有底部隐藏时，插件区显示「还没有收起的面板」，侧边栏恢复原样。

## 配置

「更多」菜单和设置页的配置面板读写同一份数据，选择存在 profile 的 `cordis.patch.yml` 里，由插件自己的 `Config` 声明：

```yaml
- id: dsh-sidebar-overflow
  name: dsh-sidebar-overflow
  config:
    hidden:
      - panel:dsh-wsl
      - panel:dsh-market
      - footer:0
```

键名规则：

| 前缀 | 含义 | 例子 |
|---|---|---|
| `panel:` | 主导航面板，后接 `sidebar.panellist` 里的面板 id | `panel:dsh-wsl` |
| `footer-entry:` | 底部工具区条目的**稳定 id**（`sidebar.footer.action` 注册时声明的 id，推荐） | `footer-entry:cordis-panel` |
| `footer:` | 旧格式：底部工具区第 N 个按钮（按渲染顺序，**从 0 数**，继续兼容） | `footer:0` |

`footer-entry:` 在 DSH 0.4.0-rc.1 上可用：官方渲染器为 list 槽位每个条目包了一层 `[data-slot-item]`，顺序与 `entriesOfSlot` 按 `order` 稳定排序后一致。拿不到条目注册表或旧版宿主没有该包裹层时，插件自动退回 `footer:` 的序号语义。

手工改法：改完**完全退出**再启动。想重置就删掉 `hidden` 整段（等价于空数组）。

## 工作原理

全部走官方扩展点，不劫持 DOM 结构、不打补丁、不替换组件：

1. **让「更多」按钮出现**
   官方 sidebar shell 里 `hasEntryActions` 直接来自 `ctx.slots.entriesOfSlot("sidebar.panellist.actions").length > 0`。本插件注册一条进该槽位，官方按钮就渲染出来，菜单内容由我们提供。

2. **控制主列表显示谁**
   官方 shell 用 `panels.filter(({ id }) => id === "plugins" || !unpinned.includes(id))` 决定主列表，`unpinned` 来自 `createPanelPins()` 的内存 store。它的写入口 `setPinned(id, pinned)` 由 sidebar 插件通过 `injectProps()` 下发；本插件从 `ctx.slots.entriesOfSlot("sidebar")[0].inject()` 取到**同一份闭包**，启动时不用打开菜单就能恢复收纳状态。

   本插件用一份 `owned` 集合只管理**自己收起的面板**：配置移除时只放回这些，卸载时也只还原这些。你通过 DSH 自带「更多」菜单取消固定的其它面板不会被巡检强行钉回去。回放前先比较官方 `entryPins` 快照，状态一致就不调用写入口。

3. **持久化**
   官方 pin store 是纯内存态（刷新即还原）。落盘由本插件 Host 半边的 `Config`（`hidden: string[]`）承担，走 `configForms` 实时读写 —— 点一下立刻写进 `cordis.patch.yml`。

   字段全部标了 `.volatile()`：它的语义是「值变化不触发插件重载」，**不是**「不落盘」。配置照常写入磁盘。

4. **底部工具区**
   `sidebar.footer.action` 没有对应的官方 pin 机制。0.4.0-rc.1 起按 `[data-slot-item]` 包裹层顺序把 DOM 按钮映射回官方条目 id，写入 `footer-entry:<id>` 做 best-effort 隐藏；匹配不到就静默跳过，不影响主功能。没有条目注册表时退回按渲染序号（`footer:<index>`）。观察器每次从最新配置读取要藏的键，并会在槽位重建后重新挂载。

5. **启动稳定性**
   只硬注入 `slots`。`locale` 与 `configForms` 都是启动后期才就位的服务：`locale` 自己注入 `remote` + `configForms`，而 `configForms` 的宿主 `ui-settings` 挂在 `remote` → `connection` 这条重连链下游，首次连接成功的事件必然晚于宿主的启动检查点。Cordis 的 `inject` 数组全是**必需依赖**——其中任一服务重新 `provide`（uid 变化）就会让纤维先 `unload` 再 `reload`，这段时间状态是 `UNLOADING`/`LOADING`。如果它们写在主条目的 `inject` 里，宿主检查那一刻就可能读到 `loading`，判定 `entry did not activate` 并中止整个 UI 挂载（v0.1.0 在部分机器上偶发启动失败即此故）。现在改成 `ctx.inject(["locale", "configForms"], (sub) => {…})` 子纤维注入：主条目只依赖稳定的 `slots`，服务到齐后子纤维自己加载，中途抖动不再波及主条目。

Host 半边（`lib/index.js`）只有 43 行，只声明设置项，`apply()` 是故意空的。

## 已知限制

| 限制 | 原因 |
|---|---|
| 底部工具区在旧宿主上仍按**顺序**记忆 | DSH 0.4.0-rc.1 起已优先按条目 id（`footer-entry:<id>`）；没有 `[data-slot-item]` 包裹层或读不到槽位注册表的旧宿主、以及尚未再次切换过的旧 `footer:<index>` 配置仍按序号，插拔插件后可能错位 |
| 「插件」入口不能收 | 锁死的，见上；0.4.0-rc.1 的菜单 entries 已由官方排除它 |
| 没有拖拽排序 | 这一版只做「收起 / 显示」，不做重排 |
| 菜单不记忆滚动位置 | 每次打开都从顶部开始 |
| 搜索不覆盖官方原生未固定区 | rc.4 中该区与插件增强区是同一浮层内的两个独立槽位内容；官方区由官方菜单管理 |

如果底部那条「失效条目」的提示一直在，点「清理失效项」只移除它们；「全部恢复」仍会清空全部并重新固定所有可固定面板。`footer:` 只接受 `0`、`1` 这样的规范非负整数；`footer:`、`footer:01`、负数等脏键只会被计入失效提示，不会被映射到真实按钮。`footer-entry:` 后接官方条目 id，条目被卸载后（槽位已挂载且注册表可读时）会被判为失效，可被清理。

## 常见问题

**装完看不到「更多」按钮？**
按钮是常驻的，正常情况下装完并完全退出重启后就会出现。看不到的话，首先确认确实**完全退出应用**了 —— 客户端模块只在启动时装配，刷新页面不算。再确认插件在 `设置 → 插件` 里是启用状态。

**刷新页面后收纳状态没了？**
说明配置没写进磁盘。检查 `设置 → 插件 → dsh-sidebar-overflow` 是否有设置项，以及 profile 的 `cordis.patch.yml` 里有没有 `config.hidden`。本插件启动时的恢复依赖这份配置。

**底部那个按钮隐藏错了位置？**
在 DSH 0.4.0-rc.1 上，新切换的底部项写入稳定键 `footer-entry:<id>`，插拔插件不会错位；仍在使用旧 `footer:<index>` 的项，打开菜单重新切换一次即可迁移到稳定键。旧宿主没有条目 id 时仍按顺序记忆，需要把错位的项重新点一遍。

**会不会把侧边栏搞坏？**
不会。插件停用/卸载时只把自己收起的面板放回、保留你的手动取消固定，并用 `data-dso-hid` 标记还原被藏起来的底部按钮，不需要刷新自救。观察器与同步逻辑的异常会记录一次警告并继续重试，不会让整个侧边栏一起崩掉。

**支持哪些 DSH 版本？**
0.2.0 在 DSH **0.3.0-rc.4**（桌面版，Electron）上完成实机验证，包括真实键盘 Home/End、Esc、Enter、Tab、焦点交接、原生双向同步和重建保留。0.3.0 针对 **0.4.0-rc.1** 的 `app.asar` 源码逐项核对扩展点变化并补齐自动化回归（原生 `entry-customization` 拆包、`entries` 排除 `plugins`、`[data-slot-item]` 包裹层、`locale.getSnapshot()`、8 种语言）。0.4.0 已在真实 DSH **0.4.0-rc.1** 桌面端打开新设置面板并完成切换、落盘、侧栏同步与恢复验证；客户端注入清单同时清除了当前 DSH 已不存在的 `dsh-client-store`。0.4.1 修复在真实 DSH **0.4.0-rc.2** 上复现并验证的启动时序问题（见 `CHANGELOG.md`）。插件只硬依赖 `slots`，`locale` 与 `configForms` 走子纤维注入；没有声明 `engines.dsh` 硬约束，更老的版本请先在隔离 profile 验证。

## 安全边界

- **不写会话数据**、不联网、不上报，不读对话内容。
- 只写一个配置字段：profile 的 `cordis.patch.yml` 里 `dsh-sidebar-overflow` 的 `config.hidden`。
- 客户端半边崩溃只会影响侧边栏，不会白屏。
- 卸载后 `hidden` 配置会残留，但不影响任何东西；想干净就删掉那几行。

## 开发

没有构建步骤 —— 源码直接就是产物。

```bash
git clone https://github.com/cxv117793-blip/dsh-sidebar-overflow.git
cd dsh-sidebar-overflow

npm test
npm run check
npm run benchmark
npm run release:check
```

装到本地 profile 调试（desktop 用应用内「从本地目录」安装）：

```bash
dsh plugin --profile <profile> add file:<本仓库绝对路径>
```

改完客户端代码后，在 DSH 中完全退出并重启，或使用宿主/`dsh-unlag` 提供的「解除卡顿」重建页面以重新装配插件；单按浏览器刷新键不保证换掉已加载的模块。

结构：

```text
lib/index.js      宿主半边：只声明 Config
lib/client.js     浏览器半边：更多菜单 + 设置页配置面板 + 收纳逻辑
locale/{zh,en,ja,es,fr,de,ru,pt}.json
cordis.patch.yml  loader 补丁，告诉 DSH 有这么一个插件
icon.svg
docs/             README 用的截图（不打进 npm 包）
test/             Node 内置测试运行器用例（不随包发布）
scripts/          基准脚本（不随包发布）
```

## English

**dsh-sidebar-overflow** extends the DeepSeek Harness sidebar's **More** area through
official slots: native pin and unpin actions both persist across restarts, and the plugin
adds search, footer-action hiding, tiered restore, retryable native writes, and stale-key cleanup. DSH **0.3.0-rc.4** ships its own
unpinned list and native pin actions; when the plugin detects that built-in
`entry-customization`, it lets the native rows render first and contributes only the
enhancement area, so restore controls are not duplicated. Older DSH versions without it
fall back to the plugin's full list.

DSH's left rail gets crowded fast once a handful of plugins are installed. The plugin
lists every entry in one menu and lets you toggle each of them between *in the sidebar*
and *collected into More*. Collected entries are not gone — one click on **More** and
they are back.

![Sidebar with the More menu open on DSH 0.3.0-rc.4](docs/menu-v020.png)

Highlights:

- **Settings panel.** DSH 0.4.0-rc.1 adds a dedicated **Settings → Sidebar overflow** section with the full configurable panel list, live pin state, search, grouped counts, footer actions and restore controls. It shares the same form, reconciler and native write queue as the More menu, so either surface updates the other and the sidebar immediately.
- **Per-entry control.** Every row has a button that flips it between visible and collected.
- **Search.** A filter box for the plugin's pinned-panel and footer rows, with a distinct empty state. Native unpinned rows above it are managed by DSH itself.
- **Tiered restore.** Restore plugin-collected only releases entries owned by this plugin and leaves native manual unpins alone; Restore all clears every key and pins every pinnable panel.
- **Bidirectional native sync.** A native unpin is adopted into `hidden`; a native pin removes the key. Both survive reload without the patrol undoing the user's choice.
- **Durable native writes.** Failed native preference writes stay queued with exponential backoff. The menu shows the unsaved count and a Retry now action above the scroll area.
- **Stale-key cleanup.** Removes only missing, out-of-range, or malformed keys while keeping valid selections.
- **Footer actions.** The small buttons at the bottom of the rail (usage, balance, …) can be hidden too. On DSH 0.4.0-rc.1 each list entry renders inside a `[data-slot-item]` wrapper, so the plugin maps buttons back to their official entry id and stores `footer-entry:<id>`; legacy `footer:<index>` values still work and migrate on the next toggle.
- **Instant, and it survives restarts.** Selections are written to the profile's `cordis.patch.yml`
  and replayed on the next launch.
- **Eight languages** — follows the DSH language setting: 简体中文, English, 日本語, Español, Français, Deutsch, Русский, Português.
- **Visible feedback.** Loading, read-only, and failed saves are announced outside the scrolling list. Successful toggles are broadcast through a live region and move focus to the matching action — including the native pin button after collecting an entry.

### Install

Desktop profiles are owned by the in-app plugin manager; `dsh plugin --profile desktop ...`
is refused on purpose. Use *Settings → Plugins → Add plugin* and pick either the cloned
directory, the GitHub URL, or a `.tgz` from
[Releases](https://github.com/cxv117793-blip/dsh-sidebar-overflow/releases/latest).

Then restart the app (or use the host's clear-lag page rebuild) so the updated client module is assembled.

Non-desktop profiles can use the CLI:

```bash
dsh plugin --profile <profile> add file:<absolute-path-to-this-repo>
```

### How it works

Everything goes through official extension points — no DOM hijacking, no monkey-patching,
no component replacement:

1. The More button is what the stock sidebar renders when `sidebar.panellist.actions` is
   non-empty (`entriesOfSlot(...).length > 0`). We register one entry there and supply the
   menu body.
2. Visibility is driven by the stock `setPinned()` closure, obtained from
   `ctx.slots.entriesOfSlot("sidebar")[0].inject()`. The pin reconciler owns only entries
   this plugin collected, restores them on config removal/dispose, and checks `entryPins`
   before writing. On the same official store, a native pin removes the id from `unpinned`
   and hands ownership back; a native unpin adds the id and is adopted as owned. A durable
   pending map coalesces the latest intent per id, writes through the same serialized
   `configForms` queue as explicit menu actions, keeps failed writes with exponential backoff,
   and lets explicit UI writes override only the ids they actually touched. A new store means
   SidebarRoot was rebuilt, so both persisted hides and pending adopted intents are replayed.
3. Persistence is the plugin's own Host `Config` (`hidden: string[]`), written live through
   `configForms` into the profile's `cordis.patch.yml`. Fields are marked `.volatile()`,
   which means "do not reload the plugin on change" — not "do not persist".
4. Footer actions have no official pin mechanism. On DSH 0.4.0-rc.1 the plugin maps each
   `[data-slot-item]` wrapper back to its official entry id (stable sort by `order`, the same
   order the renderer uses) and stores `footer-entry:<id>`. Without a readable slot registry
   it falls back to the rendered index (`footer:<index>`, canonical non-negative integers
   only). The watcher reads the latest form snapshot on every flush and reattaches when its
   container is replaced.
5. Only `slots` is a hard inject. `locale` and `configForms` arrive late — `locale`
   injects `remote` + `configForms`, and `configForms`' host `ui-settings` sits
   downstream of the `remote` → `connection` reconnect loop, so the first successful
   connection always happens after the host's boot checkpoint. A cordis `inject` array is
   all-required: re-providing any entry (new `uid`) unloads and reloads the fiber, and the
   fiber reads `LOADING`/`UNLOADING` meanwhile. Declared on the main entry, that window
   could be sampled by the boot check, which then reports `entry did not activate` and
   aborts the whole UI mount. They now live in a `ctx.inject([...], (sub) => {…})` child
   fiber, so the main entry only depends on the stable `slots` service.
   Dictionary registration is duplicate-tolerant and menu lookup has a local fallback:
   a hot-replaced module instance sharing an old locale singleton no longer aborts startup
   restoration or leaks raw translation keys.

### Known limitation

On DSH 0.4.0-rc.1 footer actions are remembered **by official entry id** (`footer-entry:<id>`),
so installing or removing plugins no longer shifts them. Legacy `footer:<index>` entries and
older hosts without `[data-slot-item]` wrappers still use position; toggle those items again
to migrate where stable ids are available.

### Compatibility

Verified on DSH **0.3.0-rc.4** Desktop. Version 0.3.0 was audited against the installed DSH
**0.4.0-rc.1** sources (split `entry-customization` package, `entries` excluding `plugins`,
`[data-slot-item]` wrappers, `locale.getSnapshot()`, eight locales) with automated
regressions; the running desktop app was not restarted for a live UI re-check in that round.
The plugin declares no `engines.dsh` constraint; it relies on the `slots`, `locale` and
`configForms` service faces. Verify older releases in an isolated profile first.

Requires Node `^22.19.0 || >=24.0.0`.

## License

[MIT](LICENSE)
