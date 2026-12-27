import { z } from 'zod';

export const WindowIdSchema = z.number().int().positive();
export const TabIdSchema = z.string().min(1).max(64);

export const NewWindowSchema = z.object({
  mode: z.enum(['normal', 'private']),
  initialUrl: z.string().max(4096).optional()
});

export const WindowMetricsSchema = z.object({
  windowId: WindowIdSchema,
  topOffset: z.number().min(0).max(600),
  leftOffset: z.number().min(0).max(600).default(0),
  overlayOpen: z.boolean()
});

export const TabNewSchema = z.object({
  windowId: WindowIdSchema,
  url: z.string().max(4096).optional(),
  spaceId: z.enum(['personal', 'work', 'fun']).optional()
});

export const SpaceSwitchSchema = z.object({
  windowId: WindowIdSchema,
  spaceId: z.enum(['personal', 'work', 'fun'])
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

export const TabSpaceSchema = z.object({
  windowId: WindowIdSchema,
  tabId: TabIdSchema,
  spaceId: z.enum(['personal', 'work', 'fun'])
});

export const SplitViewToggleSchema = z.object({
  windowId: WindowIdSchema,
  secondaryTabId: TabIdSchema.nullable().optional()
});

export const SplitViewRatioSchema = z.object({
  windowId: WindowIdSchema,
  ratio: z.number().min(0.2).max(0.8)
});

export const TelemetrySettingsSchema = z.object({
  enabled: z.boolean().optional(),
  allowLiveAdminThemes: z.boolean().optional(),
  serverUrl: z
    .string()
    .max(512)
    .refine((v) => !v || /^https?:\/\//i.test(v.trim()), 'Server URL must start with http:// or https://')
    .optional()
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

export const BannerDismissSchema = z.object({
  bannerId: z.string().min(1).max(120),
  publishRevision: z.number().int().min(0)
});

export const VpnProfileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  protocol: z.enum(['socks5h', 'socks5', 'https', 'http']),
  host: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((h) => !/[\s/;@?#]/.test(h), 'Invalid VPN host'),
  port: z.number().int().min(1).max(65535),
  username: z.string().max(128).optional(),
  password: z.string().max(256).optional()
});

export const VpnToggleSchema = z.object({
  enabled: z.boolean(),
  killSwitch: z.boolean().optional()
});

export const VpnProfileIdSchema = z.string().min(1).max(80);
