import type { Account, Transaction } from '../types'

// ---------- 数字格式化：千分位 + 两位小数 ----------
export const nf = (n: number) =>
  n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ---------- 本地日期 ISO ----------
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// ---------- 颜色亮度：决定标签上文字用黑还是白 ----------
export function isLight(hex: string) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 168
}
export const inkOn = (hex: string) => (isLight(hex) ? '#1A1D1F' : '#FFFFFF')

// ---------- 账户简称（明细标签用）：民生银行储蓄卡 → 民生 ----------
export const shortAcc = (name: string) =>
  name
    .replace(/银行储蓄卡$/, '')
    .replace(/储蓄卡$/, '')
    .replace(/银行信用卡$/, '')
    .replace(/信用卡$/, '')
    .replace(/银行$/, '')

// ---------- 单笔流水对某账户的余额影响 ----------
// 信贷账户方向相反：支出=欠款增加，收入/还款=欠款减少
// 余额校准（adjust）：amount 就是余额差（正=余额/欠款增加），不再按信贷方向翻转
export function rawDelta(r: Transaction, acc: Account) {
  if (r.type === 'adjust') return r.acc === acc.id ? r.amount : 0
  // 股票交易只动现金：买入扣款（成交金额 + 手续费），卖出入账（成交金额 - 手续费）
  if (r.type === 'trade') {
    if (r.acc !== acc.id) return 0
    const fee = r.fee ?? 0
    return r.side === 'buy' ? -(r.amount + fee) : r.amount - fee
  }
  const credit = acc.type === 'credit'
  if (r.type === 'expense' && r.acc === acc.id) return credit ? r.amount : -r.amount
  if (r.type === 'income' && r.acc === acc.id) return credit ? -r.amount : r.amount
  if (r.type === 'transfer') {
    if (r.acc === acc.id) return credit ? r.amount : -r.amount
    if (r.toAcc === acc.id) return credit ? -r.amount : r.amount
  }
  return 0
}

// ---------- 账户当前余额 = 期初 + 全部流水 ----------
export const bal = (a: Account, records: Transaction[]) =>
  a.init + records.reduce((s, r) => s + rawDelta(r, a), 0)

// ---------- 按类型汇总账户余额 ----------
export const sumType = (t: Account['type'], accounts: Account[], records: Transaction[]) =>
  accounts.filter((a) => a.type === t).reduce((s, a) => s + bal(a, records), 0)

// ---------- 股票：持仓完全由「买入/卖出」交易派生 ----------
export interface Holding {
  accId: string
  code: string
  name: string
  shares: number // 持仓数量
  available: number // 可用数量（T+1：当日买入的部分当日不可卖）
  cost: number // 摊薄成本价（含手续费）
  costTotal: number
}

export const round2 = (n: number) => Math.round(n * 100) / 100

// 按「账户 + 代码」聚合持仓：买入加权摊薄成本，卖出按比例结转成本
export function holdingsOf(
  records: Transaction[],
  accId?: string,
  todayIso = iso(new Date()),
  excludeId?: number,
): Holding[] {
  const trades = records
    .filter(
      (r) =>
        r.type === 'trade' &&
        !!r.code &&
        (accId ? r.acc === accId : true) &&
        r.id !== excludeId,
    )
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.time < b.time ? -1 : 1))

  const map = new Map<string, Holding & { todayBuy: number }>()
  for (const t of trades) {
    const key = `${t.acc}|${t.code}`
    const q = t.shares ?? 0
    const h = map.get(key) ?? {
      accId: t.acc,
      code: t.code!,
      name: t.name ?? t.code!,
      shares: 0,
      available: 0,
      cost: 0,
      costTotal: 0,
      todayBuy: 0,
    }
    if (t.side === 'buy') {
      h.costTotal += t.amount + (t.fee ?? 0)
      h.shares += q
      if (t.date === todayIso) h.todayBuy += q
    } else {
      const avg = h.shares > 0 ? h.costTotal / h.shares : 0
      h.costTotal -= avg * q
      h.shares -= q
      // 清仓后成本归零，避免留下浮点残值
      if (h.shares <= 1e-6) {
        h.shares = 0
        h.costTotal = 0
      }
    }
    if (t.name) h.name = t.name
    map.set(key, h)
  }

  return [...map.values()]
    .filter((h) => h.shares > 0)
    .map(({ todayBuy, ...h }) => ({
      ...h,
      cost: h.shares > 0 ? h.costTotal / h.shares : 0,
      available: Math.max(0, h.shares - todayBuy),
    }))
}

// 股票交易的现金影响：买入 = -(成交金额 + 手续费)，卖出 = +(成交金额 - 手续费)
export const tradeCash = (r: Transaction) =>
  r.side === 'buy' ? -(r.amount + (r.fee ?? 0)) : r.amount - (r.fee ?? 0)

// 某个账户的股票交易记录（按时间倒序）
export const tradesOf = (records: Transaction[], accId?: string) =>
  records
    .filter((r) => r.type === 'trade' && (accId ? r.acc === accId : true))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.time < b.time ? 1 : -1))

// 现价：没拿到行情时用成本价兜底，避免离线时市值显示为 0
export const priceOf = (code: string, prices: Record<string, number>, fallback: number) => {
  const p = prices[code]
  return p && p > 0 ? p : fallback
}

export const holdingMV = (h: Holding, prices: Record<string, number>) =>
  h.shares * priceOf(h.code, prices, h.cost)

export const holdingsMV = (list: Holding[], prices: Record<string, number>) =>
  list.reduce((s, h) => s + holdingMV(h, prices), 0)

export const accMV = (accId: string, records: Transaction[], prices: Record<string, number>) =>
  holdingsMV(holdingsOf(records, accId), prices)

