# dsh-sidebar-overflow v0.3.0 优化与验证报告

- 日期：2026-12-27
- 基线：v0.2.0（提交 `8ff707f`）
- 结果：v0.3.0
- 环境：Windows 桌面版 DSH **0.4.0-rc.1**（安装包 `app.asar` 源码对照），Node v24.11.1
- 兼容性：配置格式不变；`panel:<id>` 与旧 `footer:<index>` 继续有效，新写入的底部键为 `footer-entry:<entryId>`

## 一、为什么本轮先做兼容核对

本机 DSH 已从 0.3.0-rc.4 升级到 **0.4.0-rc.1**，而 v0.2.0 只在 0.3.0-rc.4 上做过实机验证；desktop profile 通过 junction 直接加载本仓库。为避免正式版在 0.4.0-rc.1 上静默失效，先从 `app.asar` 提取并逐项核对了侧边栏相关包：

| 扩展点 | v0.2.0 假设 | DSH 0.4.0-rc.1 实际 | 处理 |
|---|---|---|---|
| 原生 `entry-customization` | 注册在 `sidebar.panellist.actions`，id 为 `entry-customization` | 拆到独立包 `@deepseek-ai/dsh-client-ui-entry-customization`，id 与 `order` 不变，仍注册到同一槽位；末尾附带「浏览插件 / 创建插件」两个动作 | 检测逻辑不变；补独立包形态的回归用例 |
| 菜单 `entries` | 可能含 `plugins` | `SidebarRoot` 明确 `filter(id !== "plugins")`，官方契约注明 "Plugins is never listed" | 增强区不再出现锁定行；残留 `panel:plugins` 仍判失效可清理 |
| `setPinned` / `hooks.panels` / `hooks.entryPins` | 同一闭包、内存 store | 一致；`panelPins` 在插件 `apply` 时创建一次，store 稳定 | 无需改动 |
| `configForms.whileServed` / `mutate(ops, revision)` | 存在 | 存在且签名一致 | 无需改动 |
| `locale.register` / `bind` | 逐语言 `(ns, lang, flatDict)` | 支持单语言与多语言两种重载；`locale.getSnapshot()` 为公开接口，`.snapshot` 为 TS `private` 字段 | `t()` 优先 `getSnapshot()`，回退 `.snapshot` |
| 官方语言 | zh / en | 8 种：zh、en、ja、es、fr、de、ru、pt（fallback 到 en） | 补齐 6 种语言字典与 `locale/*.json` 元数据 |
| `sidebar.footer.action` | 按钮无 id，只能按渲染序号 | list 槽位每个条目包在 `[data-slot-item]`（`display:contents`）里，顺序 = `entriesOfSlot` 按 `order` 稳定排序；组件返回 null 时包裹层仍在 | 新增稳定键 `footer-entry:<entryId>`，旧序号键保留兼容 |

## 二、本轮改动

### 1. 底部工具区稳定 id

- 新增 `footerSlotEntryIds(slots)`：读取 `entriesOfSlot("sidebar.footer.action")`，按 `options.order` 稳定排序后返回条目 id 列表（与渲染器 `ListOutlet` 的排序规则一致）。
- `footerItems(container, entryIds)`：按 `[data-slot-item]` 包裹层顺序把叶子按钮映射回条目 id；条件性返回 null 的条目只占包裹层、不产生叶子，因此不会打乱后续序号。
- `applyFooterHidden(hidden, entryIds)`：同时识别 `footer:<index>` 与 `footer-entry:<id>`；拿不到注册表或旧宿主没有包裹层时退回旧序号行为。
- 菜单切换：优先写入 `footer-entry:<id>`，同时移除该项的旧 `footer:<index>`；恢复时两种键都移除。
- 失效判定、`清理失效项`、`仅恢复插件收起项` 均支持两种键；未知 `footer-entry:` 只在槽位已挂载且注册表可读时判为失效。

### 2. 修复卸载时订阅泄漏

`refreshPanelsSubscription()` 注册的 `offPanels` 之前没有在 restore-pins effect 的 cleanup 中调用，旧 panels store 会一直持有闭包。现在与 `offEntryPins` 一并释放，并新增用例断言停用后两个 store 的监听数都归零。

### 3. 本地翻译兜底真正接入

v0.2.0 报告中提到的「热替换后本地字典兜底」所依赖的 `apply()` 内 `t()` 实际从未传给菜单（菜单只拿到宿主渲染器的 `props.t`），属于死代码。现在通过 `overflow.t` 注入并在 `OverflowMenu` 中优先使用，宿主 `props.t` 仅作回退；同时 `t()` 优先读取公开的 `locale.getSnapshot()`。

### 4. 8 种官方语言

补齐 `ja` / `es` / `fr` / `de` / `ru` / `pt` 的 31 个菜单键，并在 `locale/` 增加对应 `meta` 文件；测试校验 8 种语言的键集合、非空字符串与 `{name}` / `{n}` 占位符完全一致。

## 三、自动化验证

- `npm test`：**64 / 64 通过**（v0.2.0 为 50 项，新增 14 项）。
- `npm run check`：通过。
- `npm run benchmark`：30 面板 / 隐藏 10 / 20,000 轮回放，首轮写入 10 次、稳态 0 次；旧算法等价复刻 600,000 次。
- `npm run release:check`：通过；打包白名单扩到 16 个文件（含 8 个 locale 文件），开发文件不泄漏。

新增用例覆盖：

1. footer 条目映射与跳过空条目、无注册表时退回序号；
2. `footer-entry:` 稳定键与旧序号键共存、切换迁移、隐藏/恢复；
3. 稳定键的失效判定、清理与恢复归属；
4. `footerSlotEntryIds` 按 `order` 稳定排序与异常兜底；
5. 菜单优先使用 `overflow.t` 本地翻译；
6. 8 语言键集合与占位符一致；
7. 卸载释放 panels / entryPins 两个订阅；
8. 注入翻译跟随 `getSnapshot()` 及 `.snapshot` 回退；
9. 注入的 `footerEntryIds` 按渲染顺序返回；
10. 0.4.0-rc.1 无 `plugins` 的 entries 渲染与独立包 `entry-customization` 检测。

## 四、验证边界与后续

- 本轮**未重启**正在承载当前会话的桌面应用，也未修改 `dsh-unlag` 的「Agent 可以自己刷新」开关（调用 `unlag_refresh` 返回需先开启），因此没有做 0.4.0-rc.1 的实机界面复验；兼容性结论来自安装包源码对照 + 与官方结构同构的测试桩。新客户端代码将在下一次页面重建或应用重启后生效。
- 截图仍是 v0.2.0 在 0.3.0-rc.4 上的实机画面，布局与 v0.3.0 一致，仅底部提示文案与新增语言未重拍。
- 旧 `footer:<index>` 配置不会在启动时自动改写，而是在用户下次切换该项时迁移为 `footer-entry:<id>`；避免启动时额外写配置。
