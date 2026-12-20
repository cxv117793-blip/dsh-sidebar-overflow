# dsh-sidebar-overflow v0.2.0 后续优化验证报告

- 日期：2026-12-20
- 基线：v0.1.4（已包含三轮迭代）
- 结果：v0.2.0
- 环境：Windows 桌面版 DSH 0.3.0-rc.4，Node v24.11.1
- 兼容性：配置格式、槽位 id、历史 `panel:*` / `footer:*` 键不变

## 本轮目标与完成度

| 方向 | 状态 | 交付 |
|---|---|---|
| 原生取消固定也持久化 | 已完成 | 原生 unpin → owned + `nativeClaimed` → 队列写 `hidden`；原生 pin → 移除 key；store 重建仍回放 |
| 原生写入失败可见、自动重试、手动重试 | 已完成 | 保留 pending、400ms 指数退避上限 5s、菜单顶部未保存计数、立即重试、live region |
| 真实键盘与焦点 E2E | 已完成 | 修正不可聚焦候选误判；实机验证 Home/End/文本、Esc、Enter、Tab、切换后焦点和键盘激活 |
| 拆分恢复动作 | 已完成 | 「仅恢复插件收起项」vs「全部恢复」 |
| 原生模式搜索语义 | 已完成 | 占位/ARIA 改为只搜索仍在侧栏的面板 |
| CI / 发布门禁 | 已完成 | GitHub Actions + `npm run release:check` |
| footer 按序号默认关闭/稳定指纹迁移 | 本轮未翻默认 | 属破坏性产品/配置迁移，保留 0.1.4 的加固与文档限制，避免静默改变现有用户隐藏行为 |
| 将 1700+ 行 client 拆包 | 本轮未做 | 单文件热替换和无构建发布仍具价值；新增状态协调器已集中，后续可单独开重构批次 |

## 实现要点

### 1. 原生双向持久化

- `createPinReconciler` 新增 `nativeClaimed`、`nativeAdopted(id)`、`cancelNative(id)`、`restoreOwned()`。
- 插件自己调用 `setPinned(false)` 前先登记 `owned`，所以同步触发的 store 订阅能区分“插件收起”和“用户原生取消固定”。
- 同一 store 上新 unpinned 的 id 被接管；原生 pin 回来时移出 owned 并进入 `nativeReleased`。同一 id 快速反复切换时最新意图覆盖旧意图。

### 2. Durable native write coordinator

- `pendingNative: Map<id, wantHidden>` 按 id 合并；`drainNativePersistence()` 从 pending 起始终串行写入，成功后才清除满足的项。
- 失败保留队列并指数退避；自动重试受 `stopped` 控制，不产生卸载后的写入。
- `nativeSync.store` 为共享快照 store，菜单用 `useSnapshot` 订阅；失败在搜索框下方显示未保存数量与「立即重试」。
- 菜单写入带 `reconcileOptions`：只取消本次真正改变了成员关系的 pending id；footer-only 写入不会误伤原生面板接管。`{all:true}` 和 `{ids:ownedIdsAtClick}` 覆盖批量恢复语义。
- 原生恢复配置回写失败期间，`nativeReleased`/`nativeClaimed` 让巡检持续尊重用户运行期选择；配置恢复可写后自动或手动落盘。

### 3. 焦点与键盘

- 问题根因：旧回退选到带同名文本但不可聚焦的节点，`focus()` 未改变 `document.activeElement`，代码却把它当作成功。
- 修复：候选按说明长度排序，排除插件菜单内部节点，逐个 `focus()` 后核对 `document.activeElement`；有限重试 `[0,60,150,300,500]ms`，确认成功后仅 120ms 校正一次。
- 单测覆盖“先遇到不可聚焦候选、最后选到官方固定按钮”。

### 4. 热重载健壮性（实机发现并修复）

实机遇到页面未完全重建但模块已替换：旧 locale 单例仍占同名 namespace，官方 `register` 对 duplicate 抛错，直接中止子纤维后续 effect，表现为新 key 显示 `searchPinned`/`nativeHint` 原文且启动回放失效。

- `registerDictionaries` 改为逐语言 `try/catch`，重复语言记录一次警告后继续注册其它语言。
- `t()` 在已知 zh/en 时优先使用本地扁平字典；未知语言继续走官方 bind。
- 实机验证：修改后重建，中文正常、10 个隐藏项恢复；禁用/卸载仍释放本实例成功注册的语言 disposer。

## 自动化验证

`npm test`：**50/50 通过**。

新增重点用例：

- 原生 unpin 接管后视为 desired hidden，新 store 重建仍回放；
- 原生 pin/unpin 同一 id 反向切换只保留最新所有权；
- 原生 unpin 自动序列化 `panel:market`，插件卸载还原 owned；
- 原生 restore 写入失败运行时保护、400ms 自动重试成功；
- 只读持续失败多轮退避、保留 pending、运行期不反弹、恢复 writable 后手动重试成功；
- UI 明确覆盖取消 pending；不再误取消时保留；footer-only 写入与 pending 原生接管合并落盘；
- 原生 pin→unpin 在落盘前合并为最后意图；
- 原生模式去重、恢复拆分、footer 有效键保留、可聚焦候选选择、locale duplicate 容错。

`npm run check`、`npm run benchmark`、`npm run release:check` 均纳入最终验收；`npm run release:check` 核对版本、CHANGELOG、README badge、manifest、10 个 packed 文件白名单及开发文件不泄漏。

## 真实 DSH 0.3.0-rc.4 实机验证

1. **原生取消固定持久化**：先通过原生「更多」固定音乐（配置自动移除 `panel:music`），再点侧栏行内「从侧边栏取消固定音乐」。无需打开插件菜单，侧栏立即只剩「插件 / 更多」，profile 自动追加 `panel:music`。重建渲染页面后仍保持隐藏。
2. **原生恢复不反弹**：原生固定音乐后配置移除、侧栏出现音乐；等待超过 4s 巡检仍保持可见。再次收起/恢复循环一致。
3. **真实文本输入**：键盘聚焦搜索框，输入 `music` 后只剩「留在侧边栏 · 1」及音乐动作；按 Home 后输入 X 得到 `Xmusic`，按 End 后输入 Y 得到 `XmusicY`，证明 Home/End 只移动光标而未跳菜单。
4. **Esc / Enter**：Esc 关闭官方菜单并把焦点还给「更多」；Enter 从「更多」键盘打开菜单，搜索框自动获焦。
5. **Tab 与焦点交接**：Tab 可聚焦插件动作与官方菜单项。用插件「把音乐收进更多」后，无障碍树实际报告 `MenuItem focused "将音乐固定到侧边栏"`；紧接着按 Enter，菜单关闭、音乐恢复可见、焦点回「更多」。此前“只报告窗口焦点”的缺口已关闭。
6. **测试痕迹清理**：所有操作后把测试前备份的原始 profile 配置写回，SHA-256 前后一致（`844DE853…CA33DAEB`）；备份保存在系统临时目录，未写入仓库。

## 仍未覆盖 / 后续

- 真实 Electron 中强制制造配置写失败未直接操作；失败、自动重试、只读多轮退避、手动重试由与 `apply` 同构的集成测试精确覆盖。实机只验证正常写入及重建。
- 仅实测宽栏、深色、中文；56px rail、浅色、其它 DSH 语言需后续视觉验收。
- footer 仍按位置存储，本轮没有改默认或迁移格式；建议未来单独设计版本化配置再实施。
- GitHub Actions 文件已提供但未推送，无法在本机声称远端 CI 已执行；本地等价的 check/test/benchmark/release:check 全部执行。
