import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Account, Category, Transaction, TxType } from './types'
import {
  accounts as seedAccounts,
  transactions as seedTransactions,
  EXP_CATS,
  INC_CATS,
} from './data/mock'
import { thisMonth } from './data/calc'

// 账本：一本账 = 一套账户 + 流水 + 分类；偏好（提醒、默认隐藏等）全局共享
export interface BookMeta {
  id: string
  name: string
  createdAt: number
}

interface LedgerContextValue {
  accounts: Account[]
  records: Transaction[]
  month: string
  setMonth: (m: string) => void
  addRecord: (r: Omit<Transaction, 'id'>) => void
  updateRecord: (id: number, patch: Omit<Transaction, 'id' | 'time'>) => void
  deleteRecord: (id: number) => void
  // 账户管理
  addAccount: (a: Omit<Account, 'id'>) => void
  updateAccount: (id: string, patch: Omit<Account, 'id'>) => void
  deleteAccount: (id: string) => void
  // 分类管理：重命名会同步改掉历史记录里的分类名
  categories: Category[]
  addCategory: (type: Category['type'], name: string) => boolean
  renameCategory: (type: Category['type'], oldName: string, newName: string) => boolean
  removeCategory: (type: Category['type'], name: string) => void
  // 股票持仓不再单独存储：完全由 records 里的 trade 记录派生
  // 记账提醒
  reminderOn: boolean
  setReminderOn: (v: boolean) => void
  reminderTime: string
  setReminderTime: (v: string) => void
  reminderFired: string
  setReminderFired: (v: string) => void
  // 记账记忆：上次账户、分类级记忆
  lastAcc: string
  lastCat: Partial<Record<TxType, string>>
  catAcc: Record<string, string>
  rememberLast: boolean
  setRememberLast: (v: boolean) => void
  // 金额默认是否隐藏（明细页 / 账户页打开时的初始状态）
  defaultHidden: boolean
  setDefaultHidden: (v: boolean) => void
  // 选完分类后推荐账户（分类记忆 → 该分类最常用 → 上次账户）
  suggestAcc: (type: TxType, cat: string) => string
  remember: (type: TxType, cat: string, acc: string) => void
  rememberCat: (type: TxType, cat: string) => void
  setLastAcc: (id: string) => void
  // 多账本
  books: BookMeta[]
  currentBook: BookMeta
  switchBook: (id: string) => void
  addBook: (name: string) => boolean
  renameBook: (id: string, name: string) => boolean
  deleteBook: (id: string) => boolean
  // 云端备份：整包导出 / 校验后恢复全部账本
  createBackup: () => LedgerBackup
  restoreBackup: (raw: unknown) => { bookCount: number; recordCount: number }
  // 账本数据版本号：账户/流水/分类/账本列表任一变化就自增，供自动备份监听
  dataVersion: number
}

const Ctx = createContext<LedgerContextValue | null>(null)

// ---------- 本地持久化 ----------
// 元信息（账本列表 / 当前账本 / 全局偏好）与每本账的数据分开存：
// 切换账本只换一个 key，单本数据不会因为多本而膨胀
const OLD_KEY = 'funds.ledger.v1'
const META_KEY = 'funds.ledger.meta.v2'
const DEFAULT_BOOK_ID = 'b_default'
const bookKey = (id: string) => `funds.book.${id}.v2`

interface Prefs {
  rememberLast: boolean
  defaultHidden: boolean
  reminderOn: boolean
  reminderTime: string
  reminderFired: string
}

interface BookData {
  accounts: Account[]
  records: Transaction[]
  categories: Category[]
  lastAcc: string
  lastCat: Partial<Record<TxType, string>>
  catAcc: Record<string, string>
}

interface Meta {
  books: BookMeta[]
  currentId: string
  prefs: Prefs
}

export interface LedgerBackup {
  version: 1
  exportedAt: string
  meta: Meta
  books: Record<string, BookData>
}

