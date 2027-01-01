import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLedger } from '../store'
import { useBackLayer } from '../useBackLayer'
import {
  bal,
  groupByDay,
  holdingMV,
  holdingsOf,
  holdingsMV,
  iso,
  nf,
  pretty,
  priceOf,
  rawDelta,
  shortAcc,
  tradeCash,
  tradesOf,
  weekday,
} from '../data/calc'
import { CategoryIcon } from '../components/CategoryIcon'
import { TradeSheet } from '../components/TradeSheet'
import { QuoteNumber } from '../components/QuoteNumber'
import { isQuoteToday, usePriceMap, useQuotes } from '../quotes'
import type { TradeSide, Transaction } from '../types'

// 账户详情（对齐原型 .detail / openAccDetail）；股票账户额外展示持仓与买卖记录
export function AccDetail({
  accId,
  onClose,
  onToast,
}: {
  accId: string
  onClose: () => void
  onToast: (msg: string) => void
}) {
  useBackLayer(true, onClose)
  const { accounts, records, addRecord } = useLedger()
  const [calib, setCalib] = useState(false)
  useBackLayer(calib, () => setCalib(false))
  const [target, setTarget] = useState('')
  const [trade, setTrade] = useState<{
    side: TradeSide
    editing?: Transaction | null
    presetCode?: string
  } | null>(null)
  useBackLayer(!!trade, () => setTrade(null))

  const prices = usePriceMap()
  const { quotes, updatedAt } = useQuotes()

  const acc = accounts.find((a) => a.id === accId)
  const isStock = acc?.type === 'stock'
  const holdings = useMemo(
    () => (acc && isStock ? holdingsOf(records, acc.id) : []),
    [records, acc?.id, isStock],
  )

  if (!acc) return null

  const isCredit = acc.type === 'credit'
  const current = bal(acc, records)
  const mv = holdingsMV(holdings, prices)
  const costSum = holdings.reduce((s, h) => s + h.costTotal, 0)
  const pnl = mv - costSum

  // 这笔记录对该账户的净资产影响：正=流入，负=流出（信贷账户方向相反）
  // 余额校准已经是「显示口径」的差额，不再按信贷方向翻转
  const delta = (r: Transaction) => {
    if (r.type === 'adjust') return r.amount
    const d = rawDelta(r, acc)
    return acc.type === 'credit' ? -d : d
  }

  const flows = records
    .filter((r) => r.acc === accId || r.toAcc === accId)
    .sort((x, y) => (x.date !== y.date ? (x.date < y.date ? 1 : -1) : x.time < y.time ? 1 : -1))

  // 股票账户的买卖单独成块，资金流水里只留转账、校准等
  const flowList = isStock ? flows.filter((r) => r.type !== 'trade') : flows
  const groups = groupByDay(flowList)

  let fin = 0
  let fout = 0
  flowList.forEach((r) => {
    const d = delta(r)
    if (d >= 0) fin += d
    else fout += Math.abs(d)
  })

  const trades = isStock ? tradesOf(records, acc.id) : []
  const quoteTime = updatedAt
    ? new Date(updatedAt).toLocaleTimeString('zh-CN', { hour12: false })
    : ''

  return (
    <div
      className="absolute inset-0 z-[25] bg-bg flex flex-col pt-[env(safe-area-inset-top)]"
      style={{ animation: 'detailIn .28s cubic-bezier(.22,.61,.36,1)' }}
      role="dialog"
      aria-modal="true"
      aria-label="账户明细"
    >
      <div className="flex-none h-[54px] flex items-center gap-1.5 px-[10px] bg-white border-b border-line">
        <button
          onClick={onClose}
          className="w-[38px] h-[38px] rounded-full flex items-center justify-center text-ink"
          aria-label="返回"
        >
          <ChevronLeft size={20} strokeWidth={1.9} />
        </button>
        <span className="text-[15px] font-semibold truncate flex-1">{acc.name}</span>
        {!isStock && (
          <button
            onClick={() => {
              setTarget(String(current))
              setCalib(true)
            }}
            className="text-[13px] font-semibold text-green-deep px-2 py-1 flex-none"
          >
            校准
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-[14px] pb-6">
        {isStock ? (
          <>
            {/* 股票账户：总资产 = 可用现金 + 持仓市值 */}
            <div
              className="rounded-[16px] px-[18px] py-4 mb-3"
              style={{ background: 'linear-gradient(160deg,#E9F4FE 0%,#F3FAFF 100%)' }}
            >
              <div className="text-[12px] text-[#4A5A6A] mb-[2px]">总资产</div>
              <div className="text-[30px] font-bold tracking-[-0.01em] leading-[1.2] tnum">
                <QuoteNumber
                  value={current + mv}
                  text={nf(current + mv)}
                  at={updatedAt}
                />
              </div>
              <div className="flex mt-[12px] pt-[10px] border-t border-[rgba(120,140,160,.18)]">
                <div className="flex-1">
                  <div className="text-[11px] text-[#5B6B7B] mb-[2px]">可用现金</div>
                  <div className="text-[14px] font-semibold tnum">{nf(current)}</div>
                </div>
                <div className="flex-1">
                  <div className="text-[11px] text-[#5B6B7B] mb-[2px]">持仓市值</div>
                  <div className="text-[14px] font-semibold tnum">
                    <QuoteNumber value={mv} text={nf(mv)} at={updatedAt} />
                  </div>
                </div>
                <div className="flex-1">
                  <div className="text-[11px] text-[#5B6B7B] mb-[2px]">持仓盈亏</div>
                  <div
                    className={`text-[14px] font-semibold tnum ${
                      pnl >= 0 ? 'text-red' : 'text-green-d'
                    }`}
                  >
                    <QuoteNumber
                      value={pnl}
                      text={`${pnl >= 0 ? '+' : '-'}${nf(Math.abs(pnl))}`}
                      at={updatedAt}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-[10px] mb-3">
              <button
                onClick={() => setTrade({ side: 'buy' })}
                className="flex-1 h-10 rounded-[11px] bg-green text-white text-[14px] font-semibold"
              >
                买入
              </button>
              <button
                onClick={() => setTrade({ side: 'sell' })}
                className="flex-1 h-10 rounded-[11px] bg-white text-red text-[14px] font-semibold border border-line"
              >
                卖出
              </button>
            </div>

            {/* 持仓：数量与成本都由买入/卖出记录派生，不提供手动编辑 */}
            <div className="bg-white rounded-r px-[14px] mb-3">
              <div className="flex items-center justify-between pt-[13px] pb-[10px]">
                <span className="text-[14px] font-semibold">持仓</span>
                <span className="text-[11px] text-ink-3 tnum">
                  {quoteTime ? `行情 ${quoteTime}` : '行情加载中'}
                </span>
              </div>
              {holdings.length === 0 && (
                <div className="pb-[18px] text-[12.5px] text-ink-3">
                  还没有持仓，点上方「买入」记录第一笔
                </div>
              )}
              {holdings.map((h) => {
                const p = priceOf(h.code, prices, h.cost)
                const value = holdingMV(h, prices)
                const hp = value - h.costTotal
                const q = quotes[h.code]
                // 休市日行情停留在上一交易日，此时不显示「今日」盈亏
                const todayPl =
                  q && isQuoteToday(q) ? (q.price - q.prevClose) * h.shares : null
                return (
                  <button
                    key={h.code}
                    onClick={() => setTrade({ side: 'sell', presetCode: h.code })}
                    className="w-full text-left py-[11px] border-t border-line"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="text-[14px] font-medium truncate flex-1">{h.name}</span>
                      <QuoteNumber
                        value={value}
                        text={nf(value)}
                        at={updatedAt}
                        className="text-[14px] font-semibold tnum flex-none"
                      />
                      <ChevronRight size={13} className="text-[#C6CBD1] flex-none" />
                    </div>
                    <div className="flex items-baseline gap-2 mt-[3px]">
                      <span className="text-[11px] text-ink-3 tnum flex-1">
                        {h.code} · 持仓 {h.shares} · 可用 {h.available}
                      </span>
                      <QuoteNumber
                        value={hp}
                        text={`${hp >= 0 ? '+' : '-'}${nf(Math.abs(hp))} (${hp >= 0 ? '+' : '-'}${
                          h.costTotal > 0
                            ? Math.abs((hp / h.costTotal) * 100).toFixed(2)
                            : '0.00'
                        }%)`}
                        at={updatedAt}
                        className={`text-[11.5px] font-medium tnum flex-none ${
                          hp >= 0 ? 'text-red' : 'text-green-d'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] text-ink-3 tnum mt-[3px]">
                      成本 {h.cost.toFixed(3)} · 现价{' '}
                      <QuoteNumber value={p} text={p.toFixed(2)} at={updatedAt} />
                      {todayPl !== null && (
                        <span className={todayPl >= 0 ? 'text-red' : 'text-green-d'}>
                          {' · '}当日{' '}
                          <QuoteNumber
                            value={todayPl}
                            text={`${todayPl >= 0 ? '+' : '-'}${nf(Math.abs(todayPl))}`}
                            at={updatedAt}
                          />
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* 交易记录 */}
            {trades.length > 0 && (
              <div className="bg-white rounded-r px-[14px] mb-3">
                <div className="pt-[13px] pb-[6px] text-[14px] font-semibold">交易记录</div>
                {trades.map((r) => {
                  const cash = tradeCash(r)
                  const pos = cash >= 0
                  return (
                    <button
                      key={r.id}
                      onClick={() => setTrade({ side: r.side ?? 'buy', editing: r })}
                      className="w-full flex items-center gap-[11px] py-[11px] border-t border-line text-left"
                    >
                      <CategoryIcon cat={r.cat} type="trade" tone={pos ? 'inc' : 'exp'} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-[6px]">
                          <span className="text-[13.5px] font-medium truncate">{r.note}</span>
                        </div>
                        <div className="text-[11px] text-ink-3 tnum mt-[2px]">
                          {r.date.slice(5)} {r.time} · {r.shares} 股 × {(r.price ?? 0).toFixed(2)}
                          {r.fee ? ` · 费 ${nf(r.fee)}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-[14.5px] font-semibold tnum ${
                          pos ? 'text-red' : 'text-green-deep'
                        }`}
                      >
                        {pos ? '+' : '-'}
                        {nf(Math.abs(cash))}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* 其他资金流水（银证转账、校准等） */}
            {groups.map((g) => (
              <div key={g.date} className="bg-white rounded-r px-[14px] mb-3">
                <div className="text-[13px] font-semibold pt-[13px] pb-[9px]">
                  {pretty(g.date)} {weekday(g.date)}
                </div>
                {g.items.map((r) => {
                  const d = delta(r)
                  const pos = d >= 0
                  return (
                    <div
                      key={r.id}
                      className="flex items-center gap-[11px] py-[11px] border-t border-line"
                    >
                      <CategoryIcon cat={r.cat} type={r.type} tone={pos ? 'inc' : 'exp'} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[13.5px] font-medium truncate">{r.note}</div>
                        <div className="text-[11px] text-ink-3 tnum mt-[2px]">
                          {r.time} · {r.cat}
                        </div>
                      </div>
                      <span
                        className={`text-[14.5px] font-semibold tnum ${
                          pos ? 'text-red' : 'text-green-deep'
                        }`}
                      >
                        {pos ? '+' : '-'}
                        {nf(Math.abs(d))}
                      </span>
                    </div>
                  )
                })}
              </div>
            ))}
          </>
        ) : (
          <>
            <div
              className="rounded-[16px] px-[18px] py-4 mb-3"
              style={{ background: 'linear-gradient(160deg,#E9F4FE 0%,#F3FAFF 100%)' }}
            >
              <div className="text-[12px] text-[#4A5A6A] mb-[2px]">
                {isCredit ? '当前欠款' : '当前余额'}
              </div>
              <div className="text-[30px] font-bold tracking-[-0.01em] leading-[1.2] tnum">
                {nf(current)}
              </div>
              <div className="text-[12px] text-[#5B6B7B] mt-[10px] pt-[9px] border-t border-[rgba(120,140,160,.18)]">
                共 <b className="font-semibold tnum">{flows.length}</b> 笔 · 累计流入{' '}
                <b className="font-semibold tnum">{nf(fin)}</b> · 累计流出{' '}
                <b className="font-semibold tnum">{nf(fout)}</b>
              </div>
            </div>

            {flows.length === 0 && (
              <div className="bg-white rounded-r px-6 py-[38px] text-center">
                <div className="text-[14px] font-semibold">这个账户还没有流水</div>
              </div>
            )}

            {groups.map((g) => (
              <div key={g.date} className="bg-white rounded-r px-[14px] mb-3">
                <div className="flex items-center justify-between pt-[13px] pb-[10px] gap-2">
                  <span className="text-[14px] font-semibold flex-1 min-w-0 whitespace-nowrap">
                    {pretty(g.date)} {weekday(g.date)}
                  </span>
                </div>
                {g.items.map((r) => {
                  const d = delta(r)
                  const pos = d >= 0
                  const other = accounts.find(
                    (a) => a.id === (r.acc === accId ? r.toAcc : r.acc),
                  )
                  const label =
                    r.type === 'transfer'
                      ? r.acc === accId
                        ? `转出至 ${other ? shortAcc(other.name) : ''}`
                        : `来自 ${other ? shortAcc(other.name) : ''}`
                      : r.cat
                  return (
                    <div
                      key={r.id}
                      className="flex items-center gap-[11px] py-[11px] border-t border-line px-1 rounded-lg"
                    >
                      <CategoryIcon cat={r.cat} type={r.type} tone={pos ? 'inc' : 'exp'} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-[6px] mb-1">
                          <span className="text-[12px] text-ink-3 tnum flex-none">{r.time}</span>
                          <span className="text-[14px] font-medium truncate">{r.note}</span>
                        </div>
                        <div className="flex items-center gap-[5px] flex-wrap">
                          <span className="text-[11px] px-[7px] py-[1px] rounded-[5px] border border-line text-ink-2 bg-white">
                            {label}
                          </span>
                        </div>
                      </div>
                      <div
                        className={`text-[15px] font-semibold tnum flex-none ${
                          pos ? 'text-red' : 'text-green-d'
                        }`}
                      >
                        {pos ? '+' : '-'}
                        {nf(Math.abs(d))}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </>
        )}
      </div>

      {/* 买入 / 卖出 */}
      {trade && (
        <TradeSheet
          acc={acc}
          side={trade.side}
          editing={trade.editing ?? null}
          presetCode={trade.presetCode}
          onClose={() => setTrade(null)}
          onToast={onToast}
        />
      )}

      {/* 余额校准 */}
      {calib && (
        <CalibSheet
          accName={acc.name}
          isCredit={isCredit}
          current={current}
          value={target}
          onChange={setTarget}
          onClose={() => setCalib(false)}
          onSave={(v) => {
            const diff = v - current
            if (Math.abs(diff) < 0.005) {
              onToast('余额一致，无需校准')
              setCalib(false)
              return
            }
            const now = new Date()
            addRecord({
              type: 'adjust',
              amount: diff,
              cat: '余额校准',
              acc: acc.id,
              note: '余额校准',
              date: iso(now),
              time: `${String(now.getHours()).padStart(2, '0')}:${String(
                now.getMinutes(),
              ).padStart(2, '0')}`,
            })
            setCalib(false)
            onToast(`已校准 ${diff > 0 ? '+' : '-'}${nf(Math.abs(diff))} 元`)
          }}
        />
      )}
    </div>
  )
}

function CalibSheet({
  accName,
  isCredit,
  current,
  value,
  onChange,
  onClose,
  onSave,
}: {
  accName: string
  isCredit: boolean
  current: number
  value: string
  onChange: (v: string) => void
  onClose: () => void
  onSave: (v: number) => void
}) {
  const v = parseFloat(value)
  const ready = Number.isFinite(v)
  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-[26]" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[27] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label="余额校准"
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">余额校准</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            取消
          </button>
        </div>
        <div className="text-[12px] text-ink-3 mb-[2px]">{accName}</div>
        <div className="flex items-center justify-between py-[6px] text-[12.5px] text-ink-2">
          <span>App 当前{isCredit ? '欠款' : '余额'}</span>
          <span className="tnum text-ink font-medium">{nf(current)}</span>
        </div>

        <div className="mt-[10px]">
          <div className="text-[11px] text-ink-3 mb-[5px]">实际{isCredit ? '欠款' : '余额'}</div>
          <input
            autoFocus
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            className="w-full border-none text-[20px] py-[6px] outline-none bg-transparent tnum font-semibold"
            style={{ borderBottom: '1px solid #EDEFF2' }}
            aria-label={isCredit ? '实际欠款' : '实际余额'}
          />
        </div>

        <p className="text-[11.5px] text-ink-3 leading-[1.55] mt-[12px]">
          保存后会生成一条「余额校准」记录补齐差额；它只影响账户余额，不计入收入/支出统计。
        </p>

        <button
          onClick={() => onSave(v)}
          disabled={!ready}
          className="w-full mt-[16px] h-11 rounded-[11px] text-white text-[15px] font-semibold"
          style={{ background: '#2ED9A0', opacity: ready ? 1 : 0.5 }}
        >
          生成校准记录
        </button>
      </div>
    </>
  )
}
