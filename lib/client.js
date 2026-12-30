/**
 * dsh-sidebar-overflow — 浏览器半边
 *
 * 做的事：把 DSH 左侧侧边栏的按钮按用户选择「收进更多」。
 *
 * 为什么能成立（全部走官方机制，不碰 DOM 结构）：
 *   1. 左侧「更多」按钮由官方 sidebar shell 渲染，出现条件是
 *      `hasEntryActions` —— 即 `sidebar.panellist.actions` 槽位上至少有一条注册。
 *      我们注册一条进去，官方按钮就出现，且菜单内容由我们渲染。
 *   2. 官方 shell 用 `panels.filter(({ id }) => id === "plugins" || !unpinned.includes(id))`
 *      决定主列表显示谁，`unpinned` 来自 `createPanelPins()` 的内存 store。
 *      这个 store 的写入口 `setPinned(id, pinned)` 由 sidebar 插件通过
 *      `injectProps()` 下发，我们在 `apply()` 里从
 *      `ctx.slots.entriesOfSlot("sidebar")[0].inject()` 取到同一份闭包，
 *      所以启动时、不需要打开菜单就能恢复收纳状态。
 *   3. 官方 store 是内存态（刷新即还原），持久化由本插件自己的 Host Config
 *      （`hidden: string[]`，全部 .volatile()，由 configForms 实时读写）承担。
 *
 * 底部工具区（`sidebar.footer.action`）没有对应的官方 pin 机制，
 * 只能按 DOM 兄弟节点的顺序做 best-effort 隐藏；匹配不到就静默跳过，不影响主功能。
 */