// ---------- 云端备份校验：外部数据不完整时整包拒绝，绝不半恢复 ----------
function invalidBackup(): never {
  throw new Error('云端备份格式不正确，本地数据未修改')
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalidBackup()
  return value as Record<string, unknown>
}

function asArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) invalidBackup()
  return value
}

function asString(value: unknown, allowEmpty = true): string {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) invalidBackup()
  return value
}

function asNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) invalidBackup()
  return value
}

function asBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') invalidBackup()
  return value
}

function stringMap(value: unknown): Record<string, string> {
  if (value === undefined) return {}
  return Object.fromEntries(
    Object.entries(asObject(value)).map(([key, item]) => [key, asString(item)]),
  )
}

function parseAccount(value: unknown): Account {
  const item = asObject(value)
  if (!['cash', 'credit', 'stock'].includes(asString(item.type))) invalidBackup()
  return {
    id: asString(item.id, false),
    name: asString(item.name, false),
    type: item.type as Account['type'],
    init: asNumber(item.init),
    color: asString(item.color),
  }
}

function parseCategory(value: unknown): Category {
  const item = asObject(value)
  if (!['expense', 'income'].includes(asString(item.type))) invalidBackup()
  return { name: asString(item.name, false), type: item.type as Category['type'] }
}

function parseTransaction(value: unknown): Transaction {
  const item = asObject(value)
  if (!['expense', 'income', 'transfer', 'adjust', 'trade'].includes(asString(item.type))) {
    invalidBackup()
  }
  const record: Transaction = {
    id: asNumber(item.id),
    type: item.type as TxType,
    amount: asNumber(item.amount),
    cat: asString(item.cat),
    acc: asString(item.acc),
    note: asString(item.note),
    date: asString(item.date),
    time: asString(item.time),
  }
  if (item.toAcc !== undefined) record.toAcc = asString(item.toAcc)
  if (item.side !== undefined) {
    if (!['buy', 'sell'].includes(asString(item.side))) invalidBackup()
    record.side = item.side as 'buy' | 'sell'
  }
  if (item.code !== undefined) record.code = asString(item.code)
  if (item.name !== undefined) record.name = asString(item.name)
  if (item.shares !== undefined) record.shares = asNumber(item.shares)
  if (item.price !== undefined) record.price = asNumber(item.price)
  if (item.fee !== undefined) record.fee = asNumber(item.fee)
  if (
    record.type === 'trade' &&
    (!record.side || !record.code || !record.name || record.shares === undefined || record.price === undefined)
  ) {
    invalidBackup()
  }
  return record
}

function parseBookData(value: unknown): BookData {
  const item = asObject(value)
  return {
    accounts: asArray(item.accounts).map(parseAccount),
    records: asArray(item.records).map(parseTransaction),
    categories: asArray(item.categories).map(parseCategory),
    lastAcc: item.lastAcc === undefined ? '' : asString(item.lastAcc),
    lastCat: stringMap(item.lastCat) as Partial<Record<TxType, string>>,
    catAcc: stringMap(item.catAcc),
  }
}

function parsePrefs(value: unknown): Prefs {
  const item = value === undefined ? {} : asObject(value)
  return {
    rememberLast: item.rememberLast === undefined ? true : asBoolean(item.rememberLast),
    defaultHidden: item.defaultHidden === undefined ? true : asBoolean(item.defaultHidden),
    reminderOn: item.reminderOn === undefined ? false : asBoolean(item.reminderOn),
    reminderTime: item.reminderTime === undefined ? '21:00' : asString(item.reminderTime),
    reminderFired: item.reminderFired === undefined ? '' : asString(item.reminderFired),
  }
}

