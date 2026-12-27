import { z } from 'zod';

export const WindowIdSchema = z.number().int().positive();
export const TabIdSchema = z.string().min(1).max(64);

export const NewWindowSchema = z.object({
  mode: z.enum(['normal', 'private', 'tor']),
  initialUrl: z.string().max(4096).optional()
});

export const WindowMetricsSchema = z.object({
  windowId: WindowIdSchema,
  topOffset: z.number().min(0).max(600),
  overlayOpen: z.boolean()
});

export const TabNewSchema = z.object({
  windowId: WindowIdSchema,
  url: z.string().max(4096).optional()
});

export const TabActionSchema = z.object({
  windowId: WindowIdSchema,
  tabId: TabIdSchema
});

export const TabNavigateSchema = z.object({
  windowId: WindowIdSchema,
  tabId: TabIdSchema.optional(),
  input: z.string().max(4096)
});

export const TabReorderSchema = z.object({
  windowId: WindowIdSchema,
  fromIndex: z.number().int().min(0),
  toIndex: z.number().int().min(0)
});

export const TabZoomSchema = z.object({
  windowId: WindowIdSchema,
  delta: z.number().min(-2).max(2)
});

export const TabFindSchema = z.object({
  windowId: WindowIdSchema,
  text: z.string().max(512),
  forward: z.boolean().optional(),
  matchCase: z.boolean().optional(),
  findNext: z.boolean().optional()
});

export const BookmarkAddSchema = z.object({
  title: z.string().min(1).max(512),
  url: z.string().min(1).max(4096),
  folderId: z.number().int().positive().nullable().optional(),
  favicon: z.string().max(4096).optional()
});

export const BookmarkUpdateSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(512),
  url: z.string().min(1).max(4096),
  folderId: z.number().int().positive().nullable().optional()
});

export const BookmarkReorderSchema = z.object({
  id: z.number().int().positive(),
  newPosition: z.number().int().min(0)
});

export const BookmarkFolderSchema = z.object({
  name: z.string().min(1).max(120),
  parentId: z.number().int().positive().nullable().optional()
});

export const HistoryClearRangeSchema = z.enum(['hour', '24h', '7d', 'all']).optional();
export const HistoryDeleteIdSchema = z.number().int().positive();

export const DownloadActionSchema = z.object({
  id: z.string().min(1).max(128),
  action: z.enum(['pause', 'resume', 'cancel', 'retry', 'open', 'show'])
});

export const PermissionRespondSchema = z.object({
  requestId: z.string().min(1).max(64),
  decision: z.enum(['allow', 'block', 'allow-once']),
  remember: z.boolean().default(true)
});

export const PermissionUpdateSchema = z.object({
  id: z.number().int().positive(),
  decision: z.enum(['allow', 'block'])
});

export const ProtocolRespondSchema = z.object({
  requestId: z.string().min(1).max(64),
  allow: z.boolean()
});

export const ClearDataSchema = z.object({
  history: z.boolean(),
  cookies: z.boolean(),
  cache: z.boolean(),
  siteData: z.boolean().default(false),
  downloads: z.boolean(),
  range: z.enum(['hour', '24h', '7d', 'all']).default('all')
});

export const ProceedHttpOnceSchema = z.object({
  windowId: WindowIdSchema,
  url: z.string().min(1).max(4096)
});

export const CosmeticRuleSchema = z.object({
  hostname: z.string().min(1).max(255),
  selector: z.string().min(1).max(512)
});

export const TabSwitchIndexSchema = z.object({
  windowId: WindowIdSchema,
  index: z.number().int().min(0).max(8)
});

export const TabSwitchRelativeSchema = z.object({
  windowId: WindowIdSchema,
  delta: z.union([z.literal(1), z.literal(-1)])
});

export const OmniboxSuggestSchema = z.object({
  windowId: WindowIdSchema,
  query: z.string().max(512)
});

export const ShortcutAddSchema = z.object({
  title: z.string().min(1).max(120),
  url: z.string().min(1).max(2048)
});

export const ShortcutUpdateSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(120),
  url: z.string().min(1).max(2048)
});

export const ShortcutIdSchema = z.number().int().positive();

export const TorBridgeLineSchema = z
  .string()
  .min(4)
  .max(512)
  .refine((val) => !/[\r\n\0]/.test(val), 'Bridge line must not contain newlines or control characters')
  .refine(
    (val) => /^(obfs4|snowflake|webtunnel|meek_lite)\s+\S+/i.test(val.trim()) || /^\d{1,3}(\.\d{1,3}){3}:\d+/.test(val.trim()),
    'Bridge line must start with a valid transport (obfs4, snowflake, webtunnel, meek_lite) or IP:port'
  );

export const TorSettingsSchema = z.object({
  mode: z.enum(['auto', 'bundled', 'external']).optional(),
  socksHost: z.string().min(1).max(255).refine((v) => !/[\r\n\s]/.test(v), 'Invalid SOCKS host').optional(),
  socksPort: z.number().int().min(1024).max(65535).optional(),
  controlPort: z.number().int().min(1024).max(65535).optional(),
  controlPassword: z.string().max(256).refine((v) => !/[\r\n]/.test(v)).optional(),
  binaryPath: z.string().max(1024).refine((v) => !/[\r\n]/.test(v)).optional(),
  useBridges: z.boolean().optional(),
  bridges: z.array(TorBridgeLineSchema).max(50).optional()
});

export const CustomSearchEngineSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  queryUrl: z
    .string()
    .min(8)
    .max(2048)
    .refine((val) => /^https?:\/\//i.test(val.trim()), 'Search engine URL must start with http:// or https://')
    .refine((val) => val.includes('%s'), 'Search engine URL template must contain %s placeholder')
});

export const ExtensionLoadSchema = z
  .object({
    path: z.string().min(1).max(1024).optional()
  })
  .optional();

export const ExtensionToggleSchema = z.object({
  id: z.string().min(1).max(128),
  enabled: z.boolean()
});

export const ExtensionIdSchema = z.string().min(1).max(128);

export const GeneralSettingsSchema = z.object({
  searchEngine: z.enum(['duckduckgo', 'startpage', 'brave', 'google', 'custom']).optional(),
  customSearchUrl: z.string().max(2048).optional(),
  customSearchEngineId: z.string().max(64).optional(),
  customSearchEngines: z.array(CustomSearchEngineSchema).max(30).optional(),
  homepage: z.string().max(2048).optional(),
  language: z.string().min(2).max(16).optional(),
  restoreSessionOnStartup: z.boolean().optional(),
  startupBehavior: z.enum(['restore', 'newtab', 'homepage']).optional(),
  showBookmarksBar: z.boolean().optional(),
  showHomeButton: z.boolean().optional()
});

export const PerformanceSettingsSchema = z.object({
  tabSuspensionEnabled: z.boolean().optional(),
  tabSuspensionMinutes: z.number().int().min(0).max(1440).optional(),
  hardwareAcceleration: z.boolean().optional()
});

export const DownloadsSettingsSchema = z.object({
  defaultPath: z.string().max(1024).optional(),
  askWhereToSave: z.boolean().optional()
});

export const PartialSettingsSchema = z.record(z.unknown());
