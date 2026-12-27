export const IPC = {
  // Window & Chrome
  WINDOW_INIT: 'window:init',
  WINDOW_NEW: 'window:new',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_FULLSCREEN: 'window:fullscreen',
  WINDOW_CHROME_METRICS: 'window:chrome-metrics',
  WINDOW_SET_DEFAULT_BROWSER: 'window:set-default-browser',

  // Tabs
  TAB_NEW: 'tab:new',
  TAB_CLOSE: 'tab:close',
  TAB_SWITCH: 'tab:switch',
  TAB_SWITCH_INDEX: 'tab:switch-index',
  TAB_SWITCH_RELATIVE: 'tab:switch-relative',
  TAB_DUPLICATE: 'tab:duplicate',
  TAB_PIN: 'tab:pin',
  TAB_MUTE: 'tab:mute',
  TAB_REORDER: 'tab:reorder',
  TAB_RESTORE_CLOSED: 'tab:restore-closed',
  TAB_NAVIGATE: 'tab:navigate',
  TAB_BACK: 'tab:back',
  TAB_FORWARD: 'tab:forward',
  TAB_RELOAD: 'tab:reload',
  TAB_STOP: 'tab:stop',
  TAB_ZOOM: 'tab:zoom',
  TAB_FIND: 'tab:find',
  TAB_STOP_FIND: 'tab:stop-find',
  TAB_FOUND_IN_PAGE: 'tab:found-in-page',
  TAB_PRINT: 'tab:print',
  TAB_SAVE_PDF: 'tab:save-pdf',
  TAB_DEVTOOLS: 'tab:devtools',
  TAB_READER_TOGGLE: 'tab:reader-toggle',
  TAB_UNSUSPEND: 'tab:unsuspend',
  TABS_UPDATED: 'tabs:updated',
  TAB_LOAD_ERROR: 'tab:load-error',
  TAB_READER_DATA: 'tab:reader-data',
  TAB_UNRESPONSIVE: 'tab:unresponsive',
  TAB_SET_SPACE: 'tab:set-space',
  SPACE_SWITCH: 'space:switch',
  SPLIT_VIEW_TOGGLE: 'split:toggle',
  SPLIT_VIEW_SET_RATIO: 'split:set-ratio',
  SPLIT_VIEW_UPDATED: 'split:updated',

  // New Tab Shortcuts (SQLite persisted)
  SHORTCUTS_GET: 'shortcuts:get',
  SHORTCUTS_ADD: 'shortcuts:add',
  SHORTCUTS_UPDATE: 'shortcuts:update',
  SHORTCUTS_REMOVE: 'shortcuts:remove',

  // Omnibox & Suggestions
  OMNIBOX_SUGGEST: 'omnibox:suggest',

  // Remote Config, Banners, Updater & Telemetry
  REMOTE_CONFIG_GET: 'remote:get-config',
  REMOTE_CONFIG_UPDATED: 'remote:config-updated',
  REMOTE_BANNER_DISMISS: 'remote:banner-dismiss',
  REMOTE_BANNER_DISMISSED_GET: 'remote:banner-dismissed-get',
  UPDATER_GET_STATUS: 'updater:get-status',
  UPDATER_STATUS_UPDATED: 'updater:status-updated',
  UPDATER_START_DOWNLOAD: 'updater:start-download',
  UPDATER_RESTART_INSTALL: 'updater:restart-install',
  UPDATER_DISMISS: 'updater:dismiss',

  // Adblocker & Element Picker
  ADBLOCK_GET_STATS: 'adblock:get-stats',
  ADBLOCK_TOGGLE_SITE: 'adblock:toggle-site',
  ADBLOCK_UPDATE_LISTS: 'adblock:update-lists',
  ADBLOCK_ELEMENT_PICKER_START: 'adblock:element-picker-start',
  ADBLOCK_ELEMENT_PICKED: 'adblock:element-picked',
  ADBLOCK_ADD_COSMETIC_RULE: 'adblock:add-cosmetic-rule',
  ADBLOCK_GET_COSMETIC_RULES: 'adblock:get-cosmetic-rules',
  ADBLOCK_DELETE_COSMETIC_RULE: 'adblock:delete-cosmetic-rule',
  ADBLOCK_STATS_UPDATED: 'adblock:stats-updated',

  // Settings & Clear Data
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_RESET: 'settings:reset',
  SETTINGS_UPDATED: 'settings:updated',
  PRIVACY_CLEAR_DATA: 'privacy:clear-data',
  PRIVACY_PROCEED_HTTP_ONCE: 'privacy:proceed-http-once',

  // Permissions & Protocol Prompts
  PERMISSION_GET_ALL: 'permission:get-all',
  PERMISSION_UPDATE: 'permission:update',
  PERMISSION_REVOKE: 'permission:revoke',
  PERMISSION_PROMPT: 'permission:prompt',
  PERMISSION_RESPOND: 'permission:respond',
  PROTOCOL_PROMPT: 'protocol:prompt',
  PROTOCOL_RESPOND: 'protocol:respond',

  // Bookmarks, History, Downloads, Extensions
  BOOKMARKS_GET: 'bookmarks:get',
  BOOKMARKS_ADD: 'bookmarks:add',
  BOOKMARKS_UPDATE: 'bookmarks:update',
  BOOKMARKS_REMOVE: 'bookmarks:remove',
  BOOKMARKS_REORDER: 'bookmarks:reorder',
  BOOKMARKS_ADD_FOLDER: 'bookmarks:add-folder',
  BOOKMARKS_DELETE_FOLDER: 'bookmarks:delete-folder',
  BOOKMARKS_IMPORT_HTML: 'bookmarks:import-html',
  BOOKMARKS_EXPORT_HTML: 'bookmarks:export-html',
  BOOKMARKS_UPDATED: 'bookmarks:updated',

  HISTORY_GET: 'history:get',
  HISTORY_SEARCH: 'history:search',
  HISTORY_DELETE_ITEM: 'history:delete-item',
  HISTORY_CLEAR: 'history:clear',
  HISTORY_TOP_SITES: 'history:top-sites',

  DOWNLOADS_GET: 'downloads:get',
  DOWNLOADS_ACTION: 'downloads:action',
  DOWNLOADS_SELECT_DIR: 'downloads:select-dir',
  DOWNLOADS_UPDATED: 'downloads:updated',

  EXTENSIONS_GET: 'extensions:get',
  EXTENSIONS_LOAD_UNPACKED: 'extensions:load-unpacked',
  EXTENSIONS_TOGGLE: 'extensions:toggle',
  EXTENSIONS_RELOAD: 'extensions:reload',
  EXTENSIONS_REMOVE: 'extensions:remove',

  SYSTEM_GET_VERSIONS: 'system:get-versions',
  SYSTEM_GET_LICENSES: 'system:get-licenses',
  APP_RELAUNCH: 'app:relaunch',

  // Shortcuts / UI Events
  SHORTCUT_TRIGGERED: 'shortcut:triggered'
} as const;