function parseBackup(raw: unknown): LedgerBackup {
  const root = asObject(raw)
  if (root.version !== 1) invalidBackup()
  const rawMeta = asObject(root.meta)
  const books = asArray(rawMeta.books).map((value) => {
    const item = asObject(value)
    return {
      id: asString(item.id, false),
      name: asString(item.name, false),
      createdAt: asNumber(item.createdAt),
    }
  })
  if (books.length === 0 || new Set(books.map((book) => book.id)).size !== books.length) {
    invalidBackup()
  }
  const currentId = asString(rawMeta.currentId, false)
  if (!books.some((book) => book.id === currentId)) invalidBackup()
  const rawBooks = asObject(root.books)
  const data = Object.create(null) as Record<string, BookData>
  books.forEach((book) => {
    data[book.id] = parseBookData(rawBooks[book.id])
  })
  return {
    version: 1,
    exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : '',
    meta: { books, currentId, prefs: parsePrefs(rawMeta.prefs) },
    books: data,
  }
}

// 种子分类：支出 10 个、收入 8 个，第一次使用或旧数据升级时写入
const SEED_CATEGORIES: Category[] = [
  ...EXP_CATS.map((name) => ({ name, type: 'expense' as const })),
  ...INC_CATS.map((name) => ({ name, type: 'income' as const })),
]

const DEFAULT_PREFS: Prefs = {
  rememberLast: true,
  defaultHidden: true,
  reminderOn: false,
  reminderTime: '21:00',
  reminderFired: '',
}

// 空白账本：只有分类，没有任何账户与流水
function emptyBookData(): BookData {
  return {
    accounts: [],
    records: [],
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    lastAcc: '',
    lastCat: {},
    catAcc: {},
  }
}

// 新建账本：默认给一个「现金」账户 + 全部分类，打开就能记
function newBookData(): BookData {
  return {
    ...emptyBookData(),
    accounts: [{ id: `a${Date.now()}`, name: '现金', type: 'cash', init: 0, color: '#2ED9A0' }],
  }
}

// 只识别完全未被改动的内置演示账本；只要有新增或修改就绝不自动清理
function isUntouchedDemo(data: BookData) {
  if (data.accounts.length !== seedAccounts.length || data.records.length !== seedTransactions.length) {
    return false
  }
  const demoAccounts = new Map(seedAccounts.map((account) => [account.id, JSON.stringify(account)]))
  const demoRecords = new Map(seedTransactions.map((record) => [record.id, JSON.stringify(record)]))
  return (
    data.accounts.every((account) => demoAccounts.get(account.id) === JSON.stringify(account)) &&
    data.records.every((record) => demoRecords.get(record.id) === JSON.stringify(record))
  )
}

function loadBook(id: string): BookData {
  try {
    const raw = localStorage.getItem(bookKey(id))
    if (!raw) return emptyBookData()
    const saved = JSON.parse(raw) as Partial<BookData>
    return {
      accounts: saved.accounts ?? [],
      records: saved.records ?? [],
      categories: saved.categories ?? SEED_CATEGORIES.map((c) => ({ ...c })),
      lastAcc: saved.lastAcc ?? '',
      lastCat: saved.lastCat ?? {},
      catAcc: saved.catAcc ?? {},
    }
  } catch {
    return emptyBookData()
  }
}

function saveBook(id: string, data: BookData) {
  try {
    localStorage.setItem(bookKey(id), JSON.stringify(data))
  } catch {
    // 隐私模式或容量超限时静默失败，不打断记账
  }
}

