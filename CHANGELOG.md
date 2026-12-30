# Changelog

## 0.4.1 — 2026-12-30

**DSH 0.4.0-rc.2 修复：启动后已收纳面板不再展开，更多菜单恢复中文与正确计数。**

### 症状

- 重启 DSH 0.4.0-rc.2 后，profile 配置里的 9 个 `panel:*` 仍然存在，但侧栏仍显示全部面板；「更多」菜单显示「还没有收起的面板」，且插件文案退回英文。

### 根因

- 插件在 `ctx.inject(["locale", "configForms"])` 子纤维里通过 `configForms.whileServed` 直接调用 `slots.register("sidebar.panellist.actions")` 等子槽位。rc.2 的启动时序下，配置镜像先于 sidebar 插件完成子槽位声明，`slots.register` 抛出 `slot "sidebar.panellist.actions" is not declared`，子纤维随即进入 `FAILED`。副作用是配置回放（`pins.apply`）停止、`owned` 清空，且 `ctx.locale` 访问因 `inactive context` 失败而回退英文文案。

### 修复

- 新增 `registerSlotEntry`：菜单、底部工具区探针、`settings.section` 三处注册统一走 `slots.inject`，等待槽位声明就绪后自动注册；父条目重建（声明 epoch 变化）时自动注销并重新注册；旧宿主没有 `slots.inject` 时保留直接注册回退。

### 验证

- 自动化 **71 项全通过**（新增 1 项槽位晚声明与重建回归）；`npm run check`、`npm run benchmark`（稳态 0 次写入）与 `npm run release:check` 均通过。
- 真实桌面 **DSH 0.4.0-rc.2** 刷新后：侧栏只保留「插件 / 更多」，更多菜单显示「已收进「更多」· 9」，子纤维为 `ACTIVE`、无错误，`owned` 9 项，菜单/底部/设置槽位全部注册，文案恢复中文。

## 0.4.0 — 2026-12-29

**官方设置页配置面板、菜单细节打磨与客户端清单清理。**

### 新能力与修复

- **设置页配置面板**：通过 DSH 0.4.0-rc.1 的 `settings.section` 注册独立「侧边栏收纳」分区（`order: 70`）。在设置页中可直接搜索面板、查看官方 `hooks.panels` 与 `hooks.entryPins` 的实时状态，并按「已收进更多 / 留在侧边栏」分组切换。
- **与菜单和侧栏共享状态**：设置页复用同一个 `configForms` 控制器、`pin reconciler`、`nativeSync` 和 footer 隐藏逻辑；在设置页切换会立即写入 `hidden`、更新侧栏并同步「更多」菜单，反之亦然。设置页使用完整管理列表（包括原生手动取消固定的行），不会套用原生菜单的只读提示。
- **设置页可访问性与反馈**：嵌入模式使用 `region` 语义、普通按钮而非 `menuitem`，面板名称不再作为打开面板的按钮；操作成功后在设置页顶部显示可见的实时状态，搜索框自动获焦，保存失败与原生同步重试仍沿用统一告警。
- **设置页视觉**：沿用 DSH 主题变量，提供独立标题/说明、全宽搜索框、分组卡片、行内操作按钮与底部工具区；新增 8 种语言的 `settingsDescription`、`settingsEmpty` 文案。
- **菜单细节打磨**（同批工作区改动）：搜索、加载与错误提示移入吸顶头，长列表滚动时仍可见；原生模式加分隔线，计数拆成独立数字节点，恢复/重试按钮使用统一 hover/focus/active 状态，并适配窄视口与 `prefers-reduced-motion`。
- **客户端注入清单清理**：移除当前 DSH 已不存在的 `@deepseek-ai/dsh-client-store` 及未使用的 `ui-primitives` 注入声明，只保留实际使用的 `dsh-client-locale` 与 `dsh-client-ui-slots`，避免应用冷启动装配客户端时因陈旧依赖失败；新增 manifest 回归测试。