export const stockCash = (accounts: Account[], records: Transaction[]) =>
  sumType('stock', accounts, records)

export const stockTotal = (
  accounts: Account[],
  records: Transaction[],
  prices: Record<string, number>,
) => stockCash(accounts, records) + holdingsMV(holdingsOf(records), prices)

// ---------- 净资产 = 现金 + 股票（现金 + 持仓市值）- 负债 ----------
export const netWorth = (
  accounts: Account[],
  records: Transaction[],
  prices: Record<string, number>,
) =>
  sumType('cash', accounts, records) +
  stockTotal(accounts, records, prices) -
  sumType('credit', accounts, records)


// ---------- 按月份筛选流水 ----------
export const recsOf = (records: Transaction[], month: string) =>
  records.filter((r) => r.date.slice(0, 7) === month)
export const sumIn = (list: Transaction[]) =>
  list.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0)
export const sumOut = (list: Transaction[]) =>
  list.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0)

// ---------- 月份工具 ----------
// 当前月份键（YYYY-MM）。必须实时计算，不能存成模块级常量，
// 否则应用跨月后（尤其常驻后台再唤醒）会一直停在旧月份。
export function thisMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function monthShift(base: string, n: number) {
  const [y, m] = base.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const monthCN = (mk: string) => {
  const [y, m] = mk.split('-')
  return `${y}年${Number(m)}月`
}
export const monthShort = (mk: string) => `${Number(mk.split('-')[1])}月`

// ---------- 日期工具 ----------
export const pretty = (ds: string) => {
  const [y, m, d] = ds.split('-')
  return `${Number(y)}年${Number(m)}月${Number(d)}日`
}
export const weekday = (ds: string) => {
  const [y, m, d] = ds.split('-').map(Number)
  return '周' + '日一二三四五六'.charAt(new Date(y, m - 1, d).getDay())
}
// 弹层日期显示：今天 / M月D日
export function sheetDateLabel(ds: string, todayIso: string) {
  if (ds === todayIso) return '今天'
  const [, m, d] = ds.split('-')
  return `${Number(m)}月${Number(d)}日`
}

// ---------- 按天分组（日期倒序、同日时间倒序） ----------
export function groupByDay(list: Transaction[]) {
  const sorted = list
    .slice()
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.time < b.time ? 1 : -1))
  const groups: { date: string; items: Transaction[] }[] = []
  for (const r of sorted) {
    const cur = groups[groups.length - 1]
    if (!cur || cur.date !== r.date) groups.push({ date: r.date, items: [r] })
    else cur.items.push(r)
  }
  return groups
}

// ---------- 分类 → 图标名（lucide） ----------
export const CAT_ICON: Record<string, string> = {
  交通出行: 'Send',
  餐饮美食: 'UtensilsCrossed',
  日用购物: 'ShoppingBag',
  房租水电: 'Home',
  通讯网络: 'Phone',
  服饰鞋包: 'Shirt',
  美妆个护: 'Sparkles',
  休闲娱乐: 'Gamepad2',
  医疗健康: 'Activity',
  其他支出: 'MoreHorizontal',
  工资收入: 'CircleDollarSign',
  公积金: 'ArrowUpCircle',
  退款: 'RotateCcw',
  其他收入: 'MoreHorizontal',
  红包: 'Gift',
  理财收益: 'TrendingUp',
  兼职收入: 'Briefcase',
  报销: 'FileText',
  转账: 'ArrowRightLeft',
  余额校准: 'Scale',
  股票买入: 'ArrowDownLeft',
  股票卖出: 'ArrowUpRight',
}

// 自定义分类没有固定图标：按名字里的关键词猜一个，猜不到用省略号
const ICON_KEYWORDS: [RegExp, string][] = [
  [/餐|饭|吃|饮|咖啡|外卖/, 'UtensilsCrossed'],
  [/交通|车|地铁|公交|打车|油/, 'Send'],
  [/购物|买|淘宝|京东|超市/, 'ShoppingBag'],
  [/房|租|水电|物业|家/, 'Home'],
  [/通讯|话费|网|宽带/, 'Phone'],
  [/衣|鞋|包|服/, 'Shirt'],
  [/美妆|护肤|化妆|理发/, 'Sparkles'],
  [/娱乐|游戏|电影|KTV|旅游/, 'Gamepad2'],
  [/医疗|药|健康|医院/, 'Activity'],
  [/工资|薪|奖金/, 'CircleDollarSign'],
  [/红包/, 'Gift'],
  [/理财|投资|利息|基金/, 'TrendingUp'],
  [/兼职|副业|外包/, 'Briefcase'],
  [/报销/, 'FileText'],
  [/退款|退货/, 'RotateCcw'],
]

export function iconKeyOf(cat: string) {
  const known = CAT_ICON[cat]
  if (known) return known
  for (const [re, key] of ICON_KEYWORDS) if (re.test(cat)) return key
  return 'MoreHorizontal'
}

// ---------- 记账类型主题色（对齐原型 TYPE_BG / TYPE_FG / TYPE_SOLID） ----------
export const TYPE_THEME = {
  expense: { bg: '#E6FBF3', fg: '#20B984', solid: '#2ED9A0' },
  income: { bg: '#FDEAE7', fg: '#E8452C', solid: '#E8452C' },
  transfer: { bg: '#FEF4DE', fg: '#C8901A', solid: '#F5BE3D' },
  adjust: { bg: '#F2F4F6', fg: '#6B7076', solid: '#8B9299' },
  trade: { bg: '#E9F4FE', fg: '#3B7EA8', solid: '#7FC4E8' },
} as const
