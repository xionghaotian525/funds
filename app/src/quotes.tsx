import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLedger } from './store'

// 行情快照
export interface Quote {
  price: number // 现价
  prevClose: number // 昨收，用来算当日涨跌
  name: string
  at: number // 抓取时间戳
  // 行情所属交易日 yyyyMMdd。周末与节假日休市时，接口返回的是上一交易日的快照，
  // 据此判断「今日盈亏」是否有效。
  date?: string
}
type QuoteMap = Record<string, Quote>

const CACHE_KEY = 'funds.quotes.v1'
const POLL_MS = 15000 // 交易时段每 15 秒批量拉一次，约每分钟 4 次请求

// 代码 → 腾讯行情代码（6 开头沪市，其余按深市；只覆盖 A 股 / ETF）
export const secidOf = (code: string) => {
  const c = code.replace(/\D/g, '')
  if (c.length !== 6) return ''
  return c.startsWith('6') ? `sh${c}` : `sz${c}`
}

// A 股交易时段：工作日 9:30-11:30、13:00-15:00
export function isTradingTime(d = new Date()) {
  const day = d.getDay()
  if (day === 0 || day === 6) return false
  const t = d.getHours() * 60 + d.getMinutes()
  return (t >= 9 * 60 + 30 && t <= 11 * 60 + 30) || (t >= 13 * 60 && t <= 15 * 60)
}

// 行情是否属于今天。休市日（周末、节假日）接口返回的是上一交易日快照，
// 此时算出来的「今日盈亏」其实是上一交易日的涨跌，应当显示占位符。
export function isQuoteToday(q: { date?: string }, d = new Date()) {
  if (!q.date) return false
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return q.date === `${y}${m}${day}`
}

function loadCache(): QuoteMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as QuoteMap) : {}
  } catch {
    return {}
  }
}

// 腾讯行情：q=sh600000,sz000001，返回 GBK 编码文本
async function fetchQuotes(codes: string[]): Promise<QuoteMap> {
  const q = codes.map(secidOf).filter(Boolean).join(',')
  if (!q) return {}
  // 开发环境走 Vite 代理（浏览器直连腾讯接口会被跨域拦掉）
  const url = import.meta.env.DEV ? `/qt/q=${q}` : `https://qt.gtimg.cn/q=${q}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const text = new TextDecoder('gbk').decode(await res.arrayBuffer())
  const at = Date.now()
  const map: QuoteMap = {}
  for (const line of text.split(';')) {
    const m = line.match(/(?:sh|sz)(\d{6})="([^"]*)"/)
    if (!m) continue
    const f = m[2].split('~')
    const price = parseFloat(f[3])
    // 停牌或代码不存在时现价为 0，直接跳过
    if (!Number.isFinite(price) || price <= 0) continue
    // f[30] 为行情时间 yyyyMMddHHmmss，取前 8 位作为交易日
    const stamp = f[30] ?? ''
    map[m[1]] = {
      price,
      prevClose: parseFloat(f[4]) || price,
      name: f[1] || '',
      at,
      date: /^\d{8}/.test(stamp) ? stamp.slice(0, 8) : '',
    }
  }
  return map
}

interface QuoteCtxValue {
  quotes: QuoteMap
  updatedAt: number
  refresh: () => void
  // 手动录入代码时按需拉一次行情（不在持仓列表里的新代码也要能取到现价）
  loadCode: (code: string) => void
}
const QuoteCtx = createContext<QuoteCtxValue>({
  quotes: {},
  updatedAt: 0,
  refresh: () => {},
  loadCode: () => {},
})

export function QuoteProvider({ children }: { children: ReactNode }) {
  const { records } = useLedger()
  // 只要交易过的代码都拉行情，清仓后也能回看价格
  const codes = useMemo(() => {
    const set = new Set<string>()
    records.forEach((r) => {
      if (r.type === 'trade' && r.code) set.add(r.code)
    })
    return [...set].sort()
  }, [records])
  const key = codes.join(',')

  const [quotes, setQuotes] = useState<QuoteMap>(loadCache)
  const [updatedAt, setUpdatedAt] = useState(0)
  const busy = useRef(false)

  // 合并行情并落缓存
  const merge = (data: QuoteMap) => {
    if (!Object.keys(data).length) return
    setQuotes((prev) => {
      const next = { ...prev, ...data }
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next))
      } catch {
        // 忽略容量问题
      }
      return next
    })
    setUpdatedAt(Date.now())
  }

  const pull = async () => {
    if (!key || busy.current) return
    busy.current = true
    try {
      merge(await fetchQuotes(key.split(',')))
    } catch {
      // 网络异常时保留上次价格，不打扰用户
    } finally {
      busy.current = false
    }
  }

  const loadCode = async (code: string) => {
    if (code.length !== 6) return
    try {
      const data = await fetchQuotes([code])
      if (data[code]) merge(data)
    } catch {
      // 拉不到就让用户手动填
    }
  }

  useEffect(() => {
    if (!key) return
    pull()
    // 非交易时段或后台标签页不轮询；回到前台时补一次
    const id = window.setInterval(() => {
      if (isTradingTime() && !document.hidden) pull()
    }, POLL_MS)
    const onFocus = () => {
      if (isTradingTime()) pull()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return (
    <QuoteCtx.Provider value={{ quotes, updatedAt, refresh: pull, loadCode }}>
      {children}
    </QuoteCtx.Provider>
  )
}

export const useQuotes = () => useContext(QuoteCtx)

// 组件常用：代码 → 现价（传给 calc 里算市值 / 盈亏）
export function usePriceMap() {
  const { quotes } = useQuotes()
  return useMemo(
    () => Object.fromEntries(Object.entries(quotes).map(([k, v]) => [k, v.price])),
    [quotes],
  )
}