### 验证

- 自动化 **70 项全通过**：新增设置页完整列表/分组/无 menu 角色、经共享表单切换并更新 pins 与可见状态、空面板列表专用空态、`settings.section` 注册与共享控制器、客户端注入清单共 4 项回归。
- 在真实桌面 **DSH 0.4.0-rc.1** 中打开 `设置 → 侧边栏收纳`：显示 9 个已收纳面板、1 个底部工具区条目与恢复按钮；在设置页点击「把音乐显示到侧边栏」后，状态显示「已把音乐放回侧边栏」，侧栏立即出现音乐，profile 配置移除 `panel:music`；再点击「把音乐收进更多」后状态与计数恢复为 9，配置重新写入。验证后 profile 配置按备份还原，SHA-256 一致。
- `npm run check`、`npm run benchmark`、`npm run release:check` 通过；发布包为 16 个 packed 文件。

## 0.3.0 — 2026-12-27

**DSH 0.4.0-rc.1 兼容、底部工具区稳定 id 与多语言正式版。** 配置格式继续兼容：`panel:<id>`、旧的 `footer:<index>` 全部有效，新写入的底部键升级为 `footer-entry:<entryId>`。

### 新能力与修复

- **适配 DSH 0.4.0-rc.1 扩展点变化**：原生 `entry-customization` 拆分为独立包 `@deepseek-ai/dsh-client-ui-entry-customization`，注册 id 仍为 `entry-customization`；`SidebarRoot` 传给「更多」菜单的 `entries` 不再包含 `plugins`。本插件继续识别原生模式，不再尝试渲染锁定行；残留的 `panel:plugins` 仍作为失效键提示并可清理。`setPinned`、`hooks.panels`、`hooks.entryPins`、`configForms.whileServed/mutate` 与槽位名均未变化。
- **底部工具区稳定键 `footer-entry:<entryId>`**：0.4.0-rc.1 的 list 槽位为每个条目渲染 `[data-slot-item]` 的 `display:contents` 包裹层，顺序与 `entriesOfSlot` 按 `order` 稳定排序后一致。插件按该顺序把 DOM 按钮映射回官方注册的条目 id，插拔插件不再导致隐藏错位。拿不到注册表或旧宿主没有该包裹层时，自动退回旧的 `footer:<index>` 行为。
- **旧配置平滑迁移**：`footer:<index>` 继续参与隐藏、计数、恢复与失效判定；用户在菜单里再次切换该项时，写入 `footer-entry:<id>` 并移除对应的旧序号键。`清理失效项` 与 `仅恢复插件收起项` 同时理解两种键，未知的 `footer-entry:` 只在槽位已挂载且注册表可读时判为失效。
- **卸载清理泄漏修复**：`refreshPanelsSubscription()` 注册的 `offPanels` 此前未在插件停用/卸载时释放，旧 panels store 会一直持有回调闭包；现在与 `offEntryPins` 一并释放，并有回归测试确认两个 store 的监听数归零。
- **热替换翻译兜底真正接入**：此前 `apply()` 里的本地 `t()` 没有传入菜单，属于死代码。现在通过 `overflow.t` 注入并优先于宿主 `props.t` 使用，`locale.register` 因 duplicate 失败时新 key 仍能正确显示；语言读取优先使用 0.4.0-rc.1 公开的 `locale.getSnapshot()`，旧宿主回退到 `.snapshot`。
- **补齐 DSH 官方 8 种语言**：`zh` / `en` / `ja` / `es` / `fr` / `de` / `ru` / `pt` 全部注册扁平字典并新增 `locale/*.json` 元数据；未知语言走官方 fallback 链回退英文。

### 验证

