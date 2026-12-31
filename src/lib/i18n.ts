import type { LegoCategory, LegoCondition } from '../types';

export type Lang = 'en' | 'zh';

const LANG_STORAGE_KEY = 'brickvault_lang';

export function getSavedLang(): Lang {
  const saved = localStorage.getItem(LANG_STORAGE_KEY);
  if (saved === 'zh' || saved === 'en') return saved;
  return 'en';
}

export function saveLang(lang: Lang): void {
  localStorage.setItem(LANG_STORAGE_KEY, lang);
}

const CONDITION_ZH: Record<LegoCondition, string> = {
  'Sealed (MISB)': '全新未拆',
  Built: '已拼装',
  'In Progress': '拼装中',
  Disassembled: '已拆散',
  Wishlist: '心愿单',
  Sold: '已售出',
  'Gifted / Lost': '送人/丢失',
};

const CATEGORY_ZH: Record<LegoCategory, string> = {
  Purchase: '自购',
  GWP: '满额赠品',
  'Insiders Reward': '积分兑换',
  Gift: '亲友赠送',
  'Promo / Polybag': '促销小袋',
};

export function labelCondition(cond: LegoCondition, lang: Lang): string {
  return lang === 'zh' ? CONDITION_ZH[cond] || cond : cond;
}

export function labelCategory(cat: LegoCategory, lang: Lang): string {
  return lang === 'zh' ? CATEGORY_ZH[cat] || cat : cat;
}

export function labelStore(store: string, lang: Lang): string {
  if (lang === 'zh' && store === 'China Online Stores') return '国内网购 / 带回';
  return store;
}

