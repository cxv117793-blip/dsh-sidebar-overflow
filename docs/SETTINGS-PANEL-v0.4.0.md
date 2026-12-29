# v0.4.0 设置页配置面板实现与验证

日期：2026-12-29  
目标宿主：DSH 0.4.0-rc.1 桌面版

## 交付

- 在官方 `settings.section` 槽位注册 `id: dsh-sidebar-overflow`、`order: 70`、`label: 侧边栏收纳` 的独立设置分区。
- 设置页与「更多」菜单共用 `ConfigFormController`、`pin reconciler`、`nativeSync` 待保存队列、footer 隐藏逻辑和 8 语言字典。
- 面板从官方 `hooks.panels` / `hooks.entryPins` 读取当前可配置面板与真实固定状态，排除永远锁定的 `plugins`，展示已收纳、留在侧边栏、底部工具区三组。
- 搜索框同时过滤面板名称/id 与底部条目名称；每行可直接切换，恢复按钮保留「仅恢复插件收起项 / 全部恢复 / 清理失效项」。
- 设置页使用 `region`、普通 `button` 和可见的 `role=status` 成功提示，不复用菜单的 `menuitem` 语义；面板名称在设置页只作标签，不负责打开面板。
- 新增 8 种语言的设置说明与空面板提示；新增真实 DSH 截图 `docs/settings-v040.png`。

## 共用写入路径

设置页的切换直接走原有 `OverflowMenu` 的 `apply()`：

1. 用 `enqueueWrite` 串行读取最新 form 快照并写入完整 `hidden`。
2. 写成功后调用 `nativeSync.reconcile`，取消本次触及的待保存原生操作。
3. `pins.apply` 更新官方 `setPinned`，footer 立即按稳定条目键隐藏/恢复。
4. 任一处入口收到同一个 form 的订阅通知后重绘，所以设置页、菜单、侧栏不会各自维护第二份状态。

## 验证记录

- `npm test`：70 项通过。
  - 设置页显示完整官方列表与真实 pin 状态、排除锁定 plugins、无 menu 角色。
  - 设置页点击切换写入同一 form，调用 pin reconciler，并显示可见状态。
  - 官方面板列表为空时显示设置页专用空态，不误用菜单的「还没有收起面板」提示。
  - 真实 `apply()` 注册 `settings.section`，与菜单/footer 共享 form 与 pins。
  - 客户端 manifest 只注入实际使用的 locale/slots 运行时包。
- `npm run check`、`npm run benchmark`、`npm run release:check` 通过。
- 真实 DSH 0.4.0-rc.1 桌面窗口：
  - `Ctrl+,` 打开设置，左侧出现「侧边栏收纳」。
  - 面板显示 9 个已收纳面板、1 个底部工具区条目、恢复按钮与中文说明，搜索框自动获焦。
  - 点击「把音乐显示到侧边栏」：顶部显示「已把音乐放回侧边栏」，音乐出现在侧栏，配置立即移除 `panel:music`，计数从 9 变 8 并出现「留在侧边栏」分组。
  - 点击「把音乐收进更多」：顶部显示已收进，计数恢复 9，配置重新写入 `panel:music`。
  - 测试后 profile 配置已按备份还原，SHA-256 完全一致。

## 说明

本次实机通过宿主热更新加载新客户端代码；清理后的 manifest 声明按 DSH 0.4.0-rc.1 实际安装包核对，未额外强制重启正在承载会话的应用。设置页的底部工具区列表仍依赖官方 footer 槽位挂载；拿不到条目时面板列表照常工作。