- 自动化 **64 项全通过**（新增 14 项）：footer 条目映射与跳过空条目、稳定键与序号键共存/迁移、稳定键失效清理与恢复归属、无注册表时退回序号、`footerSlotEntryIds` 按 order 稳定排序、本地翻译优先、8 语言键集合与占位符一致、卸载释放 panels/entryPins 订阅、注入翻译跟随 `getSnapshot()` 与 `.snapshot` 回退、0.4.0-rc.1 无 `plugins` 的 entries 与独立包 `entry-customization` 检测。
- `npm run check`、`npm run benchmark`（稳态写调用 0 次）、`npm run release:check`（10 → 16 个 packed 文件，含 8 个 locale 文件）全部通过。
- 兼容性对照基于本机安装的 DSH **0.4.0-rc.1** `app.asar` 源码（`dsh-client-ui-sidebar`、`dsh-client-ui-entry-customization`、`dsh-client-ui-renderer`、`dsh-client-ui-slots`、`dsh-client-ui-settings`、`dsh-client-locale`）。本轮未重启正在承载本会话的桌面应用做界面复验，新客户端代码在下一次页面重建或应用重启后生效。

## 0.2.0 — 2026-12-20

**原生双向持久化、失败重试与真实键盘验收。** 配置格式、槽位 id 与历史 `panel:` / `footer:` 键完全兼容。

### 新能力与修复

- **原生取消固定也持久化**：同一 `entryPins` store 上新进入 `unpinned` 且非插件自有/锁定的 id 会被接管为 `owned`，先以 `nativeClaimed` 保护，再串行写入 `panel:<id>`；DSH 重启或 SidebarRoot 重建后照常回放。此前只同步“原生固定回来”，原生取消固定重启会回退。
- **原生写入协调器**：原生固定/取消固定按 id 合并为 pending map，最后一次意图生效；每次落盘读取队列中的最新配置，并与菜单显式写入共用 `enqueueWrite`。写入失败保留队列，400ms 起指数退避、上限 5s；手动「立即重试」或新原生事件会提前唤醒。
- **失败可见**：原生同步失败时菜单搜索框下方显示 `role=alert` 的未保存数量与「立即重试」按钮；运行期保持用户选择不反弹，写入恢复后自动清除。待保存/重试中通过 live region 播报，不再只写 console。
- **精确的 UI 覆盖**：菜单写入只取消本次真正触及的面板 pending 原生操作；切换 footer、清理其它孤儿键或收起另一张面板不会误取消尚未落盘的原生接管。`全部恢复` 使用全量覆盖，`仅恢复插件收起项` 按点击时的 owned 集合覆盖。
- **恢复动作拆分**：新增「仅恢复插件收起项」，只还原 owned 面板与有效 footer 隐藏，保留原生手动取消固定；「全部恢复」保持清空全部并固定所有可固定面板的强语义。恢复按钮移至标题下独立换行区域，窄浮层不再和标题挤在一行。
- **焦点交接真实修复**：原实现选中了带同名文本但不可聚焦的节点，`focus()` 无效却误判成功。现在候选按说明长度排序，逐个调用 `focus()` 并核对 `document.activeElement`，排除 `.dso-menu` 内部节点；有限窗口 `[0,60,150,300,500]ms` 重试并在成功后 120ms 校正一次。原生模式收起「音乐」后焦点实际落到官方「将音乐固定到侧边栏」，再按 Enter 可恢复。
- **原生模式搜索更明确**：搜索占位/无障碍名改为「搜索仍在侧边栏的面板…」/“Search panels still in the sidebar…”，提示它只筛选插件增强区。
- **热重载健壮性**：`locale.register` 遇到页面未完全重建而残留的同名 namespace 时逐语言捕获 duplicate，不再让异常中止后续 pin 恢复/槽位注册；`t()` 在已知 zh/en 时使用本地扁平字典兜底。修复实机热替换后新键变回 `searchPinned`/`nativeHint` 且启动回放失效的问题。
- **CI 与发布门禁**：新增 GitHub Actions（Windows/Ubuntu × Node 22.19/24）与 `npm run release:check`，校验版本、CHANGELOG、README badge、manifest、打包文件白名单与禁止开发文件泄漏。