// 首次加载：优先读 meta；没有 meta 就把旧版单账本数据迁移成「默认账本」
function loadInitial(): { meta: Meta; data: BookData } {
  try {
    const raw = localStorage.getItem(META_KEY)
    if (raw) {
      const m = JSON.parse(raw) as Partial<Meta>
      if (m.books?.length && m.books.some((b) => b.id === m.currentId)) {
        const meta: Meta = {
          books: m.books,
          currentId: m.currentId as string,
          prefs: { ...DEFAULT_PREFS, ...(m.prefs ?? {}) },
        }
        const data = loadBook(meta.currentId)
        return { meta, data: isUntouchedDemo(data) ? newBookData() : data }
      }
    }
  } catch {
    // 元信息损坏时按下面走迁移 / 全新初始化
  }

  // 旧版单账本数据 → 默认账本（旧 key 原样保留，方便回退查看）
  // 没有旧数据时使用空白账本，不再给新设备生成演示账户和流水
  let data: BookData = newBookData()
  let prefs: Prefs = { ...DEFAULT_PREFS }
  try {
    const raw = localStorage.getItem(OLD_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Partial<BookData> & Partial<Prefs>
      data = {
        accounts: saved.accounts ?? [],
        records: saved.records ?? [],
        categories: saved.categories ?? SEED_CATEGORIES,
        lastAcc: saved.lastAcc ?? '',
        lastCat: saved.lastCat ?? {},
        catAcc: saved.catAcc ?? {},
      }
      prefs = {
        rememberLast: saved.rememberLast ?? true,
        defaultHidden: saved.defaultHidden ?? true,
        reminderOn: saved.reminderOn ?? false,
        reminderTime: saved.reminderTime ?? '21:00',
        reminderFired: saved.reminderFired ?? '',
      }
    }
  } catch {
    // 旧数据损坏时用空白账本起步
  }

  const meta: Meta = {
    books: [{ id: DEFAULT_BOOK_ID, name: '默认账本', createdAt: Date.now() }],
    currentId: DEFAULT_BOOK_ID,
    prefs,
  }
  // 先写账本数据再写 meta：中途失败时下次启动仍能从旧 key 重新迁移
  saveBook(DEFAULT_BOOK_ID, data)
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    // 写入失败时本次仍可用，只是刷新后会重新迁移
  }
  return { meta, data }
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [init] = useState(loadInitial)
  const [books, setBooks] = useState<BookMeta[]>(init.meta.books)
  const [currentId, setCurrentId] = useState(init.meta.currentId)
  const [month, setMonth] = useState<string>(() => thisMonth())

  const [accounts, setAccounts] = useState<Account[]>(init.data.accounts)
  const [records, setRecords] = useState<Transaction[]>(init.data.records)
  const [categories, setCategories] = useState<Category[]>(init.data.categories)
  const [lastAcc, setLastAcc] = useState(init.data.lastAcc)
  const [lastCat, setLastCat] = useState<Partial<Record<TxType, string>>>(init.data.lastCat)
  const [catAcc, setCatAcc] = useState<Record<string, string>>(init.data.catAcc)

  const [rememberLast, setRememberLast] = useState(init.meta.prefs.rememberLast)
  const [defaultHidden, setDefaultHidden] = useState(init.meta.prefs.defaultHidden)
  const [reminderOn, setReminderOn] = useState(init.meta.prefs.reminderOn)
  const [reminderTime, setReminderTime] = useState(init.meta.prefs.reminderTime)
  const [reminderFired, setReminderFired] = useState(init.meta.prefs.reminderFired)
  const [dataVersion, setDataVersion] = useState(0)

  // 数据版本号：只用于通知「有改动」，不做实际存储
  useEffect(() => {
    setDataVersion((v) => v + 1)
  }, [accounts, records, categories, books])

  // 账本数据落盘：只写当前账本自己的 key
  useEffect(() => {
    saveBook(currentId, { accounts, records, categories, lastAcc, lastCat, catAcc })
  }, [currentId, accounts, records, categories, lastAcc, lastCat, catAcc])

  // 元信息落盘：账本列表、当前账本、全局偏好
  useEffect(() => {
    const meta: Meta = {
      books,
      currentId,
      prefs: { rememberLast, defaultHidden, reminderOn, reminderTime, reminderFired },
    }
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta))
    } catch {
      // 静默失败，不影响使用
    }
  }, [books, currentId, rememberLast, defaultHidden, reminderOn, reminderTime, reminderFired])

  // ---------- 多账本 ----------
  // 读某本账的数据并整体换到界面上（一次批处理，effect 只会写到新 key）
  const applyBook = (id: string) => {
    const d = loadBook(id)
    setAccounts(d.accounts)
    setRecords(d.records)
    setCategories(d.categories)
    setLastAcc(d.lastAcc)
    setLastCat(d.lastCat)
    setCatAcc(d.catAcc)
    setCurrentId(id)
    setMonth(thisMonth())
  }

  const switchBook = (id: string) => {
    if (id === currentId || !books.some((b) => b.id === id)) return
    applyBook(id)
  }

  // 新建：写一份初始数据后直接切过去（重名直接拒绝）
  const addBook = (name: string) => {
    const n = name.trim()
    if (!n || books.some((b) => b.name === n)) return false
    const id = `b${Date.now()}`
    saveBook(id, newBookData())
    setBooks((prev) => [...prev, { id, name: n, createdAt: Date.now() }])
    applyBook(id)
    return true
  }

  const renameBook = (id: string, name: string) => {
    const n = name.trim()
    if (!n) return false
    if (books.some((b) => b.id !== id && b.name === n)) return false
    setBooks((prev) => prev.map((b) => (b.id === id ? { ...b, name: n } : b)))
    return true
  }

  // 删除：至少保留一本；删的是当前本则切到剩下的第一本
  const deleteBook = (id: string) => {
    if (books.length <= 1) return false
    const rest = books.filter((b) => b.id !== id)
    if (rest.length === books.length) return false
    setBooks(rest)
    try {
      localStorage.removeItem(bookKey(id))
    } catch {
      // 删除失败也无妨，列表里已经看不到了
    }
    if (id === currentId) applyBook(rest[0].id)
    return true
  }

  // 当前账本直接用内存中的最新状态，其他账本从各自 key 读取，保证整包完整
  const createBackup = (): LedgerBackup => {
    const currentData: BookData = { accounts, records, categories, lastAcc, lastCat, catAcc }
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      meta: {
        books,
        currentId,
        prefs: { rememberLast, defaultHidden, reminderOn, reminderTime, reminderFired },
      },
      books: Object.fromEntries(
        books.map((book) => [book.id, book.id === currentId ? currentData : loadBook(book.id)]),
      ),
    }
  }

  const restoreBackup = (raw: unknown) => {
    const backup = parseBackup(raw)
    // 先写完所有新账本，再切换 meta；任何一步失败都不删除旧数据
    try {
      backup.meta.books.forEach((book) => {
        localStorage.setItem(bookKey(book.id), JSON.stringify(backup.books[book.id]))
      })
      localStorage.setItem(META_KEY, JSON.stringify(backup.meta))
    } catch {
      throw new Error('本地存储写入失败，恢复未完成；云端备份未受影响')
    }

    // meta 已指向新数据，再清理本次快照之外的旧账本 key
    const validKeys = new Set(backup.meta.books.map((book) => bookKey(book.id)))
    const obsoleteKeys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith('funds.book.') && key.endsWith('.v2') && !validKeys.has(key)) {
        obsoleteKeys.push(key)
      }
    }
    obsoleteKeys.forEach((key) => {
      try {
        localStorage.removeItem(key)
      } catch {
        // 多余 key 不影响恢复后的正常使用
      }
    })

    setBooks(backup.meta.books)
    setRememberLast(backup.meta.prefs.rememberLast)
    setDefaultHidden(backup.meta.prefs.defaultHidden)
    setReminderOn(backup.meta.prefs.reminderOn)
    setReminderTime(backup.meta.prefs.reminderTime)
    setReminderFired(backup.meta.prefs.reminderFired)
    applyBook(backup.meta.currentId)
    return {
      bookCount: backup.meta.books.length,
      recordCount: Object.values(backup.books).reduce((sum, book) => sum + book.records.length, 0),
    }
  }

  const currentBook =
    books.find((b) => b.id === currentId) ?? { id: currentId, name: '默认账本', createdAt: 0 }

  const addRecord = (r: Omit<Transaction, 'id'>) =>
    setRecords((prev) => [{ ...r, id: Date.now() }, ...prev])

  // 编辑：保持原记录的时间与位置
  const updateRecord = (id: number, patch: Omit<Transaction, 'id' | 'time'>) =>
    setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const deleteRecord = (id: number) => setRecords((prev) => prev.filter((r) => r.id !== id))

  // ---------- 账户管理 ----------
  const addAccount = (a: Omit<Account, 'id'>) =>
    setAccounts((prev) => [...prev, { ...a, id: `a${Date.now()}` }])

  const updateAccount = (id: string, patch: Omit<Account, 'id'>) =>
    setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))

  // ---------- 分类管理 ----------
  // 新增：同类型下重名直接拒绝，调用方据此提示
  const addCategory = (type: Category['type'], name: string) => {
    const n = name.trim()
    if (!n || categories.some((c) => c.type === type && c.name === n)) return false
    setCategories((prev) => [...prev, { name: n, type }])
    return true
  }

  // 重命名：历史记录的 cat 一起改，统计与明细不会出现两个分类
  const renameCategory = (type: Category['type'], oldName: string, newName: string) => {
    const n = newName.trim()
    if (!n || n === oldName) return false
    if (categories.some((c) => c.type === type && c.name === n)) return false
    setCategories((prev) =>
      prev.map((c) => (c.type === type && c.name === oldName ? { ...c, name: n } : c)),
    )
    setRecords((prev) =>
      prev.map((r) =>
        r.type === type && r.cat === oldName ? { ...r, cat: n } : r,
      ),
    )
    return true
  }

  // 删除：只删分类本身，被流水引用时由调用方先拦截
  const removeCategory = (type: Category['type'], name: string) =>
    setCategories((prev) => prev.filter((c) => !(c.type === type && c.name === name)))

  // 删除账户时顺手清掉指向它的记账记忆，避免带出不存在的账户
  const deleteAccount = (id: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== id))
    setLastAcc((prev) => (prev === id ? '' : prev))
    setCatAcc((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== id)) as Record<
        string,
        string
      >,
    )
  }

  const remember = (type: TxType, cat: string, acc: string) => {
    if (!cat || !acc) return
    setCatAcc((prev) => ({ ...prev, [`${type}|${cat}`]: acc }))
  }

  // 记住某类型上次用的分类（对齐原型 state.lastCat[type] = cat）
  const rememberCat = (type: TxType, cat: string) => {
    if (!cat || type === 'transfer') return
    setLastCat((prev) => ({ ...prev, [type]: cat }))
  }

  const suggestAcc = (type: TxType, cat: string) => {
    if (!cat) return lastAcc
    const key = `${type}|${cat}`
    if (catAcc[key]) return catAcc[key]
    const cnt: Record<string, number> = {}
    records.forEach((r) => {
      if (r.type === type && r.cat === cat && r.acc) cnt[r.acc] = (cnt[r.acc] || 0) + 1
    })
    let best = ''
    let bc = 0
    for (const [id, c] of Object.entries(cnt)) {
      if (c > bc) {
        bc = c
        best = id
      }
    }
    return best || lastAcc
  }

  return (
    <Ctx.Provider
      value={{
        accounts,
        records,
        month,
        setMonth,
        addRecord,
        updateRecord,
        deleteRecord,
        addAccount,
        updateAccount,
        deleteAccount,
        categories,
        addCategory,
        renameCategory,
        removeCategory,
        reminderOn,
        setReminderOn,
        reminderTime,
        setReminderTime,
        reminderFired,
        setReminderFired,
        lastAcc,
        lastCat,
        catAcc,
        rememberLast,
        setRememberLast,
        defaultHidden,
        setDefaultHidden,
        suggestAcc,
        remember,
        rememberCat,
        setLastAcc,
        books,
        currentBook,
        switchBook,
        addBook,
        renameBook,
        deleteBook,
        createBackup,
        restoreBackup,
        dataVersion,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useLedger() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useLedger must be used within LedgerProvider')
  return ctx
}