window.__ModuleLoader__.load({
	id: "dsh-sidebar-overflow",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const { jsx, jsxs } = require("react/jsx-runtime");
		const react = require("react");

		// ── 身份 ─────────────────────────────────────────────────────────
		// NS 必须等于 cordis.patch.yml 里那一行的 id：Host 的 settings 服务按
		// 「profile 条目 id」把 Config 里 .volatile() 的字段聚成命名空间。
		const NS = "dsh-sidebar-overflow";
		const MENU_SLOT = "sidebar.panellist.actions";
		const FOOTER_SLOT = "sidebar.footer.action";
		const PANEL_SLOT = "sidebar.panellist";
		// 永远不能被收纳的面板（官方 setPinned 里也有同样的硬保护）。
		const ALWAYS_PINNED = "plugins";

		const inject = ["slots"];

		// ── 文案 ─────────────────────────────────────────────────────────
		const zh = {
			title: "侧边栏收纳",
			settingsDescription: "选择哪些面板留在左侧栏，或收进「更多」。更改会立即保存到当前配置。",
			settingsEmpty: "没有可配置的侧边栏面板。",
			search: "搜索面板…",
			searchPinned: "搜索仍在侧边栏的面板…",
			hiddenGroup: "已收进「更多」",
			hiddenGeneric: "已隐藏",
			shownGroup: "留在侧边栏",
			empty: "没有匹配的面板",
			noHidden: "还没有收起的面板。点右侧「收进更多」把不常用的面板放进来。",
			show: "显示到侧边栏",
			hide: "收进「更多」",
			showNamed: "把「{name}」显示到侧边栏",
			hideNamed: "把「{name}」收进「更多」",
			restoreAll: "全部恢复",
			restoreOwned: "仅恢复插件收起项",
			cleanupStale: "清理失效项",
			footerGroup: "底部工具区",
			footerHint: "底部按钮优先按条目 id 记忆，插拔插件后不会错位；旧版宿主退回按顺序隐藏。",
			loading: "正在读取设置…",
			unavailable: "设置还不可写。",
			saveFailed: "保存失败，设置没有改动。请稍后重试。",
			staleHidden: "另有 {n} 个条目已失效或无法识别，可点「清理失效项」只移除它们。",
			nativeHint: "未固定到侧栏的入口由 DSH 自带列表管理，可在上方直接打开或固定。",
			nativeSaveFailed: "有 {n} 项原生菜单更改尚未保存，正在重试。",
			retrySave: "立即重试",
			nativeSaving: "正在保存 {n} 项原生菜单更改…",
			restoredStatus: "已把「{name}」放回侧边栏。",
			collectedStatus: "已把「{name}」收进「更多」。",
			restoredAllStatus: "已恢复全部侧边栏入口。",
			restoredOwnedStatus: "已恢复由本插件收起的入口；原生手动取消固定的项保持不变。",
			cleanedStatus: "已清理失效项，保留其它设置。",
			locked: "该面板不能收起。",
		};

		const en = {
			title: "Sidebar overflow",
			settingsDescription: "Choose which panels stay in the sidebar and which move into More. Changes are saved to the current profile immediately.",
			settingsEmpty: "No configurable sidebar panels were found.",
			search: "Search panels…",
			searchPinned: "Search panels still in the sidebar…",
			hiddenGroup: "Collected into More",
			hiddenGeneric: "Hidden",
			shownGroup: "In the sidebar",
			empty: "No matching panel",
			noHidden: "No panels collected yet. Use “Collect into More” on the right to move rarely used panels here.",
			show: "Show in sidebar",
			hide: "Collect into More",
			showNamed: "Show {name} in the sidebar",
			hideNamed: "Collect {name} into More",
			restoreAll: "Restore all",
			restoreOwned: "Restore plugin-collected only",
			cleanupStale: "Clean up stale entries",
			footerGroup: "Footer actions",
			footerHint: "Footer buttons are remembered by entry id, so installing plugins no longer shifts them; older hosts fall back to position.",
			loading: "Loading settings…",
			unavailable: "Settings are not writable.",
			saveFailed: "Could not save; nothing was changed. Please try again.",
			staleHidden: "{n} entr(y/ies) are stale or unrecognized. Use “Clean up stale entries” to remove only those.",
			nativeHint: "Unpinned entries are managed by DSH's built-in list above, where you can open or pin them directly.",
			nativeSaveFailed: "{n} native menu change(s) are not saved yet. Retrying automatically.",
			retrySave: "Retry now",
			nativeSaving: "Saving {n} native menu change(s)…",
			restoredStatus: "Restored {name} to the sidebar.",
			collectedStatus: "Collected {name} into More.",
			restoredAllStatus: "All sidebar entries were restored.",
			restoredOwnedStatus: "Restored entries collected by this plugin; native manual unpins were kept.",
			cleanedStatus: "Stale entries were removed; other settings were kept.",
			locked: "This panel cannot be collected.",
		};

		const ja = {
			title: "サイドバーの整理",
			settingsDescription: "どのパネルをサイドバーに残し、「その他」に収納するか選択します。変更は現在のプロファイル設定へすぐ保存されます。",
			settingsEmpty: "設定できるサイドバーパネルが見つかりません。",
			search: "パネルを検索…",
			searchPinned: "サイドバーに残っているパネルを検索…",
			hiddenGroup: "「その他」に収納済み",
			hiddenGeneric: "非表示",
			shownGroup: "サイドバーに表示中",
			empty: "一致するパネルはありません",
			noHidden: "まだ収納したパネルはありません。右の「その他に収納」から使わないパネルを追加できます。",
			show: "サイドバーに表示",
			hide: "「その他」に収納",
			showNamed: "「{name}」をサイドバーに表示",
			hideNamed: "「{name}」を「その他」に収納",
			restoreAll: "すべて復元",
			restoreOwned: "プラグインの収納分のみ復元",
			cleanupStale: "無効な項目を整理",
			footerGroup: "フッターのツール",
			footerHint: "フッターボタンは項目 ID で記憶されるため、プラグインの追加・削除で位置がずれません（古いホストでは順番にフォールバック）。",
			loading: "設定を読み込み中…",
			unavailable: "設定は書き込みできません。",
			saveFailed: "保存に失敗しました。設定は変更されていません。もう一度お試しください。",
			staleHidden: "他に {n} 件の無効または認識できない項目があります。「無効な項目を整理」でそれだけを削除できます。",
			nativeHint: "サイドバーに固定されていない項目は DSH 標準のリストで管理されます。上で直接開くか固定できます。",
			nativeSaveFailed: "{n} 件の標準メニューの変更が未保存です。再試行中…",
			retrySave: "今すぐ再試行",
			nativeSaving: "{n} 件の標準メニューの変更を保存中…",
			restoredStatus: "「{name}」をサイドバーに戻しました。",
			collectedStatus: "「{name}」を「その他」に収納しました。",
			restoredAllStatus: "すべてのサイドバー項目を復元しました。",
			restoredOwnedStatus: "このプラグインが収納した項目を復元しました。標準メニューで手動解除した項目はそのままです。",
			cleanedStatus: "無効な項目を削除し、その他の設定は保持しました。",
			locked: "このパネルは収納できません。",
		};

		const es = {
			title: "Organizar barra lateral",
			settingsDescription: "Elige qué paneles permanecen en la barra lateral y cuáles se guardan en «Más». Los cambios se guardan de inmediato en la configuración actual.",
			settingsEmpty: "No se encontraron paneles configurables en la barra lateral.",
			search: "Buscar paneles…",
			searchPinned: "Buscar paneles aún en la barra lateral…",
			hiddenGroup: "Guardados en «Más»",
			hiddenGeneric: "Ocultos",
			shownGroup: "En la barra lateral",
			empty: "No hay paneles coincidentes",
			noHidden: "Aún no hay paneles guardados. Usa «Guardar en Más» a la derecha para mover aquí los que no uses.",
			show: "Mostrar en la barra lateral",
			hide: "Guardar en «Más»",
			showNamed: "Mostrar {name} en la barra lateral",
			hideNamed: "Guardar {name} en Más",
			restoreAll: "Restaurar todo",
			restoreOwned: "Restaurar solo los del complemento",
			cleanupStale: "Limpiar entradas no válidas",
			footerGroup: "Acciones del pie",
			footerHint: "Los botones del pie se recuerdan por id de entrada, así que instalar plugins ya no los desplaza; los hosts antiguos usan la posición.",
			loading: "Cargando ajustes…",
			unavailable: "Los ajustes no se pueden modificar.",
			saveFailed: "No se pudo guardar; no se cambió nada. Inténtalo de nuevo.",
			staleHidden: "Hay {n} entrada(s) no válidas o desconocidas. Usa «Limpiar entradas no válidas» para quitar solo esas.",
			nativeHint: "Las entradas no fijadas las gestiona la lista nativa de DSH de arriba, donde puedes abrirlas o fijarlas.",
			nativeSaveFailed: "Hay {n} cambio(s) del menú nativo sin guardar. Reintentando automáticamente.",
			retrySave: "Reintentar ahora",
			nativeSaving: "Guardando {n} cambio(s) del menú nativo…",
			restoredStatus: "Se restauró {name} en la barra lateral.",
			collectedStatus: "Se guardó {name} en Más.",
			restoredAllStatus: "Se restauraron todas las entradas de la barra lateral.",
			restoredOwnedStatus: "Se restauraron las entradas guardadas por este complemento; los desanclados manuales nativos se mantuvieron.",
			cleanedStatus: "Se eliminaron las entradas no válidas; el resto de ajustes se conservó.",
			locked: "Este panel no se puede guardar.",
		};

		const fr = {
			title: "Organisation de la barre latérale",
			settingsDescription: "Choisissez les panneaux qui restent dans la barre latérale et ceux qui vont dans « Plus ». Les modifications sont enregistrées immédiatement dans la configuration actuelle.",
			settingsEmpty: "Aucun panneau de barre latérale configurable n’a été trouvé.",
			search: "Rechercher des panneaux…",
			searchPinned: "Rechercher les panneaux encore dans la barre latérale…",
			hiddenGroup: "Rangés dans « Plus »",
			hiddenGeneric: "Masqués",
			shownGroup: "Dans la barre latérale",
			empty: "Aucun panneau correspondant",
			noHidden: "Aucun panneau rangé pour l'instant. Utilisez « Ranger dans Plus » à droite pour déplacer ici ceux que vous n'utilisez pas.",
			show: "Afficher dans la barre latérale",
			hide: "Ranger dans « Plus »",
			showNamed: "Afficher {name} dans la barre latérale",
			hideNamed: "Ranger {name} dans Plus",
			restoreAll: "Tout restaurer",
			restoreOwned: "Restaurer seulement ceux du plugin",
			cleanupStale: "Nettoyer les entrées obsolètes",
			footerGroup: "Actions de pied de page",
			footerHint: "Les boutons de pied de page sont mémorisés par identifiant d'entrée ; installer un plugin ne les décale plus ; les hôtes plus anciens retombent sur la position.",
			loading: "Chargement des paramètres…",
			unavailable: "Les paramètres ne sont pas modifiables.",
			saveFailed: "Échec de l'enregistrement ; rien n'a été modifié. Veuillez réessayer.",
			staleHidden: "{n} entrée(s) obsolète(s) ou non reconnue(s). Utilisez « Nettoyer les entrées obsolètes » pour ne retirer que celles-ci.",
			nativeHint: "Les entrées non épinglées sont gérées par la liste native de DSH ci-dessus, où vous pouvez les ouvrir ou les épingler.",
			nativeSaveFailed: "{n} modification(s) du menu natif non enregistrée(s). Nouvelle tentative automatique.",
			retrySave: "Réessayer maintenant",
			nativeSaving: "Enregistrement de {n} modification(s) du menu natif…",
			restoredStatus: "{name} a été remis dans la barre latérale.",
			collectedStatus: "{name} a été rangé dans Plus.",
			restoredAllStatus: "Toutes les entrées de la barre latérale ont été restaurées.",
			restoredOwnedStatus: "Les entrées rangées par ce plugin ont été restaurées ; les désépinglages manuels natifs ont été conservés.",
			cleanedStatus: "Les entrées obsolètes ont été supprimées ; les autres réglages ont été conservés.",
			locked: "Ce panneau ne peut pas être rangé.",
		};

		const de = {
			title: "Seitenleiste aufräumen",
			settingsDescription: "Wähle aus, welche Panels in der Seitenleiste bleiben und welche in „Mehr“ wandern. Änderungen werden sofort in der aktuellen Konfiguration gespeichert.",
			settingsEmpty: "Keine konfigurierbaren Seitenleisten-Panels gefunden.",
			search: "Panels suchen…",
			searchPinned: "Panels suchen, die noch in der Seitenleiste sind…",
			hiddenGroup: "In „Mehr“ gesammelt",
			hiddenGeneric: "Ausgeblendet",
			shownGroup: "In der Seitenleiste",
			empty: "Keine passenden Panels",
			noHidden: "Noch keine Panels gesammelt. Klicke rechts auf „In Mehr sammeln“, um selten genutzte Panels hierher zu verschieben.",
			show: "In der Seitenleiste anzeigen",
			hide: "In „Mehr“ sammeln",
			showNamed: "{name} in der Seitenleiste anzeigen",
			hideNamed: "{name} in Mehr sammeln",
			restoreAll: "Alle wiederherstellen",
			restoreOwned: "Nur vom Plugin gesammelte wiederherstellen",
			cleanupStale: "Ungültige Einträge bereinigen",
			footerGroup: "Fußleisten-Aktionen",
			footerHint: "Fußleisten-Schaltflächen werden nach Eintrags-ID gemerkt; Plugin-Installationen verschieben sie nicht mehr; ältere Hosts fallen auf die Position zurück.",
			loading: "Einstellungen werden geladen…",
			unavailable: "Einstellungen sind nicht beschreibbar.",
			saveFailed: "Speichern fehlgeschlagen; nichts wurde geändert. Bitte versuche es erneut.",
			staleHidden: "{n} Eintrag/Einträge sind ungültig oder unbekannt. Mit „Ungültige Einträge bereinigen“ nur diese entfernen.",
			nativeHint: "Nicht angeheftete Einträge werden von der nativen DSH-Liste oben verwaltet; dort kannst du sie öffnen oder anheften.",
			nativeSaveFailed: "{n} native Menüänderung(en) sind noch nicht gespeichert. Automatischer Wiederholungsversuch.",
			retrySave: "Jetzt erneut versuchen",
			nativeSaving: "{n} native Menüänderung(en) werden gespeichert…",
			restoredStatus: "{name} wurde in die Seitenleiste zurückgesetzt.",
			collectedStatus: "{name} wurde in Mehr gesammelt.",
			restoredAllStatus: "Alle Seitenleisten-Einträge wurden wiederhergestellt.",
			restoredOwnedStatus: "Vom Plugin gesammelte Einträge wurden wiederhergestellt; manuelles natives Lösen der Anheftung blieb erhalten.",
			cleanedStatus: "Ungültige Einträge wurden entfernt; andere Einstellungen blieben erhalten.",
			locked: "Dieses Panel kann nicht gesammelt werden.",
		};

		const ru = {
			title: "Организация боковой панели",
			settingsDescription: "Выберите, какие панели остаются на боковой панели, а какие собираются в «Ещё». Изменения сразу сохраняются в текущей конфигурации.",
			settingsEmpty: "Настраиваемые панели боковой панели не найдены.",
			search: "Поиск панелей…",
			searchPinned: "Поиск панелей, оставшихся на боковой панели…",
			hiddenGroup: "Собрано в «Ещё»",
			hiddenGeneric: "Скрыто",
			shownGroup: "На боковой панели",
			empty: "Нет подходящих панелей",
			noHidden: "Пока нет собранных панелей. Нажмите «Собрать в Ещё» справа, чтобы перенести сюда редко используемые.",
			show: "Показать на боковой панели",
			hide: "Собрать в «Ещё»",
			showNamed: "Показать {name} на боковой панели",
			hideNamed: "Собрать {name} в Ещё",
			restoreAll: "Восстановить всё",
			restoreOwned: "Вернуть только собранное плагином",
			cleanupStale: "Очистить недействительные записи",
			footerGroup: "Кнопки нижней панели",
			footerHint: "Кнопки нижней панели запоминаются по id записи, поэтому установка плагинов больше не сдвигает их; старые хосты используют позицию.",
			loading: "Загрузка настроек…",
			unavailable: "Настройки недоступны для записи.",
			saveFailed: "Не удалось сохранить; ничего не изменено. Повторите попытку позже.",
			staleHidden: "Ещё {n} записей недействительны или не распознаны. Нажмите «Очистить недействительные записи», чтобы удалить только их.",
			nativeHint: "Незакреплённые записи управляются встроенным списком DSH выше: там их можно открыть или закрепить.",
			nativeSaveFailed: "{n} изменений встроенного меню ещё не сохранено. Повторная попытка выполняется автоматически.",
			retrySave: "Повторить сейчас",
			nativeSaving: "Сохранение изменений встроенного меню: {n}…",
			restoredStatus: "«{name}» возвращена на боковую панель.",
			collectedStatus: "«{name}» собрана в «Ещё».",
			restoredAllStatus: "Все записи боковой панели восстановлены.",
			restoredOwnedStatus: "Восстановлены записи, собранные этим плагином; ручные открепления во встроенном меню сохранены.",
			cleanedStatus: "Недействительные записи удалены; остальные настройки сохранены.",
			locked: "Эту панель нельзя собрать.",
		};

		const pt = {
			title: "Organizar barra lateral",
			settingsDescription: "Escolha quais painéis ficam na barra lateral e quais são guardados em «Mais». As alterações são salvas imediatamente na configuração atual.",
			settingsEmpty: "Nenhum painel configurável da barra lateral foi encontrado.",
			search: "Pesquisar painéis…",
			searchPinned: "Pesquisar painéis ainda na barra lateral…",
			hiddenGroup: "Guardados em «Mais»",
			hiddenGeneric: "Ocultos",
			shownGroup: "Na barra lateral",
			empty: "Nenhum painel correspondente",
			noHidden: "Ainda não há painéis guardados. Use «Guardar em Mais» à direita para mover para cá os que usa pouco.",
			show: "Mostrar na barra lateral",
			hide: "Guardar em «Mais»",
			showNamed: "Mostrar {name} na barra lateral",
			hideNamed: "Guardar {name} em Mais",
			restoreAll: "Restaurar tudo",
			restoreOwned: "Restaurar apenas os do plugin",
			cleanupStale: "Limpar entradas inválidas",
			footerGroup: "Ações do rodapé",
			footerHint: "Os botões do rodapé são lembrados pelo id da entrada, então instalar plugins não os desloca mais; hosts antigos usam a posição.",
			loading: "Carregando configurações…",
			unavailable: "As configurações não podem ser gravadas.",
			saveFailed: "Não foi possível salvar; nada foi alterado. Tente novamente.",
			staleHidden: "{n} entrada(s) inválida(s) ou não reconhecida(s). Use «Limpar entradas inválidas» para remover apenas essas.",
			nativeHint: "As entradas não fixadas são geridas pela lista nativa do DSH acima, onde podem ser abertas ou fixadas.",
			nativeSaveFailed: "{n} alteração(ões) do menu nativo ainda não foram salvas. A tentar novamente automaticamente.",
			retrySave: "Tentar novamente agora",
			nativeSaving: "Salvando {n} alteração(ões) do menu nativo…",
			restoredStatus: "{name} foi restaurado na barra lateral.",
			collectedStatus: "{name} foi guardado em Mais.",
			restoredAllStatus: "Todas as entradas da barra lateral foram restauradas.",
			restoredOwnedStatus: "Foram restauradas as entradas guardadas por este plugin; os desfixados manuais nativos foram mantidos.",
			cleanedStatus: "As entradas inválidas foram removidas; as restantes definições foram mantidas.",
			locked: "Este painel não pode ser guardado.",
		};

		const DICTIONARIES = { zh, en, ja, es, fr, de, ru, pt };

		const CSS_TAG = "dsh-sidebar-overflow/menu.css";
		const CSS = `
.dso-menu{display:flex;flex-direction:column;gap:2px;box-sizing:border-box;width:100%;min-width:min(248px,calc(100vw - 40px));max-width:340px;padding:2px 0}
.dso-menu--native::before{content:"";flex:none;height:.5px;margin:0 8px 4px;background:var(--dsw-alias-border-l2,rgba(128,128,128,.28))}
.dso-head{position:sticky;top:0;z-index:2;display:flex;flex-direction:column;gap:2px;background:var(--dsw-alias-menu-group-header-fill,var(--dsw-menu-surface-fill,transparent))}
.dso-search{display:flex;flex:none;align-items:center;padding:0 8px;border-bottom:.5px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28))}
.dso-search:focus-within{border-bottom-color:var(--dsw-alias-brand-primary,var(--dsw-alias-label-primary,currentColor));box-shadow:0 1.5px 0 0 var(--dsw-alias-brand-primary,var(--dsw-alias-label-primary,currentColor))}
.dso-search input{flex:1 1 auto;width:100%;min-width:0;box-sizing:border-box;border:0;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px;line-height:20px;padding:7px 0;outline:none}
.dso-search input::placeholder{color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.72))}
.dso-scroll{display:flex;flex-direction:column;gap:1px;padding:0}
.dso-group{display:flex;flex-direction:column;gap:1px}
.dso-scroll>.dso-group+.dso-group{position:relative;margin-top:6px;padding-top:6px}
.dso-scroll>.dso-group+.dso-group::before{content:"";position:absolute;top:0;left:8px;right:8px;height:.5px;background:var(--dsw-alias-border-l2,rgba(128,128,128,.28))}
.dso-hint{color:var(--dsw-alias-label-secondary,inherit);font-size:11px;font-weight:400}
.dso-groupTitle{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 2px;color:var(--dsw-alias-label-secondary,inherit);font-size:11px;line-height:16px;font-weight:500;letter-spacing:.01em}
.dso-count{color:var(--dsw-alias-label-secondary,inherit);font-weight:400;font-variant-numeric:tabular-nums}
.dso-titleActions{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:0 8px 4px}
.dso-restore,.dso-retry{flex:none;border:0;background:0 0;padding:3px 8px;min-height:26px;border-radius:var(--dsw-radius-sm,6px);font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;transition:background-color 120ms ease,color 120ms ease}
.dso-restore{color:var(--dsw-alias-label-secondary,inherit)}
.dso-retry{color:inherit}
.dso-titleActions .dso-restore:last-child{color:var(--dsw-alias-label-primary,inherit)}
.dso-restore:active,.dso-retry:active,.dso-act:active{background:var(--dsw-alias-interactive-bg-active,rgba(128,128,128,.2))}
.dso-restore:focus-visible,.dso-retry:focus-visible,.dso-act:focus-visible,.dso-rowMain:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-alias-brand-primary,var(--dsw-alias-label-primary,currentColor));outline-offset:1px}
.dso-row{display:flex;align-items:center;gap:6px;border-radius:var(--dsw-radius-sm,6px);min-height:34px;padding:0 4px 0 8px;transition:background-color 120ms ease}
.dso-row:focus-within{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
@media (hover:hover){
.dso-restore:hover,.dso-retry:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12));color:var(--dsw-alias-label-primary,inherit)}
.dso-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
.dso-act:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.16));color:var(--dsw-alias-label-primary,inherit)}
}
.dso-rowMain{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;min-height:34px;border:0;background:0 0;padding:0;font:inherit;color:var(--dsw-alias-label-primary,inherit);cursor:pointer;text-align:left;font-size:13px;line-height:20px}
.dso-rowMain:not(button){cursor:default}
.dso-rowMain span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dso-dot{width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-label-tertiary,rgba(128,128,128,.72));flex:none}
.dso-dot[data-active=true]{background:var(--dsw-alias-label-primary,currentColor)}
.dso-act{flex:none;border:0;background:0 0;color:var(--dsw-alias-label-secondary,inherit);cursor:pointer;font-size:12px;line-height:18px;min-height:28px;padding:4px 8px;border-radius:var(--dsw-radius-sm,6px);white-space:nowrap;transition:background-color 120ms ease,color 120ms ease}
.dso-act[disabled]{opacity:.4;cursor:not-allowed}
.dso-note{margin:0;padding:2px 8px 6px;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:17px}
.dso-note.dso-hint{padding:0 8px 6px;color:var(--dsw-alias-label-secondary,inherit);font-size:11px;line-height:16px}
.dso-note.dso-error{padding-left:6px;border-left:2px solid var(--dsw-alias-state-error-primary,#d33)}
.dso-persist{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 8px 4px;padding:2px 4px 2px 8px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-interactive-bg-hover-danger,rgba(211,51,51,.08));color:var(--dsw-alias-state-error-primary,#d33);font-size:12px;line-height:17px}
.dso-empty{margin:0;padding:6px 8px 10px;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:18px}
.dso-error{color:var(--dsw-alias-state-error-primary,#d33)}
.dso-srOnly{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dso-settings{display:flex;flex-direction:column;gap:16px;box-sizing:border-box;width:100%;max-width:760px;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px;line-height:20px}
.dso-settingsHeader{display:flex;flex-direction:column;gap:4px}
.dso-settingsHeader h2{margin:0;font-size:16px;font-weight:600;line-height:24px;color:var(--dsw-alias-label-primary,inherit)}
.dso-settingsHeader p{margin:0;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:18px}
.dso-settings .dso-head{position:static;background:transparent;gap:8px}
.dso-settings .dso-search{padding:0 12px;border:.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2,rgba(128,128,128,.28)));border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-3,transparent);box-shadow:none}
.dso-settings .dso-search:focus-within{border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary,currentColor));box-shadow:0 0 0 1px var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary,currentColor))}
.dso-settings .dso-search input{padding:8px 0;font-size:13px}
.dso-settings .dso-scroll{gap:12px}
.dso-settings .dso-scroll>.dso-group{gap:2px;padding:6px 8px 8px;border:.5px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-2,transparent)}
.dso-settings .dso-scroll>.dso-group+.dso-group{margin-top:0;padding-top:6px}
.dso-settings .dso-scroll>.dso-group+.dso-group::before{display:none}
.dso-settings .dso-groupTitle{padding:6px 8px 4px;color:var(--dsw-alias-label-primary,inherit);font-size:12px;line-height:18px;font-weight:600}
.dso-settings .dso-count{color:var(--dsw-alias-label-secondary,inherit);font-weight:400}
.dso-settings .dso-titleActions{justify-content:flex-end;gap:6px;padding:0 6px 6px}
.dso-settings .dso-restore{min-height:28px;padding:4px 10px;color:var(--dsw-alias-label-secondary,inherit);font-size:12px}
.dso-settings .dso-titleActions .dso-restore:last-child{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary,inherit));background:var(--dsw-alias-bg-layer-3,transparent);border:.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2,rgba(128,128,128,.28)))}
.dso-settings .dso-row{min-height:40px;padding:0 4px 0 10px}
.dso-settings .dso-rowMain{min-height:40px;font-size:13px}
.dso-settings .dso-act{min-height:30px;padding:5px 10px;border:.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2,rgba(128,128,128,.28)));border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-3,transparent);color:var(--dsw-alias-label-primary,inherit);font-size:12px}
.dso-settings .dso-act[data-dso-act=show]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,currentColor) 40%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary,inherit))}
.dso-settings .dso-note{padding:0 4px 4px;font-size:12px;line-height:18px}
.dso-settings .dso-note.dso-hint{padding:0 4px 4px;font-size:12px;line-height:18px}
.dso-settings .dso-note.dso-error{padding-left:10px}
.dso-settings .dso-persist{margin:0;padding:6px 8px 6px 10px}
.dso-settings .dso-empty{padding:12px;font-size:12px;line-height:18px}
.dso-settings .dso-settingsStatus{margin:0;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:18px}
@media (prefers-reduced-motion:reduce){.dso-menu,.dso-menu *{transition:none!important}}
`;

		// ── 配置读写 ─────────────────────────────────────────────────────
		// 服务是 ConfigFormController：getSnapshot() / subscribe(fn) / mutate(ops, revision)
		function useSnapshot(form) {
			const [tick, setTick] = react.useState(0);
			react.useEffect(() => {
				if (!form || typeof form.subscribe !== "function") return undefined;
				const off = form.subscribe(() => setTick((n) => n + 1));
				return typeof off === "function" ? off : undefined;
			}, [form]);
			return form && typeof form.getSnapshot === "function" ? form.getSnapshot() : undefined;
		}

		// 设置页没有「更多」菜单传进来的 entries，直接读同一份官方 sidebar hooks。
		// 面板注册表和 unpinned 都是响应式 store，所以设置页与菜单/行内图钉始终同源。
		function readSidebarRows(ctx) {
			const face = grabSidebarControls(ctx);
			const hooks = face && face.hooks;
			if (!hooks) return [];
			let panels;
			let unpinned;
			try {
				panels = hooks.panels && typeof hooks.panels.getSnapshot === "function" ? hooks.panels.getSnapshot() : undefined;
			} catch {
				panels = undefined;
			}
			try {
				unpinned =
					hooks.entryPins && typeof hooks.entryPins.getSnapshot === "function"
						? hooks.entryPins.getSnapshot()
						: undefined;
			} catch {
				unpinned = undefined;
			}
			if (!Array.isArray(panels)) return [];
			const hiddenPins = Array.isArray(unpinned) ? unpinned : [];
			const out = [];
			for (const panel of panels) {
				if (!panel || typeof panel.id !== "string" || panel.id === ALWAYS_PINNED) continue;
				out.push({
					id: panel.id,
					label: typeof panel.label === "string" && panel.label.length > 0 ? panel.label : panel.id,
					pinned: !hiddenPins.includes(panel.id),
					active: false,
				});
			}
			return out;
		}

		function useOfficialRows(ctx, enabled) {
			const [, setTick] = react.useState(0);
			react.useEffect(() => {
				if (!enabled) return undefined;
				const face = grabSidebarControls(ctx);
				const hooks = face && face.hooks;
				const stores = [hooks && hooks.panels, hooks && hooks.entryPins].filter(
					(store) => store && typeof store.subscribe === "function"
				);
				const offs = [];
				for (const store of stores) {
					try {
						const off = store.subscribe(() => setTick((n) => n + 1));
						if (typeof off === "function") offs.push(off);
					} catch {
						/* store 重建时由巡检/重新打开设置页恢复 */
					}
				}
				return () => {
					for (const off of offs) {
						try {
							off();
						} catch {
							/* 旧 store 已销毁 */
						}
					}
				};
			}, [ctx, enabled]);
			return enabled ? readSidebarRows(ctx) : [];
		}

		function normalizeHiddenValue(value) {
			const list = value && Array.isArray(value.hidden) ? value.hidden : [];
			const out = [];
			const seen = new Set();
			for (const entry of list) {
				if (typeof entry !== "string" || entry.length === 0 || seen.has(entry)) continue;
				seen.add(entry);
				out.push(entry);
			}
			return out;
		}

		function hiddenOf(state) {
			return normalizeHiddenValue(state && state.value);
		}

		function panelIdFromKey(key) {
			if (typeof key !== "string" || key.slice(0, 6) !== "panel:" || key.length === 6) return null;
			return key.slice(6);
		}

		function footerIndexFromKey(key) {
			// 只接受规范写法 footer:0、footer:1……；footer:、footer:01 之类
			// 的脏键不能悄悄映射到第 0/1 个按钮。
			if (typeof key !== "string" || !/^footer:(0|[1-9]\d*)$/.test(key)) return -1;
			const index = Number(key.slice(7));
			return Number.isSafeInteger(index) ? index : -1;
		}

		// 稳定的底部键：footer-entry:<官方槽位条目 id>。DSH 0.4.0-rc.1 起
		// list 槽位的每个条目都被包在 [data-slot-item] 里，条目顺序与
		// entriesOfSlot 按 order 稳定排序后的顺序一致，因此可以把 DOM 按钮
		// 映射回注册时声明的 id，不再受插拔插件导致的下标漂移影响。
		// 旧配置里的 footer:<index> 继续有效，用户下次切换该项时迁移。
		const FOOTER_ENTRY_PREFIX = "footer-entry:";
		function footerEntryIdFromKey(key) {
			if (typeof key !== "string" || key.slice(0, FOOTER_ENTRY_PREFIX.length) !== FOOTER_ENTRY_PREFIX) return null;
			const id = key.slice(FOOTER_ENTRY_PREFIX.length);
			return id.length > 0 ? id : null;
		}

		function isFooterKey(key) {
			if (typeof key !== "string") return false;
			return key.slice(0, 7) === "footer:" || key.slice(0, FOOTER_ENTRY_PREFIX.length) === FOOTER_ENTRY_PREFIX;
		}

		// 官方 footer 槽位条目的 id，按渲染顺序（order 升序，稳定排序）。
		// entriesOfSlot 返回的是注册序，渲染器会再按 order 稳定排序，这里与之一致。
		function footerSlotEntryIds(slots) {
			try {
				const entries = slots && typeof slots.entriesOfSlot === "function" ? slots.entriesOfSlot(FOOTER_SLOT) : undefined;
				if (!Array.isArray(entries)) return undefined;
				return entries
					.map((entry, index) => {
						const options = entry && entry.options;
						const id = options && typeof options.id === "string" && options.id.length > 0 ? options.id : undefined;
						const order = options && Number.isFinite(Number(options.order)) ? Number(options.order) : 0;
						return { id, order, index };
					})
					.sort((a, b) => a.order - b.order || a.index - b.index)
					.map((item) => item.id);
			} catch {
				return undefined;
			}
		}

		// 当前 DSH 的 locale.register 接收 (namespace, locale, dictionary)。
		// 字典必须是「键 -> 文案」的扁平对象；把 { zh, en } 整包传进去时
		// 查表得到的仍是键名，菜单就会直接显示 hiddenGroup / show 这种原文。
		function registerDictionaries(locale, namespace, dictionaries, onError) {
			const disposers = [];
			for (const [language, dictionary] of Object.entries(dictionaries)) {
				try {
					const off = locale.register(namespace, language, dictionary);
					if (typeof off === "function") disposers.push(off);
				} catch (error) {
					// 页面未完全重建时的热替换可能让 locale 单例还留着同命名空间旧字典，
					// 官方 register 会以 duplicate locale 拒绝。此时不能让它中断后续的
					// pin 恢复与槽位注册；菜单 t() 会用本地字典兜底，新语言键照常显示。
					if (typeof onError === "function") onError(language, error);
				}
			}
			return () => {
				for (const off of disposers.reverse()) {
					try {
						off();
					} catch {
						/* 卸载时任一语言字典已消失都不影响其余清理 */
					}
				}
			};
		}

		// 每个配置表单一条串行写入链。ConfigFormController 的 mutate 需要
		// 当前的 revision，两次并发写会第二次读到旧 revision 而被拒（表现为
		// 连点两个条目只有一个生效）。这里按 form 排队，保证后一次在前一次
		// 提交完成后再读快照。
		const writeQueues = new WeakMap();
		function enqueueWrite(form, task) {
			const key = form || writeQueues;
			const prev = writeQueues.get(key) || Promise.resolve();
			const next = prev.then(task, task);
			writeQueues.set(key, next.catch(() => {}));
			return next;
		}
		async function writeHidden(form, next) {
			if (!form || typeof form.getSnapshot !== "function") return false;
			const snap = form.getSnapshot();
			if (!snap || !snap.writable || snap.status !== "ready") return false;
			try {
				// 整体覆盖写：hidden 是纯数组，set 一把写完比增删单条更不容易错。
				const ops = [{ op: "set", path: ["hidden"], value: next.slice() }];
				const ok = await form.mutate(ops, snap.revision);
				return ok !== false;
			} catch {
				return false;
			}
		}

		// ── 底部工具区条目（按 DOM 顺序枚举） ────────────────────────────
		// `sidebar.footer.action` 是 list 槽位，渲染进 DOM 的条目既不带 id 也没有
		// data 标记，条件性返回 null 的条目根本不进 DOM。所以序号只能按**真实渲染
		// 节点**重算：菜单枚举、启动恢复、写入后应用必须共用下面这套函数，否则三处
		// index 语义一旦分叉，表现就是点了「收起」却什么都没藏掉。
		function isContents(el) {
			try {
				return typeof getComputedStyle === "function" && getComputedStyle(el).display === "contents";
			} catch {
				return false;
			}
		}

		// 递归拆开 display:contents 包裹层，收集真正占位的叶子节点；
		// entryId 沿包裹层一路传下去。
		function collectFooterLeaves(parent, depth, entryId, out) {
			if (!parent || depth > 4) return;
			let children = [];
			try {
				children = Array.from(parent.children || []);
			} catch {
				return;
			}
			for (const el of children) {
				if (!el || typeof el.getAttribute !== "function") continue;
				if (el.hasAttribute("data-dso-probe")) continue;
				// 官方 renderSlot 会套一层 display:contents 包裹层；个别条目自己
				// 也可能再套一层。只解一层不够，递归下去但限制深度防环。
				if (isContents(el)) {
					collectFooterLeaves(el, depth + 1, entryId, out);
					continue;
				}
				out.push({ el, entryId });
			}
		}

		// 返回 [{ el, entryId }]，index 即数组下标。entryIds 是官方 footer
		// 槽位条目 id 的渲染顺序表；缺失时 entryId 为 undefined，行为退回旧版按序号。
		function footerItems(container, entryIds) {
			const out = [];
			if (!container) return out;
			let children = [];
			try {
				children = Array.from(container.children || []);
			} catch {
				return out;
			}
			let slotIndex = 0;
			for (const child of children) {
				if (!child || typeof child.getAttribute !== "function") continue;
				if (child.hasAttribute("data-dso-probe")) continue;
				let entryId;
				if (child.hasAttribute("data-slot-item")) {
					entryId = Array.isArray(entryIds) ? entryIds[slotIndex] : undefined;
					slotIndex += 1;
				}
				if (isContents(child)) {
					collectFooterLeaves(child, 1, entryId, out);
				} else {
					out.push({ el: child, entryId });
				}
			}
			return out;
		}

		function footerItemNodes(container) {
			return footerItems(container).map((item) => item.el);
		}

		// 容器优先用官方 renderSlot 输出的 `data-slot` 标记：它比 CSS module 的 hash
		// 类名稳定（hash 每次构建都变），也比探针可靠（菜单先打开时探针可能还没挂）。
		function footerContainer() {
			if (typeof document === "undefined") return undefined;
			let slot;
			try {
				slot = document.querySelector('[data-slot="sidebar.footer.action"]');
			} catch {
				slot = undefined;
			}
			if (slot) return slot;
			const probe = document.querySelector("[data-dso-probe]");
			return probe ? probe.parentElement || probe.parentNode : undefined;
		}

		// `innerText` 依赖布局：元素一旦被我们藏起来（display:none），它会退化成
		// `textContent`，多行文案直接粘成一行（「今日¥4.943856M tokens余额¥54…」）。
		// 所以读之前临时把 display 恢复一下，读完立刻还原，保证菜单里的名字和
		// 视觉上的第一行一致。
		function visibleTextOf(el) {
			let restore;
			try {
				const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : undefined;
				if (cs && cs.display === "none") {
					restore = el.style.display;
					el.style.display = el.getAttribute("data-dso-display") || "";
				}
			} catch {
				restore = undefined;
			}
			let text = "";
			try {
				text = typeof el.innerText === "string" ? el.innerText : String(el.textContent || "");
			} catch {
				text = String(el.textContent || "");
			}
			if (restore !== undefined) {
				try {
					el.style.display = restore;
				} catch {
					/* 忽略 */
				}
			}
			return text;
		}

		function footerLabel(el) {
			const clip = (value) => {
				const text = String(value || "").replace(/\s+/g, " ").trim();
				if (text.length === 0) return "";
				const chars = Array.from(text);
				return chars.length > 24 ? chars.slice(0, 24).join("") + "…" : text;
			};
			try {
				// 先看节点自身的标签，再退回可见文字；后代 aria-label 放最后，
				// 否则会取到「打开充值页」这类链接说明，读起来完全不像条目名。
				const own = clip(el.getAttribute("aria-label") || el.getAttribute("title"));
				if (own.length > 0) return own;
				// 底部条目常常是多行堆叠（用量 / 余额 / 时段）。textContent 会把几行
				// 粘成一长串（「今日¥4.943856M tokens余额¥54…」），innerText 保留换行；
				// 取前几行用空格接起来，既像条目标题又能和别的条目区分开。
				const inner = visibleTextOf(el);
				const merged = clip(
					inner
						.split(/\r?\n/)
						.map((line) => line.trim())
						.filter((line) => line.length > 0)
						.join(" ")
				);
				if (merged.length > 0) return merged;
				const firstRow = el.querySelector("div, span, p");
				const rowText = firstRow && firstRow !== el ? clip(firstRow.textContent) : "";
				if (rowText.length > 0) return rowText;
				const text = clip(el.textContent);
				if (text.length > 0) return text;
				const named = el.querySelector("[aria-label]");
				const aria = named && clip(named.getAttribute("aria-label"));
				if (aria && aria.length > 0) return aria;
			} catch {
				/* 忽略 */
			}
			const cls = String(el.className || "").split(/\s+/)[0];
			return cls.length > 0 ? cls : "footer";
		}

		function readFooterItems(entryIds) {
			return footerItems(footerContainer(), entryIds).map((item, index) => ({
				index,
				label: footerLabel(item.el),
				entryId: item.entryId,
			}));
		}

		// 底部收纳的唯一字节：把配置里的 footer:<index> 落到 DOM。启动恢复、配置
		// 变化、低频巡检都调它，三处行为必然一致。
		function applyFooterHidden(hidden, entryIds) {
			const container = footerContainer();
			if (!container) return false;
			const items = footerItems(container, entryIds);
			if (items.length === 0) return true;
			const collected = new Set(hidden || []);
			for (let index = 0; index < items.length; index += 1) {
				const item = items[index];
				const el = item && item.el;
				if (!el || !el.style) continue;
				const entryKey = item.entryId ? FOOTER_ENTRY_PREFIX + item.entryId : undefined;
				const hide = collected.has("footer:" + index) || (entryKey !== undefined && collected.has(entryKey));
				if (hide) {
					// 记住原始行内值：直接清成 "" 会把别人写的 display 一并抹掉。
					if (el.getAttribute("data-dso-hid") !== "1") {
						el.setAttribute("data-dso-hid", "1");
						el.setAttribute("data-dso-display", el.style.display);
					}
					el.style.display = "none";
				} else if (el.getAttribute("data-dso-hid") === "1") {
					el.style.display = el.getAttribute("data-dso-display") || "";
					el.removeAttribute("data-dso-hid");
					el.removeAttribute("data-dso-display");
				}
			}
			return true;
		}

		// 停用/卸载时把藏起来的底部条目还回去，否则会一直 display:none 到整页刷新。
		// 不依赖 ref：直接按标记全文档扫一遍，探针早被卸载也能还原。
		function restoreFooterHidden() {
			if (typeof document === "undefined") return;
			let nodes = [];
			try {
				nodes = Array.from(document.querySelectorAll('[data-dso-hid="1"]'));
			} catch {
				return;
			}
			for (const el of nodes) {
				try {
					el.style.display = el.getAttribute("data-dso-display") || "";
					el.removeAttribute("data-dso-hid");
					el.removeAttribute("data-dso-display");
				} catch {
					/* 节点已移除 */
				}
			}
		}

		function toggleKey(list, key, present) {
			const without = list.filter((entry) => entry !== key);
			return present ? without : without.concat([key]);
		}

		function createLocalStore(initial) {
			let value = initial;
			const listeners = new Set();
			return {
				getSnapshot: () => value,
				subscribe(listener) {
					listeners.add(listener);
					return () => listeners.delete(listener);
				},
				set(next) {
					const normalized = typeof next === "function" ? next(value) : next;
					if (Object.is(normalized, value)) return;
					value = normalized;
					for (const listener of [...listeners]) {
						try {
							listener();
						} catch {
							/* 单个订阅者异常不影响其它订阅者 */
						}
					}
				},
			};
		}

		// DSH 0.4.0-rc.2 起，sidebar.panellist.actions / sidebar.footer.action 这些子槽位
		// 由 sidebar 插件在自己的条目注册时声明，而配置镜像（whileServed）可能先于
		// 槽位声明通知到本插件。此时直接 register 会抛
		//   slot "sidebar.panellist.actions" is not declared
		// 并把整个子纤维置为 FAILED，随后 locale / pin 同步全部因 "inactive context"
		// 失效（重启后配置里的 hidden 不生效、菜单文案退回英文）。
		// 统一走 slots.inject：槽位声明后自动注册；父条目重建（声明 epoch 变化）
		// 时自动注销并重新注册，不会把注册失败升级成插件纤维失败。
		function registerSlotEntry(sub, slotName, options, component) {
			const register = () => sub.slots.register({ ...options, name: slotName }, component);
			if (sub.slots && typeof sub.slots.inject === "function") {
				return sub.slots.inject(slotName, register);
			}
			return register();
		}

		// ── 取官方收纳开关 ───────────────────────────────────────────────
		// sidebar 插件用 `inject: injectProps` 注册进 `sidebar` 槽位；
		// `StoredEntry.inject` 是注册项上的**顶层字段**（不在 options 里），
		// 直接调用就能拿到与 SidebarRoot 同一份闭包里的 setPinned 与 hooks。
		function grabSidebarControls(ctx) {
			let entries = [];
			try {
				entries = ctx.slots.entriesOfSlot("sidebar") || [];
			} catch {
				return undefined;
			}
			for (const entry of entries) {
				const face = entry && entry.inject;
				if (typeof face !== "function") continue;
				let injected;
				try {
					injected = face();
				} catch {
					continue;
				}
				if (injected && typeof injected.setPinned === "function") return injected;
			}
			return undefined;
		}

		// 管理「由本插件收起」的面板。只动自己收起来的条目，绝不把用户通过
		// DSH 自带「更多」菜单取消固定的面板重新钉回去。
		//
		// 旧实现遍历整份 panels 快照调用 setPinned(id, !collected.has(id))：
		// 配置里没有的条目会被强行 pinned=true，于是每 4s 巡检一次就把用户的
		// 手动取消固定撤销一次。现在用 owned 集合记录所有权：收起时加入，
		// 配置移除或插件卸载时只还原这个集合里的 id。
		function createPinReconciler(ctx) {
			const owned = new Set();
			// 用户通过 DSH rc.4 原生行/原生「更多」把插件收起的条目重新固定时，
			// 在配置回写完成前先记住「用户已经放回」。否则下一次巡检会看到
			// 官方 unpinned 里没有它，又把它按配置收起，形成几秒后反弹。
			const nativeReleased = new Set();
			// 反方向：用户直接点原生图钉把原本可见的条目取消固定。在把它写进
			// 配置 hidden 之前，它也被视为插件的待保存收藏，避免新 store 回放
			// 时按旧配置把它重新钉回。
			const nativeClaimed = new Set();
			let lastEntryPinsStore;

			function currentFace() {
				return grabSidebarControls(ctx);
			}

			function availablePanels(face) {
				const hooks = face && face.hooks;
				const panels = hooks && hooks.panels;
				if (!panels || typeof panels.getSnapshot !== "function") return undefined;
				let snapshot;
				try {
					snapshot = panels.getSnapshot();
				} catch {
					return undefined;
				}
				if (!Array.isArray(snapshot)) return undefined;
				const ids = new Set();
				for (const panel of snapshot) {
					if (!panel || typeof panel.id !== "string" || panel.id === ALWAYS_PINNED) continue;
					ids.add(panel.id);
				}
				return { ids, total: snapshot.length };
			}

			// hooks.entryPins 是官方读取 unpinned 数组的快照 store。它让我们能先
			// 比较再调用 setPinned，避免 4s 巡检每次都触发一遍无意义的写入路径。
			// 旧版本没有这个字段时退回「照常调用 setPinned」，官方函数本身幂等。
			function currentUnpinned(face) {
				try {
					const store = entryPinsStore(face);
					const value = store && typeof store.getSnapshot === "function" ? store.getSnapshot() : undefined;
					return Array.isArray(value) ? new Set(value) : undefined;
				} catch {
					return undefined;
				}
			}

			function entryPinsStore(face) {
				try {
					const store = face && face.hooks && face.hooks.entryPins;
					return store && typeof store.getSnapshot === "function" ? store : undefined;
				} catch {
					return undefined;
				}
			}

			// entryPins store 换了对象 = SidebarRoot 重建、官方丢了全部内存态。
			// 这时清掉 nativeReleased，配置重新成为权威；同一个 store 内用户把
			// 某个 id 钉回去则是明确意图，由 nativeRestored 记录，不再反弹。
			function observeStore(face) {
				const store = entryPinsStore(face);
				if (store !== lastEntryPinsStore) {
					lastEntryPinsStore = store;
					nativeReleased.clear();
				}
			}

			// 回放配置。返回 false 仅表示「官方列表/官方入口还没就位」，方便调用方
			// 继续退避重试；重复调用幂等，不会触发官方 store 的无效更新。
			function apply(hidden) {
				const face = currentFace();
				if (!face || typeof face.setPinned !== "function") return false;
				const state = availablePanels(face);
				if (!state) return false;
				const available = state.ids;
				const desired = new Set();
				let wanted = 0;
				for (const entry of hidden || []) {
					const id = panelIdFromKey(entry);
					if (id === null || id === ALWAYS_PINNED) continue;
					wanted += 1;
					if (available.has(id)) desired.add(id);
				}
				// 配置要收东西，官方面板快照却完全为空：启动早期还没 syncPanels，
				// 这时不能算回放成功，否则会把重试预算清零。
				if (wanted > 0 && state.total === 0) return false;

				// 配置里已经移除的旧所有权先放回；用户自己取消固定的条目不在
				// owned 里，因此不会被这段代码碰到。
				observeStore(face);
				const unpinned = currentUnpinned(face);
				for (const id of [...nativeReleased]) {
					if (!desired.has(id)) nativeReleased.delete(id);
				}
				for (const id of [...nativeClaimed]) {
					if (desired.has(id)) nativeClaimed.delete(id);
					else if (available.has(id)) desired.add(id);
					else nativeClaimed.delete(id);
				}
				for (const id of [...owned]) {
					if (!available.has(id)) {
						owned.delete(id);
						nativeReleased.delete(id);
						continue;
					}
					if (!desired.has(id)) {
						owned.delete(id);
						if (!unpinned || unpinned.has(id)) face.setPinned(id, true);
						nativeReleased.delete(id);
					}
				}
				for (const id of desired) {
					if (nativeReleased.has(id)) {
						// 原生入口刚放回，配置回写正在排队/失败重试中；这期间不抢回。
						owned.delete(id);
						continue;
					}
					// 已在官方 unpinned 集合里就无需再写。只有 store 整体重建
					// （nativeReleased 已被 observeStore 清空）才会重新收起 owned。
					// 必须先登记 owned 再调用 setPinned：store 通知是同步的，
					// 订阅器要靠 isOwned(id) 区分「插件自己收起」和「用户原生取消固定」。
					owned.add(id);
					if (!unpinned || !unpinned.has(id)) face.setPinned(id, false);
				}
				return true;
			}

			// 单个条目即时应用（菜单点选时用）。返回 false 表示官方入口不可用。
			function setPinned(id, pinned) {
				if (id === ALWAYS_PINNED || typeof id !== "string" || id.length === 0) return false;
				const face = currentFace();
				if (!face || typeof face.setPinned !== "function") return false;
				observeStore(face);
				const unpinned = currentUnpinned(face);
				if (pinned) {
					owned.delete(id);
					nativeReleased.delete(id);
					nativeClaimed.delete(id);
					if (!unpinned || unpinned.has(id)) face.setPinned(id, true);
				} else {
					nativeReleased.delete(id);
					nativeClaimed.delete(id);
					owned.add(id);
					if (!unpinned || !unpinned.has(id)) face.setPinned(id, false);
				}
				return true;
			}

			// 原生入口（DSH 自带行内图钉/自带更多菜单的 pin）把 owned 条目钉回时
			// 由 entryPins 订阅调用：交出所有权并进入「等待配置回写」的保护态。
			function nativeRestored(ids) {
				let changed = false;
				for (const id of ids) {
					if (!owned.has(id)) continue;
					owned.delete(id);
					nativeClaimed.delete(id);
					nativeReleased.add(id);
					changed = true;
				}
				return changed;
			}

			// 反向原生操作：用户直接通过官方图钉取消固定了一个原本可见的条目。
			// 只接管真实存在、非锁定的面板；所有权先登记，配置回写由外层队列负责。
			function nativeAdopted(id) {
				if (id === ALWAYS_PINNED || typeof id !== "string" || id.length === 0) return false;
				const face = currentFace();
				const state = face ? availablePanels(face) : undefined;
				if (!face || !state || !state.ids.has(id)) return false;
				owned.add(id);
				nativeClaimed.add(id);
				nativeReleased.delete(id);
				return true;
			}

			// 用户在我们菜单里做了明确选择，或外部设置直接覆盖了配置：取消该 id
			// 尚未落盘的「原生方向保护」，交给随后的 apply(hidden) 按新配置决定。
			function cancelNative(id) {
				nativeReleased.delete(id);
				nativeClaimed.delete(id);
			}

			// 插件卸载/停用：只把自己收起来的放回，其它状态保持原样。
			function release() {
				const face = currentFace();
				const available = face ? availablePanels(face) : undefined;
				if (face && typeof face.setPinned === "function" && available) {
					const unpinned = currentUnpinned(face);
					for (const id of [...owned]) {
						owned.delete(id);
						if (available.ids.has(id) && (!unpinned || unpinned.has(id))) face.setPinned(id, true);
					}
				}
				owned.clear();
				nativeReleased.clear();
				nativeClaimed.clear();
			}

			// 「全部恢复」是用户明确要求把侧栏恢复原状。它与后台巡检不同：
			// 这里连用户通过 DSH 自带菜单取消固定的条目也一并钉回，避免这些
			// 明明列在「已收进更多」里的面板点了全部恢复却仍留在更多里。
			function restoreAll() {
				const face = currentFace();
				const state = face ? availablePanels(face) : undefined;
				if (!face || typeof face.setPinned !== "function" || !state) return false;
				observeStore(face);
				const unpinned = currentUnpinned(face);
				owned.clear();
				nativeReleased.clear();
				nativeClaimed.clear();
				for (const id of state.ids) {
					if (!unpinned || unpinned.has(id)) face.setPinned(id, true);
				}
				return true;
			}

			// 只还原由本插件收起的条目（含原生取消固定后已被插件接管的条目）；
			// 原生手动取消固定且未接管的条目保持不动。
			function restoreOwned() {
				const face = currentFace();
				const state = face ? availablePanels(face) : undefined;
				if (!face || typeof face.setPinned !== "function" || !state) return false;
				const unpinned = currentUnpinned(face);
				for (const id of [...owned]) {
					owned.delete(id);
					nativeClaimed.delete(id);
					if (state.ids.has(id) && (!unpinned || unpinned.has(id))) face.setPinned(id, true);
				}
				nativeReleased.clear();
				return true;
			}

			return {
				apply,
				setPinned,
				nativeRestored,
				nativeAdopted,
				cancelNative,
				isOwned: (id) => owned.has(id),
				restoreOwned,
				restoreAll,
				release,
				ownedIds: () => [...owned],
				pendingReleaseIds: () => [...nativeReleased],
				pendingClaimIds: () => [...nativeClaimed],
			};
		}

		// DSH 0.3.0-rc.4 起，官方自己在同一个 actions 槽位注册了 id 为
		// entry-customization 的菜单内容：上方列出所有未固定入口并可打开/固定。
		// 检测到它时，本插件不再自绘一份「已收起」行，避免同一浮层里出现两套
		// 同名恢复入口；本插件仍负责持久化回放、搜索留在侧栏的面板、底部按钮、
		// 一键全部恢复和失效项清理。
		function hasNativeCustomization(ctx) {
			try {
				const entries = ctx && ctx.slots && ctx.slots.entriesOfSlot(MENU_SLOT);
				return Array.isArray(entries) && entries.some((entry) => entry && entry.options && entry.options.id === "entry-customization");
			} catch {
				return false;
			}
		}

		// 切换后面板行会从「留在侧边栏」搬到「已收起」，原按钮节点被卸载，
		// 浏览器焦点会掉到 body。写成功并等 React 提交后，把焦点交给同名
		// 条目的新动作按钮；全部恢复/清理则回到搜索框。
		function focusMenuControl(action, key, name) {
			if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
			if (typeof setTimeout !== "function") return;
			const attempt = () => {
				try {
					const tryFocus = (node) => {
						if (!node || typeof node.focus !== "function") return null;
						try {
							node.focus();
							if (typeof document.activeElement === "undefined") return node;
							if (document.activeElement === node || (typeof node.contains === "function" && node.contains(document.activeElement))) {
								return node;
							}
						} catch {
							/* 该候选不可聚焦 */
						}
						return null;
					};
					let target;
					if (action === "search") {
						target = document.querySelector("[data-dso-search]");
					} else {
						for (const node of document.querySelectorAll(".dso-act")) {
							if (node && node.dataset && node.dataset.dsoAct === action && node.dataset.dsoKey === key) {
								target = node;
								break;
							}
						}
						const own = tryFocus(target);
						if (own) return own;
						// rc.4 原生模式：收起后该行从本插件清单移到上方官方未固定区，
						// 同名动作变成官方的「将 {name} 固定到侧边栏」按钮。找不到
						// 本插件按钮时把焦点交给它，避免焦点掉回 body。
						if (!target && action === "show" && name && typeof document.querySelectorAll === "function") {
							const candidates = [];
							for (const node of document.querySelectorAll("[aria-label]")) {
								if (!node || typeof node.focus !== "function") continue;
								if (typeof node.closest === "function" && node.closest(".dso-menu")) {
									continue;
								}
								let label = "";
								try {
									label = node.getAttribute("aria-label") || "";
								} catch {
									label = "";
								}
								if (label.indexOf(name) !== -1) {
									candidates.push({ node, label });
								}
							}
							// 名称只有一个词的按钮可能是开面板的行本身；优先尝试带说明的
							// 固定动作，并且必须确认 focus 真正落到 activeElement 才接受。
							candidates.sort((a, b) => b.label.length - a.label.length);
							for (const candidate of candidates) {
								const focused = tryFocus(candidate.node);
								if (focused) {
									target = focused;
									break;
								}
							}
						}
					}
					if (target && typeof target.focus === "function") {
						return tryFocus(target);
					}
					return null;
				} catch {
					/* 菜单已关闭或宿主 DOM 不支持 focus */
					return null;
				}
			};
			// 新行可能晚于写入 Promise 的多个 React 提交才出现；在有限的时间窗内
			// 逐次尝试。一旦确认 activeElement 已落到目标，只再做一次 120ms 的
			// 校正（防止官方 Menu 稍后重置焦点），之后不再打扰用户。
			const schedule = (index) => {
				setTimeout(() => {
					const target = attempt();
					const active = typeof document.activeElement === "undefined" ? target : document.activeElement;
					if (target && active === target) {
						setTimeout(() => {
							try {
								if (document.activeElement !== target && target.isConnected !== false) target.focus();
							} catch {
								/* 节点已卸载 */
							}
						}, 120);
						return;
					}
					const nextIndex = index + 1;
					const delays = [60, 150, 300, 500];
					if (nextIndex < delays.length) schedule(nextIndex);
				}, index === 0 ? 0 : [60, 150, 300, 500][index]);
			};
			schedule(0);
		}

		// ── 菜单本体 ─────────────────────────────────────────────────────
		function OverflowMenu(props) {
			const embedded = props.embedded === true;
			const { entries, onOpen, onPinnedChange, onDismiss, t: hostT } = props;
			const overflow = props.overflow || {};
			// 优先使用插件自己的本地字典（热替换时官方 register 可能因 duplicate
			// 失败，新 key 会变回原文）；没有注入时退回宿主槽位渲染器给的 t。
			const t = typeof overflow.t === "function" ? overflow.t : hostT;
			const form = overflow.form;
			const state = useSnapshot(form);
			const hidden = hiddenOf(state);
			const collected = new Set(hidden);
			const nativeSync = overflow.nativeSync;
			const nativeState = useSnapshot(nativeSync && nativeSync.store);
			const footerEntryIds = overflow.footerEntryIds;
			const footerEntryIdList = typeof footerEntryIds === "function" ? footerEntryIds() : undefined;
			const officialRows = useOfficialRows(overflow.ctx, embedded);
			const [query, setQuery] = react.useState("");
			const [saveFailed, setSaveFailed] = react.useState(false);
			const [statusText, setStatusText] = react.useState("");

			const ready = Boolean(state && state.status === "ready" && state.writable);
			const loading = Boolean(!state || state.status === "loading");
			const nativeMenu = embedded
				? false
				: overflow.nativeMenu !== undefined
					? Boolean(overflow.nativeMenu)
					: hasNativeCustomization(overflow.ctx);
			const rows = embedded ? officialRows : Array.isArray(entries) ? entries : [];

			const pins = overflow.pins || createPinReconciler(overflow.ctx);

			// next 既可以是数组，也可以是 (当前 hidden) => 新数组 的函数。
			// 函数形式在真正写入前才求值，因此连点多个条目时每一步都基于
			// 上一步提交后的最新快照，不会互相覆盖。
			// onApplied 只在配置真的写成功后执行；写失败时不能先动官方 store，
			// 否则界面显示「已收起」、刷新后又自己变回来。
			const apply = (next, onApplied, reconcileOptions) =>
				enqueueWrite(form, () => {
					const latest =
						form && typeof form.getSnapshot === "function" ? hiddenOf(form.getSnapshot()) : hidden;
					const value = typeof next === "function" ? next(latest) : normalizeHiddenValue({ hidden: next });
					return writeHidden(form, value).then((ok) => {
						if (!ok) {
							setSaveFailed(true);
							setStatusText("");
							return false;
						}
						setSaveFailed(false);
						if (nativeSync && typeof nativeSync.reconcile === "function") {
							try {
								nativeSync.reconcile(value, latest, reconcileOptions);
							} catch {
								/* 原生同步协调失败不能阻止显式配置写入 */
							}
						}
						pins.apply(value);
						// 底部条目按 DOM 顺序收纳，不走官方 pin：写完立刻落一次，
						// 不必等 form.subscribe 的下一轮通知。
						applyFooterHidden(value, typeof footerEntryIds === "function" ? footerEntryIds() : undefined);
						if (typeof onApplied === "function") {
							try {
								onApplied(value);
							} catch {
								/* 官方 store 不在就只写配置 */
							}
						}
						return true;
					});
				});

			const setPanelPinned = (id, pinned) => {
				// toggleKey(list, key, present)：present=true 表示「key 已在列表里」→ 移除。
				// 目标是「pinned === true 时不在 hidden 里」，所以直接把 pinned 当 present 传。
				// 官方 store 的写入口放在成功回调里：配置写失败时绝不能让两边脱节。
				return apply(
					(current) => toggleKey(current, "panel:" + id, pinned),
					() => {
						// 来自官方内置「更多」的手动取消固定不在 owned 集合里，
						// 单条「显示到侧边栏」仍要立刻把它钉回，不能只依赖上层回调。
						if (typeof pins.setPinned === "function") pins.setPinned(id, pinned);
						if (typeof onPinnedChange === "function") onPinnedChange(id, pinned);
						const changedRow = rows.find((row) => row && row.id === id) || { id };
						setStatusText(t(pinned ? "restoredStatus" : "collectedStatus", { name: rowName(changedRow) }));
						focusMenuControl(pinned ? "hide" : "show", "panel:" + id, rowName(changedRow));
					}
				);
			};

			const isLocked = (row) => row.id === ALWAYS_PINNED;
			// `plugins` 是官方硬保护的面板（setPinned 里直接 return，永远钉住）。
			// 即使历史配置残留 panel:plugins，也不能把它算进已收起集合，否则菜单
			// 会谎称它「已收进」并给出一个点了也不会隐藏的按钮；它只应作为失效键
			// 出现在清理提示里。
			const isCollected = (row) =>
				!isLocked(row) && (collected.has("panel:" + row.id) || row.pinned === false);

			// 原生模式：DSH 自带菜单已经渲染所有 pinned===false 的行（图标、打开、
			// 固定按钮）。我们的 hiddenRows 只用于计数与「全部恢复」，不再逐行
			// 自绘；shown 只列实际还钉在侧栏且没有被配置收起的行，避免重复。
			const nativeHiddenRows = rows.filter((row) => !isLocked(row) && row.pinned === false);
			const shown = rows.filter((row) => {
				if (isLocked(row)) return true;
				if (nativeMenu) return !collected.has("panel:" + row.id) && row.pinned !== false;
				return !isCollected(row);
			});
			const hiddenRows = nativeMenu ? nativeHiddenRows : rows.filter((row) => isCollected(row));
			const term = query.trim().toLowerCase();
			const match = (row) => {
				if (term.length === 0) return true;
				const label = typeof row.label === "string" ? row.label : String(row.id || "");
				return label.toLowerCase().includes(term) || String(row.id || "").toLowerCase().includes(term);
			};

			const openPanel = (id) => {
				try {
					if (typeof onOpen === "function") onOpen(id);
				} catch {
					/* 忽略 */
				}
				if (typeof onDismiss === "function") onDismiss();
			};

			const rowName = (row) => (typeof row.label === "string" && row.label.length > 0 ? row.label : row.id);
			const rowView = (row, mode) =>
				jsxs(
					"div",
					{
						className: "dso-row",
						key: mode + ":" + row.id,
						children: [
							jsxs(
								embedded ? "div" : "button",
								{
									type: embedded ? undefined : "button",
									role: embedded ? undefined : "menuitem",
									className: "dso-rowMain",
									title: rowName(row),
									"aria-current": row.active === true ? "page" : undefined,
									// 点名称只负责打开面板，不擅自改动固定状态；是否放回侧栏由右侧
									// 显式按钮决定。这样也符合 README 的「点更多照样能打开」。
									onClick: embedded ? undefined : () => openPanel(row.id),
									children: [
										jsx("i", {
											className: "dso-dot",
											"data-active": row.active === true ? "true" : "false",
											"aria-hidden": "true",
										}),
										jsx("span", { children: typeof row.label === "string" ? row.label : row.id }),
									],
								}
							),
							mode === "hidden"
								? jsx("button", {
										type: "button",
										role: embedded ? undefined : "menuitem",
										className: "dso-act",
										"data-dso-act": "show",
										"data-dso-key": "panel:" + row.id,
										disabled: !ready,
										title: t("show"),
										"aria-label": t("showNamed", { name: rowName(row) }),
										onClick: () => setPanelPinned(row.id, true),
										children: t("show"),
									})
								: jsx("button", {
										type: "button",
										role: embedded ? undefined : "menuitem",
										className: "dso-act",
										"data-dso-act": "hide",
										"data-dso-key": "panel:" + row.id,
										// 受保护面板（plugins）既不能收，也不该被点成「已收进」。
										// 禁用 + 给出原因，比默默失败诚实。
										disabled: !ready || isLocked(row),
										title: isLocked(row) ? t("locked") : t("hide"),
										"aria-label": isLocked(row) ? t("locked") : t("hideNamed", { name: rowName(row) }),
										onClick: () => {
											if (isLocked(row)) return;
											setPanelPinned(row.id, false);
										},
										children: t("hide"),
									}),
						],
					}
				);

			const visibleHidden = nativeMenu ? [] : hiddenRows.filter(match);
			// footerItems 必须先算：下面判「失效键」要拿它的长度。
			// 底部工具区：DOM 顺序枚举；能拿到官方条目 id 时优先用稳定的
			// footer-entry:<id>，拿不到时退回按序号的 footer:<index>。
			const footerItems = readFooterItems(footerEntryIdList);
			const footerRows = footerItems.filter((item) => match({ id: "footer:" + item.index, label: item.label }));
			const footerKeyOf = (item) => (item.entryId ? FOOTER_ENTRY_PREFIX + item.entryId : "footer:" + item.index);
			const footerHeld = (item) =>
				collected.has("footer:" + item.index) || (Boolean(item.entryId) && collected.has(FOOTER_ENTRY_PREFIX + item.entryId));
			const footerHeldCount = footerItems.filter(footerHeld).length;
			const setFooterHidden = (item, hide) => {
				const name = item.label || String(item.index);
				const key = footerKeyOf(item);
				const legacyKey = "footer:" + item.index;
				apply(
					(current) => {
						// 隐藏时写入稳定键并清掉旧的序号键；恢复时两种键都移除。
						const without = current.filter((entry) => entry !== key && entry !== legacyKey);
						return hide ? without.concat([key]) : without;
					},
					() => {
						setStatusText(t(hide ? "collectedStatus" : "restoredStatus", { name }));
						focusMenuControl(hide ? "show" : "hide", key);
					}
				);
			};
			// hidden 里同时存着 panel:<id>、footer:<index> 与 footer-entry:<id> 三类键；
			// 第三类（没有任何前缀的脏数据）也要能清掉。
			const panelHidden = hidden.filter((entry) => entry.slice(0, 6) === "panel:");
			const footerHidden = hidden.filter(isFooterKey);
			const otherHidden = hidden.filter((entry) => entry.slice(0, 6) !== "panel:" && !isFooterKey(entry));
			// 配置里可能残留已卸载插件的 panel:<id>。
			// 这类键没有对应行可渲染，但必须能被「全部恢复」清掉，
			// 否则会永久卡在配置里。
			const stalePanelHidden = panelHidden.filter((key) => {
				const id = panelIdFromKey(key);
				if (id === null || id === ALWAYS_PINNED) return true;
				return !rows.some((row) => row && row.id === id);
			});
			// 底部键是按下标定位的。按钮数变少后，超出范围的
			// footer:<index> 没有对应行可渲染，同样得能被清掉，
			// 否则下次真有新按钮落到那个下标时会被默默藏掉。
			const footerKnown = Boolean(footerContainer());
			const staleFooterHidden = footerHidden.filter((key) => {
				const index = footerIndexFromKey(key);
				if (index >= 0) {
					// footer 槽还没挂载时不能把有效下标误报成失效；一旦容器存在，
					// 超出当前条目数的键就是真失效（或对应按钮已被移除）。
					return footerKnown && index >= footerItems.length;
				}
				const entryId = footerEntryIdFromKey(key);
				if (entryId === null) return true;
				// 槽位没挂载或宿主没有暴露条目注册表时无法判定，先不算失效。
				if (!footerKnown || !Array.isArray(footerEntryIdList)) return false;
				return !footerEntryIdList.includes(entryId);
			});
			// 原生模式计数来自官方实际 unpinned 状态；旧模式数当前渲染出的行。
			const hiddenCount = nativeMenu ? hiddenRows.length : visibleHidden.length;
			// 分组里只会出现面板行（底部键自有「底部工具区」那一组），
			// 所以只有有效底部键时就不要渲染它——否则会出现只有标题和
			// 「全部恢复」、一行都没有的空分组。只剩失效键时却必须渲染，
			// 否则那些键永远清不掉（它们在底部那组里也没有对应行）。
			const orphanList = stalePanelHidden.concat(staleFooterHidden, otherHidden);
			const orphanSet = new Set(orphanList);
			const orphanKeys = orphanList.length;
			// 判据要跟着「真的有行被收起来」走，不能只看配置里有没有 panel: 键。
			// 官方 pin store 里被置为 unpinned 的面板同样算收起（见 isCollected 的兜底），
			// 这种条目配置里没有键；若此时仍按 panelHidden 判断，分组不渲染，
			// 该面板既不在「留在侧边栏」也不在「已收进「更多」」里，等于凭空消失且无法恢复。
			const showHiddenGroup =
				term.length > 0
					? visibleHidden.length > 0
					: hiddenRows.length > 0 || orphanKeys > 0;
			// 分组名只在真有面板被收起时叫「已收进「更多」」。
			// 标题要跟真正渲染出来的面板行走：
			// 只剩失效键时不能叫「已收进「更多」」（那里一行面板都没有）。
			const hiddenTitle = hiddenRows.length > 0 ? t("hiddenGroup") : t("hiddenGeneric");
			// 失效键单独说明；底部键的状态已经在底部工具区那组里逐行标出，不重复。
			const staleNote =
				term.length === 0 && orphanKeys > 0
					? t("staleHidden").replace("{n}", String(orphanKeys))
					: null;
			const visibleShown = shown.filter(match);
			const hasAnyHidden = hiddenRows.length > 0 || footerHeldCount > 0 || orphanKeys > 0;
			const ownedCount = typeof pins.ownedIds === "function" ? pins.ownedIds().length : 0;

			return jsxs(
				"div",
				{
					// 原生模式下官方未固定区就在上方，顶部补一条发丝线把「官方列表」和
					// 「插件增强区」分开；旧宿主没有官方区时不画，避免菜单顶端出现孤线。
					className: embedded
						? "dso-settings"
						: nativeMenu
							? "dso-menu dso-menu--native"
							: "dso-menu",
					// 官方 Menu 外层已经有 role="menu"，这里只补一个分组名，
					// 让读屏软件说得出「侧边栏收纳」而不是一串裸按钮。
					role: embedded ? "region" : "group",
					"aria-label": t("title"),
					// 菜单内部点击不该冒泡到官方 Menu 的关闭逻辑
					onPointerDown: (event) => event.stopPropagation(),
					onClick: (event) => event.stopPropagation(),
					children: [
						embedded
							? jsxs("header", {
									className: "dso-settingsHeader",
									children: [
										jsx("h2", { children: t("title") }),
										jsx("p", { children: t("settingsDescription") }),
									],
								})
							: null,
						// 搜索框与错误/加载提示放进一个吸顶头。官方 Menu 的滚动容器是
						// 它自己的 `.scrollable .viewport{overflow-y:auto}`，本插件的
						// `.dso-scroll` 并不滚动——列表一长，搜索框和告警会跟着一起滚走。
						// sticky + 官方分组头填充色让它们始终留在视口顶部。
						jsxs("div", {
							className: "dso-head",
							children: [
								jsx("div", {
									className: "dso-search",
									children: jsx("input", {
										type: "search",
										"data-dso-search": "1",
										value: query,
										autoFocus: true,
										placeholder: t(nativeMenu ? "searchPinned" : "search"),
										"aria-label": t(nativeMenu ? "searchPinned" : "search"),
										onChange: (event) => setQuery(event.target.value),
										onKeyDown: (event) => {
											// 官方 Menu 在 document 上把 Home/End 当成菜单首尾跳转，
											// 输入框里它们必须只移动文本光标；Esc 仍冒泡给官方关闭菜单。
											if (event && ["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)) {
												event.stopPropagation();
											}
										},
										// 这里不接管 Esc：官方 Menu 在更外层用捕获监听处理 Esc
										// 关闭菜单，元素级的 onKeyDown 根本收不到。清空搜索词靠
										// type="search" 自带的清除按钮（×）即可。
									}),
								}),
								// 错误/加载提示固定在搜索框下面、滚动区外面：列表再长也一眼可见。
								nativeState && nativeState.status === "error" && nativeState.pending > 0
									? jsxs("div", {
											className: "dso-persist",
											role: "alert",
											children: [
												jsx("span", {
													children: t("nativeSaveFailed", { n: String(nativeState.pending) }),
												}),
												jsx("button", {
													type: "button",
										role: embedded ? undefined : "menuitem",
													className: "dso-retry",
													onClick: () => {
														if (nativeSync && typeof nativeSync.retry === "function") nativeSync.retry();
													},
													children: t("retrySave"),
												}),
											],
										})
									: nativeState && nativeState.pending > 0
										? jsx("span", {
												className: "dso-srOnly",
												role: "status",
												"aria-live": "polite",
												children: t("nativeSaving", { n: String(nativeState.pending) }),
											})
										: null,
								saveFailed
									? jsx("p", { className: "dso-note dso-error", role: "alert", children: t("saveFailed") })
									: null,
								loading ? jsx("p", { className: "dso-note", role: "status", children: t("loading") }) : null,
								!ready && !loading
									? jsx("p", { className: "dso-note dso-error", role: "status", children: t("unavailable") })
									: null,
								statusText
									? jsx(embedded ? "p" : "span", {
											className: embedded ? "dso-settingsStatus" : "dso-srOnly",
											role: "status",
											"aria-live": "polite",
											children: statusText,
										})
									: null,
							],
						}),
						nativeMenu
							? jsx("p", { className: "dso-note dso-hint", children: t("nativeHint") })
							: null,
						jsxs(
							"div",
							{
								className: "dso-scroll",
								children: [
									showHiddenGroup
										? jsxs(
											"div",
											{
												className: "dso-group",
												children: [
													jsx("div", {
														className: "dso-groupTitle",
														children: jsxs("span", {
															children: [
																hiddenTitle,
																hiddenCount > 0
																	? jsx("span", { className: "dso-count", children: " · " + hiddenCount })
																	: null,
															],
														}),
													}),
													ready
														? jsx("div", {
																className: "dso-titleActions",
																children: [
																	orphanKeys > 0
																		? jsx("button", {
																				type: "button",
										role: embedded ? undefined : "menuitem",
																				className: "dso-restore",
																				onClick: () => {
																					// 只移除已判定失效/无法识别的键，保留有效面板与底部设置。
																					apply(
																						(current) => current.filter((entry) => !orphanSet.has(entry)),
																						() => {
																							setStatusText(t("cleanedStatus"));
																							focusMenuControl("search");
																						}
																					);
																				},
																				children: t("cleanupStale"),
																			})
																		: null,
																	ownedCount > 0 || footerHeldCount > 0
																		? jsx("button", {
																				type: "button",
										role: embedded ? undefined : "menuitem",
																				className: "dso-restore",
																				onClick: () => {
																					// 只移除本插件拥有的面板与有效 footer 键；原生手动取消
																					// 固定但未被接管的条目继续留在官方未固定区。
																					const ownedIdsAtClick =
																						typeof pins.ownedIds === "function"
																							? pins.ownedIds().slice()
																							: [];
																					apply(
																						(current) => {
																							const owned = new Set(ownedIdsAtClick);
																							return current.filter((entry) => {
																								const id = panelIdFromKey(entry);
																								if (id !== null) return !owned.has(id);
																								if (footerIndexFromKey(entry) >= 0) return false;
																								const entryId = footerEntryIdFromKey(entry);
																								if (entryId !== null) {
																									return Array.isArray(footerEntryIdList) && !footerEntryIdList.includes(entryId);
																								}
																								return true;
																							});
																						},
																						() => {
																							if (typeof pins.restoreOwned === "function") pins.restoreOwned();
																							setStatusText(t("restoredOwnedStatus"));
																							focusMenuControl("search");
																						},
																						{ ids: ownedIdsAtClick }
																					);
																				},
																				children: t("restoreOwned"),
																			})
																		: null,
																	jsx("button", {
																		type: "button",
										role: embedded ? undefined : "menuitem",
																		className: "dso-restore",
																		onClick: () => {
																			// 用户明确要求全部恢复：清空配置并把原生手动
																			// 取消固定的面板也一并钉回。
																			apply(
																				[],
																				() => {
																					if (typeof pins.restoreAll === "function") pins.restoreAll();
																					setStatusText(t("restoredAllStatus"));
																					focusMenuControl("search");
																				},
																				{ all: true }
																			);
																		},
																		children: t("restoreAll"),
																	}),
																],
															})
														: null,
													visibleHidden.length > 0
														? jsx("div", { className: "dso-group", children: visibleHidden.map((row) => rowView(row, "hidden")) })
														: null,
													staleNote ? jsx("p", { className: "dso-note", children: staleNote }) : null,
												],
											}
										)
										: term.length > 0
											? null
											: !hasAnyHidden
												? embedded
													? rows.length === 0 && footerItems.length === 0
														? jsx("p", { className: "dso-empty", children: t("settingsEmpty") })
														: null
													: jsx("p", { className: "dso-empty", children: t("noHidden") })
												: null,
									visibleShown.length > 0
										? jsxs(
												"div",
												{
													className: "dso-group",
													children: [
														jsx("div", {
															className: "dso-groupTitle",
															children: jsxs("span", {
																children: [
																	t("shownGroup"),
																	jsx("span", { className: "dso-count", children: " · " + visibleShown.length }),
																],
															}),
														}),
														jsx("div", { className: "dso-group", children: visibleShown.map((row) => rowView(row, "shown")) }),
													],
												}
											)
										: null,
									term.length > 0 &&
									visibleHidden.length === 0 &&
									visibleShown.length === 0 &&
									footerRows.length === 0
										? jsx("p", { className: "dso-empty", children: t("empty") })
										: null,
									footerRows.length > 0
										? jsxs(
											"div",
											{
												className: "dso-group",
												children: [
													jsxs("div", {
														className: "dso-groupTitle",
														children: [
															jsxs("span", {
																children: [
																	t("footerGroup"),
																	jsx("span", { className: "dso-count", children: " · " + footerRows.length }),
																],
															}),
														],
													}),
													// 说明单独占一行，避免较长的双语提示和分组标题挤在
													// 同一个 288px 浮层标题里折成难读的两列。
													jsx("p", { className: "dso-note dso-hint", children: t("footerHint") }),
													jsx("div", {
														className: "dso-group",
														children: footerRows.map((item) => {
															const key = footerKeyOf(item);
															const held = footerHeld(item);
															return jsxs(
																"div",
																{
																	className: "dso-row",
																	key,
																	children: [
																		jsxs("div", {
																			className: "dso-rowMain",
																			title: item.label,
																			children: [
																				jsx("i", {
																					className: "dso-dot",
																					"data-active": held ? "false" : "true",
																					"aria-hidden": "true",
																				}),
																				jsx("span", { children: item.label }),
																			],
																		}),
																		jsx("button", {
																			type: "button",
										role: embedded ? undefined : "menuitem",
																			className: "dso-act",
																			"data-dso-act": held ? "show" : "hide",
																			"data-dso-key": key,
																			disabled: !ready,
																			title: held ? t("show") : t("hide"),
																			"aria-label": held
																				? t("showNamed", { name: item.label })
																				: t("hideNamed", { name: item.label }),
																			onClick: () => setFooterHidden(item, !held),
																			children: held ? t("show") : t("hide"),
																		}),
																	],
																}
															);
														}),
													}),
												],
											}
										)
										: null,
								],
							}
						),
					],
				}
			);
		}

		// 设置页与「更多」菜单共用同一个表单控制器、pin reconciler 和原生写入队列。
		// embedded 只切换呈现方式：使用官方 panels/entryPins 快照展示全部面板，不把
		// 设置页当成菜单，因此每行都可直接切换，而不是只补原生菜单之外的缺口。
		function SettingsPanel(props) {
			return jsx(OverflowMenu, { ...props, embedded: true });
		}

		// 监听底部槽位的 DOM 变动。观察器只建立一次，但每次 flush 都从 form
		// 读取最新配置，绝不捕获首次渲染的 hidden。
		function watchFooterDom(form, readEntryIds) {
			if (typeof MutationObserver !== "function") return () => {};
			let stopped = false;
			let observer;
			let attached;
			let queuedTimer;
			let attachTimer;
			const readHidden = () => {
				const snap = form && typeof form.getSnapshot === "function" ? form.getSnapshot() : undefined;
				return hiddenOf(snap);
			};
			const flush = () => {
				queuedTimer = undefined;
				if (stopped) return;
				applyFooterHidden(readHidden(), typeof readEntryIds === "function" ? readEntryIds() : undefined);
			};
			const attach = () => {
				if (stopped) return;
				const container = footerContainer();
				if (!container) {
					// 槽位可能比本组件晚挂载；持续低频补挂，而不是一次性放弃。
					// 心跳也会调用 attach：已有待执行的补挂定时器时不再叠加。
					if (attachTimer === undefined) {
						attachTimer = setTimeout(() => {
							attachTimer = undefined;
							attach();
						}, 800);
					}
					return;
				}
				if (attachTimer !== undefined) {
					clearTimeout(attachTimer);
					attachTimer = undefined;
				}
				if (container === attached && observer) return;
				if (observer) {
					try {
						observer.disconnect();
					} catch {
						/* 忽略 */
					}
				}
				attached = container;
				observer = new MutationObserver(() => {
					if (stopped || queuedTimer !== undefined) return;
					// setTimeout 在后台标签页只会被节流、不会像 rAF 那样停死。
					queuedTimer = setTimeout(flush, 16);
				});
				try {
					observer.observe(container, { childList: true, subtree: true });
				} catch {
					observer = undefined;
					attached = undefined;
				}
			};
			attach();
			// SidebarRoot 整体重建后旧容器脱离文档；巡检时改挂到新节点。
			const heartbeat = setInterval(() => {
				if (stopped) return;
				if (!attached || attached.isConnected === false) attach();
			}, 1500);
			return () => {
				stopped = true;
				if (queuedTimer !== undefined) clearTimeout(queuedTimer);
				if (attachTimer !== undefined) clearTimeout(attachTimer);
				clearInterval(heartbeat);
				try {
					if (observer) observer.disconnect();
				} catch {
					/* 忽略 */
				}
			};
		}

		// ── 底部工具区：best-effort 隐藏探针 ─────────────────────────────
		// `sidebar.footer.action` 没有官方 pin 机制，只能按渲染顺序对齐 DOM。
		// 探针只当锚点用，真正干活的是 applyFooterHidden —— 它和菜单枚举共用
		// footerItemNodes，保证「看到第几行」和「藏掉第几行」永远是同一行。
		function FooterProbe(props) {
			const overflow = props.overflow || {};
			const form = overflow.form;
			const footerEntryIds = overflow.footerEntryIds;
			const state = useSnapshot(form);
			const hidden = hiddenOf(state);

			// 没有依赖数组：每次渲染都重新对齐一次，配置变化由 useSnapshot 触发。
			react.useEffect(() => {
				applyFooterHidden(hidden, typeof footerEntryIds === "function" ? footerEntryIds() : undefined);
			});

			// 底部条目可能在我们之后才渲染（插件多、条件性返回 null 的条目在数据
			// 到位后才出现）。观察器始终读取 form 的最新值，容器重建后也会改挂。
			react.useEffect(() => watchFooterDom(form, footerEntryIds), [form]);

			// 卸载/禁用插件时把被藏起来的底部按钮还回去。没有这一步，插件一禁用，
			// 那些按钮会一直 display:none 到下次整页刷新。
			react.useEffect(() => () => restoreFooterHidden(), []);

			return jsx("span", { "data-dso-probe": "1", "aria-hidden": "true", style: { display: "none" } });
		}

		// 主面板列表的 DOM 定位与「可见外貌」签名。DSH 的 CSS module 类名带构建
		// hash，所以这里只认后缀 panelGlyph，不写死具体 hash。
		function panelListNav() {
			if (typeof document === "undefined") return undefined;
			const looksLikePanelList = (node) => {
				if (!node || typeof node.querySelectorAll !== "function") return false;
				let buttons = [];
				try {
					buttons = Array.from(node.querySelectorAll("button[aria-label]"));
				} catch {
					return false;
				}
				for (const button of buttons) {
					const glyph = button.firstElementChild;
					const cls = glyph && typeof glyph.className === "string" ? glyph.className : "";
					if (cls.indexOf("panelGlyph") !== -1) return true;
				}
				return false;
			};
			let candidates = [];
			try {
				candidates = Array.from(document.querySelectorAll("nav"));
			} catch {
				return undefined;
			}
			for (const node of candidates) {
				if (looksLikePanelList(node)) return node;
			}
			return undefined;
		}

		function panelDomSignature(nav) {
			if (!nav || typeof nav.querySelectorAll !== "function") return "";
			let buttons = [];
			try {
				buttons = Array.from(nav.querySelectorAll("button[aria-label]"));
			} catch {
				return "";
			}
			// 只比较 DOM 里实际存在哪些可访问按钮。按钮数量相同但身份换了
			// （例如整批节点被替换）也算变化；同步自己造成的增删会在下一轮
			// 收敛为同一签名，不会循环。
			return buttons
				.map((button) => {
					let label = "";
					try {
						label = button.getAttribute("aria-label") || "";
					} catch {
						label = "";
					}
					return label;
				})
				.join("\u0001");
		}

		// ── 挂载 ─────────────────────────────────────────────────────────
		function apply(ctx) {
			ctx.effect(() => {
				if (typeof document === "undefined") return undefined;
				if (document.querySelector("style[data-plugin-css=" + JSON.stringify(CSS_TAG) + "]") !== null) return undefined;
				const tag = document.createElement("style");
				tag.dataset.plugin = NS;
				tag.dataset.pluginCss = CSS_TAG;
				tag.textContent = CSS;
				document.head.appendChild(tag);
				return () => {
					tag.remove();
				};
			}, "dsh-sidebar-overflow: styles");

			// locale 与 configForms 都是启动后期才就位的服务：locale 自己 inject 了
			// remote + configForms，而 configForms 的宿主 ui-settings 挂在 remote →
			// connection 这条重连链下游。把它们写进主条目的 inject，就等于让主条目在
			// 启动末尾的连接事件里再做一次 unload → reload；宿主 boot 检查点恰好在
			// 那个窗口读状态，就会读到 LOADING 并判定 "entry did not activate"，
			// 整个 UI 挂载随之中止。
			// 所以改成子纤维注入：主条目只依赖稳定的 slots，服务到齐后子纤维自己加载，
			// 中途的 load/unload 抖动不再波及主条目。
			ctx.inject(["locale", "configForms"], (sub) => {
				const boundT = sub.locale.bind(NS);
				const t = (key, params) => {
					let language = "";
					try {
						let active;
						if (sub.locale && typeof sub.locale.getSnapshot === "function") {
							const snapshot = sub.locale.getSnapshot();
							active = snapshot && snapshot.active;
						}
						if (active === undefined && sub.locale && sub.locale.snapshot) {
							active = sub.locale.snapshot.active;
						}
						language = typeof active === "string" ? active.toLowerCase().split("-")[0] : "";
					} catch {
						language = "";
					}
					const dictionary = Object.prototype.hasOwnProperty.call(DICTIONARIES, language)
						? DICTIONARIES[language]
						: language === "" || language === "en"
							? en
							: undefined;
					if (dictionary && Object.prototype.hasOwnProperty.call(dictionary, key)) {
						const template = dictionary[key];
						if (!params) return template;
						return template.replace(/\{(\w+)\}/g, (match, name) =>
							name in params ? String(params[name]) : match
						);
					}
					return boundT(key, params);
				};
				let dictionaryWarningShown = false;
				sub.effect(
					() =>
						registerDictionaries(sub.locale, NS, DICTIONARIES, (_language, error) => {
							if (dictionaryWarningShown) return;
							dictionaryWarningShown = true;
							if (typeof console !== "undefined" && typeof console.warn === "function") {
								console.warn("[dsh-sidebar-overflow] locale dictionary already present; using local fallback", error);
							}
						}),
					"dsh-sidebar-overflow: dictionaries"
				);

				const form = sub.configForms.get(NS);
				const pins = createPinReconciler(sub);
				const footerEntryIds = () => footerSlotEntryIds(sub.slots);
				const nativeSync = {
					store: createLocalStore({ status: "idle", pending: 0, attempt: 0 }),
					retry() {},
					reconcile() {},
				};

				// 启动恢复：不等菜单打开，直接拿官方 setPinned 把配置回放进去。
				// 这里的三个时序陷阱都必须兜住，否则表现就是「重启后全显示，点一下才生效」：
				//  1) 官方 pin store 是纯内存的（sidebar 每次 apply 都新建 unpinned 存储），
				//     sidebar 条目重建一次，我们回放进去的 pin 就全丢；
				//  2) sidebar 槽位、panellist 列表都可能比我们晚注册，早跑一次 sync 拿到
				//     的是空列表，之后没人再叫我们；
				//  3) 面板列表变化（其它插件后注册）不会触发 sidebar 槽位的订阅。
				// 所以：订阅 slots + form + hooks.panels，再加一段退避重试与低频巡检。
				sub.effect(() => {
					let stopped = false;
					let retryTimer;
					let retry = 0;
					let reportedError = false;
					let panelsStore;
					let offPanels;
					let entryPinsRef;
					let offEntryPins;
					let entryPinsSnapshot;
					let observedNav;
					let panelObserver;
					let panelSignature = "";
					let queuedPanelTimer;
					let persistTimer;
					let persistInFlight = false;
					let persistAttempt = 0;
					let persistFailed = false;
					const pendingNative = new Map();
					const disposers = [];

					const reportError = (error) => {
						if (reportedError || typeof console === "undefined" || typeof console.warn !== "function") return;
						reportedError = true;
						console.warn("[dsh-sidebar-overflow] sidebar sync failed; will retry", error);
					};

					const sync = () => {
						if (stopped) return false;
						const snap = form && typeof form.getSnapshot === "function" ? form.getSnapshot() : undefined;
						if (!snap || snap.status !== "ready") return false;
						const hidden = hiddenOf(snap);
						const pinsDone = pins.apply(hidden);
						let footerDone = true;
						// 只有配置里真的有 footer: 键时，底部条目没就位才算未完成。
						// 否则「本来就没有底部条目」会把重试预算一直卡住。
						if (hidden.some(isFooterKey)) {
							footerDone = applyFooterHidden(hidden, footerEntryIds());
						} else {
							applyFooterHidden(hidden, footerEntryIds());
						}
						const done = Boolean(pinsDone) && footerDone !== false;
						if (done) retry = 0;
						return done;
					};

					const safeSync = () => {
						if (stopped) return false;
						try {
							const done = sync();
							if (done) reportedError = false;
							return done;
						} catch (error) {
							reportError(error);
							return false;
						}
					};

					// hooks.panels 属于某一次 sidebar 实例；SidebarRoot 重建后会换成
					// 新的 store。旧实现只订阅一次，重建后订阅仍挂在废弃 store 上。
					// 这里按 store 身份重订，旧订阅先释放。
					const refreshPanelsSubscription = () => {
						if (stopped) return;
						const face = grabSidebarControls(sub);
						const store = face && face.hooks && face.hooks.panels;
						if (store === panelsStore) return;
						if (typeof offPanels === "function") {
							try {
								offPanels();
							} catch {
								/* 旧 store 已销毁 */
							}
						}
						offPanels = undefined;
						panelsStore = store;
						if (!store || typeof store.subscribe !== "function") return;
						try {
							const off = store.subscribe(() => {
								if (stopped) return;
								if (!safeSync()) scheduleRetry();
								connectPanelWatch();
							});
							if (typeof off === "function") offPanels = off;
						} catch {
							panelsStore = undefined;
						}
					};

					const publishPersistence = () => {
						const pending = pendingNative.size;
						let status = "idle";
						if (pending > 0) {
							if (persistInFlight) status = persistAttempt > 0 ? "retrying" : "saving";
							else if (persistFailed) status = "error";
							else status = "saving";
						}
						nativeSync.store.set({ status, pending, attempt: persistAttempt });
					};

					const clearSatisfiedOverrides = (hidden) => {
						const list = Array.isArray(hidden) ? hidden : [];
						for (const [id, want] of [...pendingNative]) {
							if (list.includes("panel:" + id) === want) pendingNative.delete(id);
						}
					};

					const schedulePersistence = (delay) => {
						if (stopped) return;
						if (persistTimer !== undefined) clearTimeout(persistTimer);
						persistTimer = setTimeout(() => {
							persistTimer = undefined;
							void drainNativePersistence();
						}, delay);
					};

					// 原生方向的待保存覆盖统一在这里落盘：
					//   want=true  → 用户原生取消固定，加入 panel:<id>
					//   want=false → 用户原生固定回来，移除 panel:<id>
					// pendingNative 按 id 合并，最后一次用户意图生效；失败保留 Map 并指数退避，
					// 手动重试/新事件会立即再排一次。每次任务都基于队列里的最新 form 快照。
					async function drainNativePersistence() {
						if (stopped || persistInFlight || pendingNative.size === 0) return;
						persistInFlight = true;
						publishPersistence();
						const result = await enqueueWrite(form, async () => {
							if (stopped) return { ok: false, hidden: undefined };
							const snap = form && typeof form.getSnapshot === "function" ? form.getSnapshot() : undefined;
							if (!snap || snap.status !== "ready" || !snap.writable) {
								return { ok: false, hidden: undefined };
							}
							const latest = hiddenOf(snap);
							let next = [...latest];
							for (const [id, want] of pendingNative) {
								const key = "panel:" + id;
								const index = next.indexOf(key);
								if (want && index < 0) next.push(key);
								else if (!want && index >= 0) next = next.filter((entry) => entry !== key);
							}
							const changed =
								next.length !== latest.length || next.some((entry, index) => entry !== latest[index]);
							if (!changed) return { ok: true, hidden: latest, changed: false };
							const ok = await writeHidden(form, next);
							return { ok, hidden: next, changed: ok };
						}).catch(() => ({ ok: false, hidden: undefined }));
						if (stopped) return;
						persistInFlight = false;
						if (result && result.ok) {
							const currentHidden =
								result.changed && Array.isArray(result.hidden)
									? result.hidden
									: hiddenOf(form.getSnapshot());
							clearSatisfiedOverrides(currentHidden);
							persistAttempt = 0;
							persistFailed = false;
							const pending = pendingNative.size;
							nativeSync.store.set({ status: pending > 0 ? "saving" : "idle", pending, attempt: 0 });
							if (pending > 0) schedulePersistence(0);
						} else {
							persistAttempt += 1;
							persistFailed = true;
							publishPersistence();
							const delay = Math.min(400 * Math.pow(2, persistAttempt - 1), 5000);
							schedulePersistence(delay);
						}
					}

					const queueNativePreference = (id, wantHidden) => {
						pendingNative.set(id, wantHidden);
						publishPersistence();
						schedulePersistence(0);
					};

					// 菜单里的显式写入是用户最新意图：如果它覆盖了某个尚未落盘的
					// 原生方向，取消该保护并把 pending 从队列移除，避免后台又改回去。
					nativeSync.reconcile = (hidden, before, options = {}) => {
						if (stopped || !Array.isArray(hidden)) return;
						for (const [id, want] of [...pendingNative]) {
							const key = "panel:" + id;
							const actual = hidden.includes(key);
							// 只有本次写入实际触及该 id 时才视为用户覆盖。切换底部按钮、
							// 清理别的孤儿键或收起另一张面板，不能误伤尚未落盘的原生操作。
							let touched = false;
							if (options && options.all === true) touched = true;
							else if (options && Array.isArray(options.ids)) touched = options.ids.includes(id);
							else if (Array.isArray(before)) touched = before.includes(key) !== actual;
							else touched = true;
							if (!touched) continue;
							if (actual !== want) pins.cancelNative(id);
							pendingNative.delete(id);
						}
						if (pendingNative.size === 0 && persistTimer !== undefined) {
							clearTimeout(persistTimer);
							persistTimer = undefined;
						}
						publishPersistence();
					};

					nativeSync.retry = () => {
						if (stopped || pendingNative.size === 0) return;
						if (persistTimer !== undefined) {
							clearTimeout(persistTimer);
							persistTimer = undefined;
						}
						persistFailed = false;
						if (persistInFlight) {
							publishPersistence();
							return;
						}
						void drainNativePersistence();
					};

					// 同一官方 store 上的变化才视为用户操作。新加入 unpinned = 用户原生
					// 取消固定（接管为 owned 并排队写入 hidden）；从 unpinned 移除 = 用户
					// 原生固定回来（仅对 owned 项交出所有权并排队移除 hidden）。
					const onEntryPinsChange = () => {
						if (stopped || !entryPinsRef || entryPinsRef !== currentEntryPinsStore()) return;
						let value;
						try {
							value = entryPinsRef.getSnapshot();
						} catch {
							return;
						}
						if (!Array.isArray(value)) return;
						if (entryPinsSnapshot) {
							const restored = [];
							for (const id of entryPinsSnapshot) {
								if (!value.includes(id) && pins.isOwned(id)) restored.push(id);
							}
							if (restored.length && pins.nativeRestored(restored)) {
								for (const id of restored) queueNativePreference(id, false);
							}
							for (const id of value) {
								if (entryPinsSnapshot.has(id) || pins.isOwned(id)) continue;
								if (pins.nativeAdopted(id)) queueNativePreference(id, true);
							}
						}
						entryPinsSnapshot = new Set(value);
					};

					function currentEntryPinsStore() {
						const face = grabSidebarControls(sub);
						const store = face && face.hooks && face.hooks.entryPins;
						return store && typeof store.getSnapshot === "function" && typeof store.subscribe === "function"
							? store
							: undefined;
					}

					const refreshEntryPinsSubscription = () => {
						if (stopped) return;
						const store = currentEntryPinsStore();
						if (store === entryPinsRef && (offEntryPins || !store)) return;
						if (typeof offEntryPins === "function") {
							try {
								offEntryPins();
							} catch {
								/* 旧 store 已销毁 */
							}
						}
						offEntryPins = undefined;
						entryPinsRef = store;
						entryPinsSnapshot = undefined;
						if (!store) return;
						try {
							const value = store.getSnapshot();
							entryPinsSnapshot = Array.isArray(value) ? new Set(value) : undefined;
							const off = store.subscribe(onEntryPinsChange);
							if (typeof off === "function") offEntryPins = off;
						} catch {
							entryPinsRef = undefined;
							entryPinsSnapshot = undefined;
						}
					};

					const disconnectPanelWatch = () => {
						if (queuedPanelTimer !== undefined) {
							clearTimeout(queuedPanelTimer);
							queuedPanelTimer = undefined;
						}
						if (panelObserver) {
							try {
								panelObserver.disconnect();
							} catch {
								/* 旧节点已移除 */
							}
						}
						panelObserver = undefined;
						observedNav = undefined;
						panelSignature = "";
					};

					const flushPanelDom = () => {
						queuedPanelTimer = undefined;
						if (stopped) return;
						const nav = panelListNav();
						if (!nav) return;
						if (nav !== observedNav) {
							connectPanelWatch();
							if (!safeSync()) scheduleRetry();
							return;
						}
						const nextSignature = panelDomSignature(nav);
						if (nextSignature === panelSignature) return;
						panelSignature = nextSignature;
						if (!safeSync()) scheduleRetry();
					};

					// DOM 兜底：slots 通知只覆盖注册表变化，覆盖不到 SidebarRoot 重渲染
					// 后 pin store 重建、按钮整批替换。观察 nav 的按钮签名而不是只数数量，
					// 数量相同但身份换了也能发现；nav 被整体替换时重新挂载观察器。
					const connectPanelWatch = () => {
						if (stopped || typeof MutationObserver !== "function" || typeof document === "undefined") return;
						const nav = panelListNav();
						if (!nav) {
							if (observedNav) disconnectPanelWatch();
							return;
						}
						if (nav === observedNav && panelObserver) return;
						disconnectPanelWatch();
						observedNav = nav;
						panelSignature = panelDomSignature(nav);
						panelObserver = new MutationObserver(() => {
							if (stopped || queuedPanelTimer !== undefined) return;
							queuedPanelTimer = setTimeout(flushPanelDom, 16);
						});
						try {
							panelObserver.observe(nav, { childList: true, subtree: true });
						} catch {
							panelObserver = undefined;
							observedNav = undefined;
						}
					};

					// 退避重试：120ms 起，最多 12 次（约 5s），专治「重启后槽位还没就位」。
					const scheduleRetry = () => {
						if (stopped || retry >= 12 || retryTimer !== undefined) return;
						const delay = Math.min(120 * Math.pow(1.6, retry), 1500);
						retry += 1;
						retryTimer = setTimeout(() => {
							retryTimer = undefined;
							if (stopped) return;
							refreshPanelsSubscription();
							refreshEntryPinsSubscription();
							connectPanelWatch();
							if (!safeSync()) scheduleRetry();
						}, delay);
					};

					const onSlotsChange = () => {
						if (stopped) return;
						refreshPanelsSubscription();
						refreshEntryPinsSubscription();
						connectPanelWatch();
						if (!safeSync()) scheduleRetry();
					};
					if (typeof sub.slots.subscribe === "function") {
						for (const slotName of ["sidebar", PANEL_SLOT]) {
							try {
								const off = sub.slots.subscribe(slotName, onSlotsChange);
								if (typeof off === "function") disposers.push(off);
							} catch {
								/* 单个槽位订阅失败时还有巡检兜底 */
							}
						}
					}
					if (form && typeof form.subscribe === "function") {
						try {
							const off = form.subscribe(onSlotsChange);
							if (typeof off === "function") disposers.push(off);
						} catch {
							/* 同上 */
						}
					}

					refreshPanelsSubscription();
					refreshEntryPinsSubscription();
					connectPanelWatch();
					if (!safeSync()) scheduleRetry();

					// React 的首次提交可能晚于 store 就位。额外做几次轻量对齐，
					// 让观察器在 DOM 出现后尽快挂上；全部幂等，失败还有巡检。
					for (const delay of [120, 400, 1000, 2500]) {
						const timer = setTimeout(() => {
							if (stopped) return;
							refreshPanelsSubscription();
							refreshEntryPinsSubscription();
							connectPanelWatch();
							if (!safeSync()) scheduleRetry();
						}, delay);
						disposers.push(() => clearTimeout(timer));
					}

					// 低频巡检：pin store 被官方重建（sidebar unload→reload）后，
					// 订阅可能整体失效而没有任何通知。巡检代价极小（只比内存数组）。
					const patrol = setInterval(() => {
						if (stopped) return;
						refreshPanelsSubscription();
						refreshEntryPinsSubscription();
						connectPanelWatch();
						if (!safeSync()) scheduleRetry();
					}, 4000);

					// 从后台切回前台时补一次：Electron 里标签页被挂起过，
					// 期间的通知可能整段丢失。
					const onVisible = () => {
						if (stopped) return;
						if (document.visibilityState === "visible") {
							refreshPanelsSubscription();
							refreshEntryPinsSubscription();
							connectPanelWatch();
							safeSync();
						}
					};
					if (typeof document !== "undefined" && document.addEventListener) {
						document.addEventListener("visibilitychange", onVisible);
						disposers.push(() => document.removeEventListener("visibilitychange", onVisible));
					}

					return () => {
						stopped = true;
						if (retryTimer !== undefined) clearTimeout(retryTimer);
						if (persistTimer !== undefined) clearTimeout(persistTimer);
						persistTimer = undefined;
						pendingNative.clear();
						nativeSync.retry = () => {};
						nativeSync.reconcile = () => {};
						nativeSync.store.set({ status: "idle", pending: 0, attempt: 0 });
						clearInterval(patrol);
						disconnectPanelWatch();
						if (typeof offEntryPins === "function") {
							try {
								offEntryPins();
							} catch {
								/* 忽略 */
							}
						}
						if (typeof offPanels === "function") {
							try {
								offPanels();
							} catch {
								/* 旧 store 已销毁 */
							}
							offPanels = undefined;
						}
						for (const off of disposers) {
							try {
								if (typeof off === "function") off();
							} catch {
								/* 忽略 */
							}
						}
						// 停用/卸载时只还原本插件收起的条目，不碰用户自己取消固定的面板。
						try {
							pins.release();
						} catch {
							/* 忽略 */
						}
						try {
							restoreFooterHidden();
						} catch {
							/* 忽略 */
						}
					};
				}, "dsh-sidebar-overflow: restore pins");

				const injection = () => ({
					overflow: { form, ctx: sub, pins, nativeSync, nativeMenu: hasNativeCustomization(sub), footerEntryIds, t },
				});

				// 菜单内容：注册进官方「更多」菜单，同时因为这个槽位非空，
				// 官方「更多」按钮才会出现。
				sub.effect(
					() =>
						sub.configForms.whileServed([NS], () =>
							registerSlotEntry(
								sub,
								MENU_SLOT,
								{
									id: "dsh-sidebar-overflow.menu",
									// 官方 entry-customization 的 order 为默认 0；排在其后，
									// 让原生未固定入口/固定按钮先出现，本插件补足增强能力。
									order: 1000,
									locale: NS,
									inject: injection,
								},
								OverflowMenu
							)
						),
					"dsh-sidebar-overflow: more menu"
				);

				// 底部工具区探针
				sub.effect(
					() =>
						sub.configForms.whileServed([NS], () =>
							registerSlotEntry(
								sub,
								FOOTER_SLOT,
								{
									id: "dsh-sidebar-overflow.probe",
									order: 100000,
									locale: NS,
									inject: injection,
								},
								FooterProbe
							)
						),
					"dsh-sidebar-overflow: footer probe"
				);

				// 官方「设置」页的独立分区。与「更多」菜单共享同一个 form、pins 与
				// nativeSync；任一处切换，另一处和左侧栏立即同步。同样等待槽位声明，
				// 避免 settings.section 尚未出现时把子纤维拖垮。
				sub.effect(
					() =>
						sub.configForms.whileServed([NS], () =>
							registerSlotEntry(
								sub,
								"settings.section",
								{
									id: "dsh-sidebar-overflow",
									order: 70,
									label: () => t("title"),
									locale: NS,
									inject: injection,
								},
								SettingsPanel
							)
						),
					"dsh-sidebar-overflow: settings section"
				);
			});
		}

		exports.apply = apply;
		exports.inject = inject;
		if (typeof globalThis !== "undefined" && globalThis.__DSH_SIDEBAR_OVERFLOW_TEST__ === true) {
			// 自动化测试入口：只在测试上下文显式打开时挂载，正常运行不暴露全局。
			exports.__testing = {
				NS,
				zh,
				en,
				ja,
				es,
				fr,
				de,
				ru,
				pt,
				DICTIONARIES,
				normalizeHiddenValue,
				hiddenOf,
				toggleKey,
				panelIdFromKey,
				footerIndexFromKey,
				footerEntryIdFromKey,
				isFooterKey,
				footerSlotEntryIds,
				registerDictionaries,
				footerItemNodes,
				footerItems,
				footerContainer,
				footerLabel,
				visibleTextOf,
				applyFooterHidden,
				restoreFooterHidden,
				watchFooterDom,
				readFooterItems,
				grabSidebarControls,
				createPinReconciler,
				hasNativeCustomization,
				focusMenuControl,
				panelListNav,
				panelDomSignature,
				useSnapshot,
				enqueueWrite,
				writeHidden,
				OverflowMenu,
				SettingsPanel,
				readSidebarRows,
				FooterProbe,
			};
		}
		return module.exports;
	},
});