### 验证

- 自动化 **50 项全通过**：新增原生 unpin 接管、原生 claim 防回放、双向切换、失败自动重试、持续只读退避+手动重试、pending 合并、UI 精确覆盖、footer 写入不误伤原生 pending、恢复拆分、焦点候选可聚焦性、locale duplicate 容错等回归。
- 真实桌面 **DSH 0.3.0-rc.4** 实机：原生行内图钉取消固定「音乐」后无需打开插件菜单，配置自动追加 `panel:music`，侧栏立即收起；重建页面后仍保持隐藏。原生固定回来移除配置、等待超过 4s 无反弹。真实键盘输入搜索 `music`、Home 后输入 X 得到 `Xmusic`、End 后输入 Y 得到 `XmusicY`，Esc 关闭并回焦「更多」，Enter 重新打开；插件收起后焦点落官方固定按钮，Enter 恢复可见。测试结束 profile 配置按备份逐字节还原，SHA-256 一致。

## 0.1.4 — 2026-12-20

**面向 DSH 0.3.0-rc.4 的协同、持久化与可访问性迭代。** 配置格式（`hidden: string[]`）、槽位 id 和历史 `panel:` / `footer:` 键全部兼容。

### 实机基线发现（0.1.3）

- 菜单文案全部退化成 `hiddenGroup`、`show`、`restoreAll`、`footerHint` 等原始键：`locale.register(NS, { zh, en })` 把两层对象当成了扁平字典，查表恒失败。
- 配置有 10 个 `panel:*`，启动数分钟后侧栏仍显示全部入口；点击一次插件菜单后才回放。
- 底部观察器的 effect 只依赖 `[form]`，flush 闭包却捕获首次渲染的 `hidden`；之后配置变化会被旧数组覆盖。
- 回放遍历整份面板快照、4s 巡检重复调用 `setPinned`，还会把用户通过官方菜单取消固定的面板强行钉回。

### 修复

- **语言**：按官方 `(namespace, locale, flatDictionary)` 逐语言注册；中英键集合新增单测保持一致。
- **启动恢复**：回放改用 `owned` 集合，只收起/还原插件自己的条目；空面板快照、配置晚就绪、sidebar 槽位晚到、`hooks.panels` / `entryPins` store 重建均有退避、订阅重挂、DOM 签名观察与 4s 兜底。观察器改为比较按钮身份签名而非只数数量。
- **原生协同（rc.4）**：检测到官方 `entry-customization` 时，官方未固定行排在前面并由官方渲染打开/固定；插件不再重复绘制这些行，只列实际仍在侧栏的面板、底部按钮和批量动作。插件入口 `order: 1000`。
- **原生恢复不反弹**：订阅官方 `entryPins`。同一 store 上用户把插件收起的条目钉回时，交出所有权、把 `panel:<id>` 从配置移除；写配置失败也保持放回状态直到再次明确收起。只有 store 换成新对象（SidebarRoot 重建丢内存态）才按配置重放。
- **恢复语义**：「全部恢复」现在也重新固定通过原生菜单取消固定的面板并释放底部隐藏；单条「显示到边栏」不再只依赖上层回调。
- **打开语义**：点已收起行的名称只打开面板，不再顺手改固定状态或触发配置写入；只有右侧动作按钮改变布局。
- **footer**：`applyFooterHidden` 区分「槽未挂载」与「已挂载但为空」；watcher 每次 flush 从最新 form 取值，容器替换会 1.5s 心跳重挂，清理会取消已排队任务。
- **键校验**：`footer:` 只接受 `0` 或非零开头的十进制非负整数；`footer:`、`footer:01`、负数、小数、越界、空 `panel:` 与未知前缀只计入失效项，不再误藏真实按钮。`hidden` 读取时去重并忽略非字符串。`panel:plugins` 永不进入已收起展示。
- **错误与状态**：写入失败在搜索框下方（滚动区外）显示 `role=alert`，原状态保持不变；按钮读取中禁用并显示「正在读取设置…」；成功操作经 `role=status` live region 播报，切换后焦点移到同名新动作，全部恢复/清理回到搜索框。
- **失效清理**：新增「清理失效项」只删孤儿键，保留有效面板与底部选择；「全部恢复」保持全清语义。
- **文案**：无隐藏且无底部收起时才提示空态，措辞改为实际按钮名；仅隐藏 footer 时不再出现相反提示；footer 说明独立成行。