const DICT = {
  // Header & Nav
  subtitle: { en: 'Personal LEGO Inventory & Value Ledger', zh: '个人乐高收藏与价值账本' },
  collection: { en: 'Collection', zh: '收藏库存' },
  wishlistTab: { en: 'Wishlist', zh: '心愿单' },
  analytics: { en: 'Analytics', zh: '数据看板' },
  importBtn: { en: 'Import', zh: '批量导入' },
  addSet: { en: 'Add Set', zh: '添加套装' },
  addWishlist: { en: 'Add to Wishlist', zh: '添加心愿单' },
  cloud: { en: 'Cloud', zh: '云端' },
  local: { en: 'Local', zh: '本地' },

  // Banners
  sampleLoaded: { en: 'Sample collection loaded', zh: '已加载示例数据' },
  sampleDesc: {
    en: 'so you can explore the charts and price lookup links right away.',
    zh: '，方便你先体验看板统计和查价链接。',
  },
  clearSamples: { en: 'Clear Samples & Start Fresh', zh: '清空示例并重新开始' },
  missingMetaSuffix: {
    en: 'are missing box art, theme, or piece count.',
    zh: '盒乐高缺少盒图、系列或零件数。',
  },
  autoFillMissing: { en: 'Auto-Fill Missing Info', zh: '一键补全缺失信息' },
  autoFilling: { en: 'Auto-Filling', zh: '正在补全' },
  dismiss: { en: 'Dismiss', zh: '关闭' },

  // Search, Filters & Sort
  searchPlaceholder: { en: 'Search set #, name, store...', zh: '搜索编号、名称、渠道、备注...' },
  filters: { en: 'Filters', zh: '更多筛选' },
  hideArchived: { en: 'Hide Sold/Lost', zh: '隐藏已售/丢失' },
  hidingArchived: { en: 'Hiding Sold/Lost', zh: '已隐藏售出/丢失' },
  showWishlistInCollection: { en: 'Include Wishlist', zh: '同时显示心愿单' },
  showingWishlistInCollection: { en: 'Showing Wishlist', zh: '已混排显示心愿单' },
  allQuick: { en: 'All', zh: '全部' },
  gwpQuick: { en: 'GWP / Free', zh: '赠品 / $0' },
  watchedQuick: { en: 'Watched', zh: '已关注' },
  refreshWatched: { en: 'Refresh Watched Prices', zh: '刷新关注市价' },
  refreshingPrices: { en: 'Refreshing', zh: '正在刷新市价' },
  fetchLivePrice: { en: 'Fetch Live Price', zh: '拉取实时市价' },
  fetchingPrice: { en: 'Fetching...', zh: '拉取中...' },
  watchLabel: { en: 'Watch Market Price', zh: '关注市场行情' },
  watchHint: {
    en: 'Star high-value sets to batch-refresh their market prices monthly.',
    zh: '点亮星星后，可一键按月批量刷新这些重点套装的最新市价。',
  },
  duplicateTitle: { en: 'Duplicate Set Warning', zh: '防买重提醒：库里已有同款！' },
  duplicateHint: {
    en: 'You can still save if you intentionally bought another copy.',
    zh: '如果是特意多囤一盒，仍可继续保存。',
  },
  pricedCostBasis: { en: 'cost', zh: '已估价成本' },
  noPricedYet: { en: 'Add or refresh prices to track gain', zh: '填入或刷新市价后显示真实盈亏' },
  category: { en: 'Category', zh: '获取分类' },
  allCategories: { en: 'All Categories', zh: '全部分类' },
  condition: { en: 'Condition', zh: '收藏状态' },
  allConditions: { en: 'All Conditions', zh: '全部状态' },
  store: { en: 'Store', zh: '购买渠道' },
  allStores: { en: 'All Stores', zh: '全部渠道' },
  theme: { en: 'Theme', zh: '乐高系列' },
  allThemes: { en: 'All Themes', zh: '全部系列' },
  resetFilters: { en: 'Reset Filters', zh: '重置筛选' },

  // Sort Options
  sortDateDesc: { en: 'Newest Purchased', zh: '购买日期：最新优先' },
  sortDateAsc: { en: 'Oldest Purchased', zh: '购买日期：最早优先' },
  sortPaidDesc: { en: 'Highest Price Paid', zh: '实付价格：从高到低' },
  sortMarketDesc: { en: 'Highest Market Value', zh: '市场估值：从高到低' },
  sortRoiDesc: { en: 'Best ROI %', zh: '涨幅 / ROI：从高到低' },
  sortPiecesDesc: { en: 'Most Pieces', zh: '零件数量：从多到少' },
  sortSetAsc: { en: 'Set Number (A–Z)', zh: '套装编号：从小到大' },

  // Empty States
  loadingCollection: { en: 'Loading your LEGO collection...', zh: '正在加载你的乐高库存...' },
  vaultEmpty: { en: 'Your BrickVault is empty', zh: '你的乐高库还是空的' },
  noMatches: { en: 'No LEGO sets match your current filters', zh: '没有符合当前筛选条件的乐高' },
  vaultEmptyDesc: {
    en: 'Click "Add Set" or "Import" to record your first LEGO purchase.',
    zh: '点击「添加套装」或「批量导入」来记录你的第一盒乐高。',
  },
  noMatchesDesc: {
    en: 'Try clearing your search or filter selections.',
    zh: '试试清空搜索词或重置筛选条件。',
  },
  addFirstSet: { en: 'Add Your First Set', zh: '添加第一盒乐高' },

  // KPI & Dashboard
  ownedSets: { en: 'Owned Sets', zh: '当前持仓' },
  setsUnit: { en: 'sets', zh: '套' },
  boxesUnit: { en: 'boxes', zh: '盒' },
  uniqueUnit: { en: 'unique', zh: '款' },
  includesFree: { en: 'Includes', zh: '含' },
  gwpFreeLabel: { en: 'GWP / Free', zh: '盒赠品/免费' },
  activeInventory: { en: 'Active inventory', zh: '在库活跃收藏' },
  totalSpent: { en: 'Total Spent', zh: '累计花费' },
  avgPaidBox: { en: '/ paid box', zh: '/ 付费盒均价' },
  estMarketValue: { en: 'Est. Market Value', zh: '估算总市值' },
  setsPriced: { en: 'priced', zh: '已填市价' },
  totalBricks: { en: 'Total Bricks', zh: '总零件数' },
  centsPerPieceAvg: { en: '¢ / piece avg', zh: '美分/砖 均价' },
  addPieceHint: { en: 'Add piece counts to track ¢/pc', zh: '补充零件数后统计单砖成本' },

  // Analytics Panels
  gwpBonusTitle: { en: 'GWP & Free Bonus Collection', zh: '满赠 / 免费赠品总价值' },
  gwpBonusDesc: {
    en: 'Estimated market value earned from $0 GWPs, Insiders Rewards & Gifts',
    zh: '来自 $0 官网满赠、会员积分兑换及亲友赠送的估算总市值',
  },
  soldArchiveTitle: { en: 'Sold Archive & Realized P&L', zh: '已售出归档与已实现盈亏' },
  originalCost: { en: 'Original Cost', zh: '原始买入成本' },
  totalProceeds: { en: 'Total Proceeds', zh: '实际卖出回款' },
  spendByStore: { en: 'Spending by Store / Channel', zh: '各渠道消费分布' },
  spendByStoreDesc: { en: 'Where your LEGO budget goes (owned sets)', zh: '在库乐高的购买渠道占比' },
  collectionByTheme: { en: 'Collection by Theme', zh: '各系列收藏与估值' },
  collectionByThemeDesc: { en: 'Cost basis vs. estimated market value', zh: '买入成本 vs 估算市值' },
  annualLedger: { en: 'Annual & Cumulative Spend', zh: '年度消费与累计投入趋势' },
  annualLedgerDesc: {
    en: 'Yearly spend (bars) overlaid with cumulative total investment (line)',
    zh: '柱状图看每年新花金额，折线面积图看历史累计总投入',
  },
  unknownDateYear: { en: 'Date Unknown', zh: '日期未知' },
  backlogTitle: { en: 'Collection Status & Build Backlog', zh: '收藏状态与待拼堆积进度' },
  backlogDesc: {
    en: 'Track sealed backlog vs. built display across boxes or total bricks',
    zh: '一键切换「盒数」或「砖块数」，直观掌握待拼堆积比例',
  },
  byBoxes: { en: 'By Boxes', zh: '按盒数' },
  byBricks: { en: 'By Bricks', zh: '按砖块数' },
  themeCompareTitle: { en: 'Top Themes: Cost vs. Est. Market Value', zh: '主力系列：买入成本 vs 估算市值' },
  themeCompareDesc: {
    en: 'Grouped comparison of paid cost vs. current valuation across top themes',
    zh: '并排对比核心系列的买入成本与当前估算现值，一眼看清升值主力',
  },
  scatterTitle: { en: 'Price vs. Piece Count Efficiency', zh: '价格 vs 零件数性价比散点图' },
  scatterDesc: {
    en: 'Each dot is an owned paid set; dashed line = 10¢/brick LEGO benchmark',
    zh: '每个圆点代表一盒付费套装，虚线为乐高经典 10美分/砖 基准线（线下更划算）',
  },
  msrpSavingsTitle: { en: 'MSRP Discount & Deal Hunter Score', zh: '砍价战绩：对比官价 MSRP 省了多少' },
  msrpSavingsDesc: {
    en: 'Savings calculated across owned paid sets with recorded Official MSRP',
    zh: '针对有官方原价 MSRP 记录的付费套装，统计真实折扣与省钱神单',
  },
  totalSavedVsMsrp: { en: 'Total Saved vs. MSRP', zh: '累计比官价节省' },
  avgDiscountOff: { en: 'avg off MSRP', zh: '平均省下官价' },
  topDealsTitle: { en: 'Top 5 Best Discounts', zh: '折扣力度 TOP 5 神单' },
  noMsrpHint: {
    en: 'Add Official MSRP to sets (or click Auto-Fill) to track your deal savings.',
    zh: '给套装补充官方原价 MSRP（或点自动补全）后即可统计砍价战绩。',
  },
  mergeChinaStoresBtn: {
    en: 'Unify China stores into "China Online Stores"',
    zh: '一键合并国内渠道为「China Online Stores」',
  },
  topRoiTitle: { en: 'Top ROI Performers', zh: '涨幅最高 TOP 5' },
  topRoiDesc: { en: 'Sets with highest market gain vs. your purchase price', zh: '相对买入价升值幅度最高' },
  bestCppTitle: { en: 'Best Price-per-Piece Deals', zh: '单砖性价比 TOP 5' },
  bestCppDesc: { en: 'Lowest cents per brick paid', zh: '每块乐高零件实付成本最低' },
  noOwnedYet: { en: 'No owned sets yet.', zh: '暂无在库乐高。' },
  addMarketHint: { en: 'Add market prices to your sets to see ROI rankings.', zh: '填入市价后显示涨幅排行。' },
  addPiecesHint2: { en: 'Add piece counts to track value efficiency.', zh: '补充零件数后显示单砖性价比。' },

  // Card & Table
  noBoxImage: { en: 'No box image', zh: '暂无盒图' },
  paid: { en: 'Paid', zh: '实付' },
  freeZero: { en: 'Free ($0)', zh: '免费 ($0)' },
  soldFor: { en: 'Sold For', zh: '实际售出' },
  marketNew: { en: 'Market (New)', zh: '未拆市价' },
  marketUsed: { en: 'Market (Used)', zh: '二手市价' },
  marketEst: { en: 'Est. Market', zh: '估算市价' },
  addPrice: { en: 'Add price', zh: '填市价' },
  save: { en: 'Save', zh: '保存' },
  delete: { en: 'Delete', zh: '删除' },
  cancel: { en: 'Cancel', zh: '取消' },
  dateUnknown: { en: 'Date unknown', zh: '日期未知' },
  checkMarketPrice: { en: 'Check Market Price', zh: '查询市场参考价' },

  // Add / Edit Modal
  addNewSet: { en: 'Add New LEGO Set', zh: '添加新乐高套装' },
  editSetTitle: { en: 'Edit Set', zh: '编辑套装' },
  formSubtitle: {
    en: 'Record purchase details in USD & check current market valuation',
    zh: '记录美元买入信息并追踪最新市场估价',
  },
  setNumberLabel: { en: 'LEGO Set Number *', zh: '乐高套装编号 *' },
  autoFill: { en: 'Auto-Fill', zh: '自动补全' },
  setNameLabel: { en: 'Set Name *', zh: '套装名称 *' },
  piecesLabel: { en: 'Pieces', zh: '零件数' },
  yearLabel: { en: 'Year', zh: '年份' },
  purchaseSection: { en: 'Purchase & Acquisition Details (USD)', zh: '购买与获取信息（美元）' },
  dateAcquiredLabel: { en: 'Date Acquired', zh: '购买/获取日期' },
  notSureDate: { en: 'Not sure', zh: '不记得日期' },
  pricePaidLabel: { en: 'Price Paid ($)', zh: '实付价格 ($)' },
  currencyLabel: { en: 'Currency', zh: '付款币种' },
  foreignAmountLabel: { en: 'Paid in Foreign Currency', zh: '外币实付金额' },
  fxLiveLabel: { en: 'Live FX', zh: '实时汇率' },
  fxHistoricalLabel: { en: 'Purchase-Date FX', zh: '购买日历史汇率' },
  fxFallbackLabel: { en: 'Est. Fallback FX', zh: '离线参考汇率' },
  fxSaveOrigNote: {
    en: 'Save original currency note (keeps ledger & market prices in pure USD)',
    zh: '在备注中记录原币种金额（账本统计与市场价保持纯美元）',
  },
  fxChinaHint: {
    en: 'Paid in RMB? Switch to CNY (¥) to auto-convert to USD',
    zh: '用人民币付款？点此切换 CNY (¥) 自动按汇率折算成美元',
  },
  qtyLabel: { en: 'Quantity', zh: '数量' },
  customStoreLabel: { en: 'Custom Store Name', zh: '自定义渠道名称' },
  msrpLabel: { en: 'Official MSRP ($)', zh: '官方原价 MSRP ($)' },
  soldPriceLabel: { en: 'Sold Price ($ / unit)', zh: '实际卖出价 ($ / 盒)' },
  soldDateLabel: { en: 'Sold Date', zh: '售出日期' },
  marketSection: { en: 'Market Valuation (Optional)', zh: '市场估值（选填）' },
  newMarketLabel: { en: 'New / Sealed Market ($)', zh: '全新未拆市价 ($)' },
  usedMarketLabel: { en: 'Used / Built Market ($)', zh: '二手已拼市价 ($)' },
  locationLabel: { en: 'Storage / Display Location', zh: '存放 / 展示位置' },
  marketAutoHint: {
    en: 'Sealed sets automatically use New Market ($); Built / In Progress sets automatically use Used Market ($).',
    zh: '全新未拆自动按「未拆市价」估值；已拼装/拼装中/已拆散自动按「二手市价」估值。',
  },
  imageUrlLabel: { en: 'Image URL (auto-filled by Rebrickable or paste any link)', zh: '盒图链接（Rebrickable 自动获取或手动粘贴）' },
  notesLabel: { en: 'Notes', zh: '备注' },
  confirmDelete: { en: 'Confirm Delete', zh: '确认删除' },
  saveChanges: { en: 'Save Changes', zh: '保存修改' },
  addToVault: { en: 'Add to Vault', zh: '加入乐高库' },
  saving: { en: 'Saving...', zh: '保存中...' },
  splitOnAddToggle: {
    en: 'Split into mixed conditions (e.g., 1 Built + 2 Sealed)',
    zh: '拆分成不同状态录入（如 1 盒已拼 + 2 盒未拆）',
  },
  splitGroupA: { en: 'Group 1', zh: '第 1 组' },
  splitGroupB: { en: 'Group 2', zh: '第 2 组' },
  splitOneTitle: {
    en: 'Opened 1 copy? Split 1 box into another condition:',
    zh: '拆开其中 1 盒了？一键拆出 1 盒改为新状态：',
  },
  splitOneBtn: { en: 'Split 1 Copy', zh: '拆出 1 盒' },
  splitting: { en: 'Splitting...', zh: '拆分中...' },

  // Settings Modal
  settingsTitle: { en: 'Settings & Data', zh: '设置与数据管理' },
  dbSyncTitle: { en: 'Database & Cloud Sync', zh: '数据库与云端同步' },
  signIn: { en: 'Sign In', zh: '登录' },
  signingIn: { en: 'Signing in...', zh: '登录中...' },
  signOut: { en: 'Sign out', zh: '退出登录' },
  privateVaultHint: {
    en: 'Private personal vault — public sign-up is disabled.',
    zh: '私人专属库 — 已关闭公开注册。',
  },
  rebrickableTitle: { en: 'Rebrickable Auto-Fill Key (Free)', zh: 'Rebrickable 自动补全密钥（免费）' },
  getFreeKey: { en: 'Get free key', zh: '免费申请 Key' },
  exportBackupTitle: { en: 'Data Export & Backup (CSV / JSON)', zh: '数据导出与备份（CSV / JSON）' },
  exportCsv: { en: 'Export CSV (pandas / Excel)', zh: '导出 CSV（pandas / Excel）' },
  downloadJson: { en: 'Download JSON Backup', zh: '下载 JSON 备份' },
  importJson: { en: 'Import JSON Backup', zh: '导入 JSON 备份' },
  loadSamples: { en: 'Load Sample Sets', zh: '恢复示例数据' },
  clearLocal: { en: 'Clear Local Data', zh: '清空本地数据' },

  // Wishlist & Series Checklist
  myWishlistSubtab: { en: 'My Wishlist', zh: '我的心愿单' },
  seriesChecklistSubtab: { en: 'Series Checklist', zh: '典藏系列图鉴' },
  wishlistEmptyTitle: { en: 'Your Wishlist is empty', zh: '心愿单还是空的' },
  wishlistEmptyDesc: {
    en: 'Add retired grails (like #10182 Café Corner) or pick missing sets directly from Series Checklist.',
    zh: '可以添加绝版梦中情盒（如 #10182 街角咖啡厅），或直接去「典藏系列图鉴」一键把缺的盒加入心愿单。',
  },
  wishlistModalAddTitle: { en: 'Add to Wishlist', zh: '添加到心愿单' },
  wishlistModalEditTitle: { en: 'Edit Wishlist Set', zh: '编辑心愿单套装' },
  wishlistModalSub: {
    en: 'Look up official info & live New / Used market prices — no purchase details needed',
    zh: '只需编号即可自动拉取官方盒图与最新未拆/二手市价，无需填购买信息',
  },
  markAsPurchased: { en: 'Got It! Move to Collection', zh: '已买到 → 转入库存' },
  refreshWishlistPrices: { en: 'Refresh Wishlist Prices', zh: '刷新心愿单市价' },
  estNewBudget: { en: 'Est. Sealed Total', zh: '全新未拆总估价' },
  estUsedBudget: { en: 'Est. Used / Built Total', zh: '二手已拼总估价' },
  alreadyOwnedWarn: {
    en: 'You already own this set in your Collection!',
    zh: '提醒：你的「收藏库存」里已经拥有这款乐高了！',
  },
  alreadyWishlistWarn: {
    en: 'This set is already on your Wishlist.',
    zh: '这款乐高已经在你的心愿单里了。',
  },
  seriesOwned: { en: 'Owned', zh: '已拥有' },
  seriesInWishlist: { en: 'In Wishlist', zh: '心愿单' },
  seriesMissing: { en: 'Missing', zh: '尚未拥有' },
  seriesAutoSyncBadge: { en: 'Auto-Syncs Yearly', zh: '自动同步新款' },
  seriesCuratedBadge: { en: 'Curated Line', zh: '精选收藏线' },
  quickAddWishlist: { en: '+ Wishlist', zh: '+ 加入心愿单' },
  addingWishlist: { en: 'Adding...', zh: '添加中...' },

  // Batch Import Modal
  batchImportTitle: { en: 'Smart Batch Import', zh: '智能批量导入' },
  batchImportSub: {
    en: 'Import LEGO.com orders (PDF / Copy-Paste), quick set-number lists, or CSV spreadsheets',
    zh: '支持 LEGO 官网订单（PDF / 复制粘贴）、无订单极速输编号、或 CSV 表格导入',
  },
  tabOrder: { en: 'LEGO.com Order / PDF', zh: 'LEGO 官网订单 / PDF' },
  tabQuick: { en: 'Quick List (No Receipt)', zh: '极速列表（无订单）' },
  tabCsv: { en: 'CSV Upload', zh: '上传 CSV' },
  defaultStore: { en: 'Default Store', zh: '默认购买渠道' },
  defaultDate: { en: 'Order / Purchase Date', zh: '默认购买日期' },
  defaultCondition: { en: 'Default Condition', zh: '默认收藏状态' },
  uploadPdf: { en: 'Upload Order PDF', zh: '上传订单 PDF' },
  readingPdf: { en: 'Reading PDF...', zh: '正在解析 PDF...' },
  parseOrderBtn: { en: 'Parse Pasted Order', zh: '解析粘贴的订单' },
  parseQuickBtn: { en: 'Parse Quick List', zh: '解析编号列表' },
  chooseCsv: { en: 'Choose CSV File', zh: '选择 CSV 文件' },
  downloadTemplate: { en: 'Download Template CSV', zh: '下载 CSV 模板' },
  previewTitle: { en: 'Preview', zh: '导入预览' },
  selectedOf: { en: 'selected', zh: '已勾选' },
  autoFillAllBtn: { en: 'Auto-Fill Images & Pieces (Rebrickable)', zh: '一键补全盒图与零件数 (Rebrickable)' },
  importSelectedPrefix: { en: 'Import', zh: '确认导入' },
  importSelectedSuffix: { en: 'Set(s)', zh: '套乐高' },
  importing: { en: 'Importing...', zh: '正在导入...' },
} as const;

export type DictKey = keyof typeof DICT;

export function t(key: DictKey, lang: Lang): string {
  return DICT[key][lang];
}
