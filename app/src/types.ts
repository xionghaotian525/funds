// 领域类型定义（对齐原型数据结构）
// adjust = 余额校准：不是真实收支，只用于把账户余额对齐到实际值，不计入收支统计
// trade = 股票买卖：现金在账户里加减，持仓由交易记录派生，不计入收支统计
export type TxType = 'expense' | 'income' | 'transfer' | 'adjust' | 'trade'
export type AccountType = 'cash' | 'credit' | 'stock'
export type TradeSide = 'buy' | 'sell'

// 账户：每个账户自带配色，记账时选用，账户页与明细页配色一致
export interface Account {
  id: string
  name: string
  type: AccountType
  init: number // 期初余额（股票账户即期初可用现金）
  color: string // 账户专属配色
}

// 收支分类：可在「我的 → 分类管理」里增删改，重命名会同步改掉历史记录
export interface Category {
  name: string
  type: 'expense' | 'income'
}

// 一笔流水：category 用完整分类名，acc/toAcc 关联账户
export interface Transaction {
  id: number
  type: TxType
  amount: number // 普通流水为金额；股票交易为成交金额（股数 × 成交价）
  cat: string // 完整分类名，如「餐饮美食」；转账为空
  acc: string // 账户 id
  toAcc?: string // 转账目标账户 id
  note: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  // ---------- 股票交易专有字段（type === 'trade'） ----------
  side?: TradeSide
  code?: string
  name?: string
  shares?: number // 成交股数
  price?: number // 成交价
  fee?: number // 手续费（含印花税等）
}