### 优化 / 简化

- 回放先读官方 `entryPins` 快照，状态一致不调用写入口。基准（30 个面板、10 个隐藏、20,000 轮回放）：旧算法等价复刻触发 600,000 次 `setPinned` 调用，新实现首轮 10 次、稳态 0 次；多次运行耗时约 97–101ms 对 114–115ms（仅作量级参考）。
- 删除自制 `max-height`/`ResizeObserver` 抢跑：交还 DSH 官方浮层翻转与滚动；搜索框的 Home/End/左右键不再被官方菜单截走，Esc 仍交宿主关闭。
- 行与动作命中高度提升到 32px/28px，正文与提示提升到 12px/11px；动作、导航行与恢复按钮补 `role=menuitem`、`aria-current`、命名 `aria-label`；纯装饰圆点 `aria-hidden`。
- CSS 改用 rc.4 实际提供的 `--dsw-alias-border-l2`、`--dsw-alias-brand-primary` 等 token（保留兼容 fallback）。

### 测试与发布

- 新增 `npm test`（Node 内置测试运行器，无新增运行时依赖）、`npm run check`、`npm run benchmark`；当前 **37 项全通过**，覆盖真实 `apply(ctx)` 生命周期、并发 revision 写入、启动恢复、store 重建、原生恢复 4s+ 不反弹、原生/配置混合全部恢复、失效清理保活、footer 观察器重挂、焦点回退与真实等待的闭包刷新。
- 真实 Windows 桌面版 rc.4 通过宿主「解除卡顿」重建页面后复验：启动回放、中文化、原生行与增强区不再重复、原生固定 `音乐` 后配置移除且 5.2s 不反弹、再次重建仍保留、插件再次收起写回配置。测试前的 profile 配置已按备份逐字节还原。详细记录与未覆盖边界见 `docs/ITERATION-REPORT.md`。

## 0.1.3

**修复：重启后收纳仍然「慢一拍」——短暂全显示，几秒后才收起来。**

### 症状

重启 DSH 后打开侧边栏，被收起来的面板会先全部出现一段时间，过几秒（或随便点一下界面）才收进「更多」。看起来像「重启不生效、互动后才生效」。

### 原因一：空面板列表被当成回放成功

`applyPanelPins()` 遍历官方 `hooks.panels` 快照逐个调 `setPinned`。启动早期这份快照可能是空的（`sidebar` 的 `syncPanels()` 还没跑、或其它插件的 `panellist` 还没注册），此时循环一次都不执行，函数却照样 `return true`。

而 `sync()` 拿到 `true` 就把退避重试预算清零：

```js
applyPanelPins(face, hidden);
retry = 0;        // ← 不管有没有真的对完
return true;
```

于是一次空转就把「120ms 起、最多 12 次、约 5s」的重试额度全部作废，后面只能等 4s 一次的巡检 —— 正好是「几秒后才生效」的观感。

**改法**：`applyPanelPins()` 只在「确实枚举到了面板」时才算成功。配置里存在 `panel:` 键、却一个面板都没枚举到，就返回 `false`，让调用方继续退避重试；`sync()` 也只在真正对完时清零 `retry`。

```js
let touched = 0;
for (const panel of snapshot) { ... touched += 1; ... }
if (wanted && touched === 0) return false;   // 列表还没就位
```

### 原因二：主面板列表没有 DOM 兜底

`slots.subscribe` 只在**注册表条目变化**时通知，覆盖不到「SidebarRoot 重渲染、面板按钮被换成另一批节点」这一类重建。官方 pin store 是内存态，重渲染后可能整体丢失而没有任何槽位事件 —— 底部工具区早就有 `MutationObserver`，主面板列表此前没有。

**改法**：给主面板列表补一个 `MutationObserver`，**只在面板按钮数量变化时**才跑一次 `sync()`。定位不写死 hash 类名，而是找「按钮里确实含 `*_panelGlyph` 的 `nav`」，避免命中其它带 `aria-label` 的 `nav` 空转。

### 行为变化

- 重启后收纳在 2s 内完成（实测冷启动 2000ms 时侧边栏已只剩「插件 / 更多」）。
- 备用兜底仍在：退避重试、槽位/form/panels 订阅、4s 巡检、`visibilitychange`。
- 配置格式、槽位 id、`hidden` 语义全部不变，`footer:<index>` 历史值继续有效。

### 验证

| 手段 | 结果 |
| --- | --- |
| `node --check lib/client.js` | 通过 |
| 假时钟启动时序仿真（7 个场景） | 6 通过；第 7 项是仿真桩自身限制（拿不到 form 的极端构造），非插件缺陷 |
| 真实 DSH 冷启动 A/B（隔离 profile + 3 个探针面板） | 修复前 2000ms 时面板仍可见、3000ms 才收起；修复后 2000ms 已收起 |

## 0.1.2

**修复：底部工具区（「底部工具区」分组）收不起来、重启后收纳全部失效。**


### 症状

- 「更多」菜单里的「底部工具区」分组要么整组不出现，要么只有一行、名字还是
  `今日¥4.943856M tokens余额¥54…` 这种几条文案粘在一起的乱码；点「收进「更多」」
  没有任何反应。
- 重启 DSH 后，之前收起来的侧边栏面板全都又冒出来；再点一次「收起」才恢复。
  也就是「重启不生效，操作后才生效」。

### 原因一：footer 容器选错了一层

`sidebar.footer.action` 是 list 槽位，但官方 `renderSlot()` 会先套一层
`<div data-slot="sidebar.footer.action" style="display: contents">`，真正的条目是这层
**包裹层**的子节点。v0.1.1 用的是探针的 `parentElement`：

```js
const probe = document.querySelector("[data-dso-probe]");
const container = probe && probe.parentElement; // ← 就是那层 display:contents
```

而它 `children` 里只有探针自己，兄弟数组长度为 0，于是「一个也藏不掉」；
`readFooterItems()` 同样枚举到 0 条，菜单分组因此不显示。

v0.1.2 新增 `footerItemNodes()`：从 `[data-slot="sidebar.footer.action"]` 出发，遇到
`display: contents` 的包裹层就下钻（深度上限 4），把真实条目按渲染顺序收集起来。
菜单枚举、启动恢复、写入后应用三处共用同一个函数，`footer:<index>` 的语义不再分叉。

容器定位也换掉了 CSS module 的 hash 类名（`wtg9ga_` / `hHd-Xa_` 每次构建都会变），
改用官方稳定的 `data-slot` 标记。

### 原因二：`innerText` 在 `display: none` 上退化成 `textContent`

底部条目是多行堆叠（用量 / 余额 / 时段）。节点一旦被我们藏起来，读 `innerText`
拿到的就是 `textContent`，几行粘成一行。v0.1.2 的 `visibleTextOf()` 在读取前临时
把 `display` 还原、读完立刻改回去，再按行用空格拼接后截断：

```text
修复前：今日¥4.943856M tokens余额¥54…
修复后：今日 ¥5.0509 58.8M tokens …
```

### 原因三：启动恢复只跑一次，错过了就永久错过

官方 `createPanelPins()` 每次都新建 `unpinned: NO_PANELS` 的**纯内存**存储，
sidebar 条目重建一次，回放进去的 pin 就全丢。而 v0.1.1 的 `sync()` 在
`snap.status !== "ready"` 或 `grabSidebarControls()` 失败时直接 `return`，
之后能不能补上全靠是否恰好有一次通知 —— 表现就是「重启后全显示」。

v0.1.2 把恢复改成多重兜底：

| 兜底 | 作用 |
| --- | --- |
| 退避重试（120ms 起，最多 12 次约 5s） | 槽位 / 配置还没就位时自动补跑 |
| 订阅 `sidebar`、`sidebar.panellist`、`form` | 任一变化立即重放 |
| 订阅 `hooks.panels` | 其它插件后注册面板时重放 |
| 4s 低频巡检 | pin store 被官方重建、通知整段丢失时兜底 |
| `visibilitychange` | Electron 挂起标签页后回前台补跑 |
| 写入成功后立刻 `applyFooterHidden` | 不必等 `form.subscribe` 的下一轮 |

### 行为变化

- 底部条目名字不再粘连，能区分不同条目。
- 「底部工具区」分组在有条目时稳定出现。
- 重启后无需手动点一次。
- 卸载/禁用插件时，`restoreFooterHidden()` 会按 `data-dso-hid` 标记全文档还原，
  不再依赖组件 ref。

配置格式、槽位 id、`cordis.patch.yml` 里的 `config.hidden` 全部不变，
`footer:<index>` 的历史值继续有效。

## 0.1.1

**修复：部分机器上偶发启动失败（弹「DeepSeek Harness 无法使用」）。**

崩溃日志形如：

```text
Error: web boot: 1 entry did not activate
dsh-sidebar-overflow: loading
```

### 原因

宿主的 boot 检查会遍历 loader 条目并读取 `fiber.state`，只要有一个不是 `active`
就抛错并中止整个 UI 挂载。而 cordis 里 `inject` 数组**全是必需依赖**——其中任一
服务被重新 `provide`（分配新 `uid`）都会让纤维先 `unload` 再 `reload`，这段时间
状态就是 `UNLOADING` / `LOADING`。

v0.1.0 声明的是：

```js
const inject = ["slots", "locale", "configForms"];
```

其中 `slots` 稳定，另两个不是：

- `dsh-client-locale` 自己注入 `remote` + `configForms`
- `configForms` 的宿主 `dsh-client-ui-settings` 注入 `remote` + `remote.settings`
- `remote` 在 `loader.await()` 结算**之后**才 `connection.start()`，首次
  `onConnected` 时发 `connection/reset`，`ui-settings` 收到后 `mirror.load()`

也就是说，**首次连接成功必然晚于 boot 检查点**。两者谁先谁后决定这次启动崩不崩，
这就是它表现为偶发（同一 profile 上一次崩、下一次正常）的原因。

### 改动

只硬注入 `slots`，把依赖晚到服务的部分下沉到子纤维：

```js
const inject = ["slots"];

ctx.inject(["locale", "configForms"], (sub) => {
  // 字典注册、configForms 取用、pin 恢复、两处槽位注册
});
```

子纤维不在 loader 的条目表里，它内部的加载/卸载不参与 boot 检查。功能、配置格式、
槽位 id 全部不变，`cordis.patch.yml` 里的 `config.hidden` 原样沿用。

### 验证

用本机 cordis 4.0.5 跑对照实验，对每个微任务采样一次主条目状态：

```text
mode A（易抖服务写进主 inject）  sampled = ACTIVE,UNLOADING,LOADING
mode B（易抖服务放子纤维）        sampled = ACTIVE
```

## 0.1.0

首次发布。
