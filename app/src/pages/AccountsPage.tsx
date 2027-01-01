import { useState } from 'react'
import { Eye, EyeOff, Pencil, Plus, ChevronDown, ChevronUp } from 'lucide-react'
import {
  bal,
  holdingMV,
  holdingsOf,
  holdingsMV,
  inkOn,
  nf,
  priceOf,
  stockCash,
  stockTotal,
  sumType,
  netWorth as calcNetWorth,
} from '../data/calc'
import { useLedger } from '../store'
import { isQuoteToday, usePriceMap, useQuotes } from '../quotes'
import { QuoteNumber } from '../components/QuoteNumber'
import type { AccountType } from '../types'

export function AccountsPage({
  onOpenAcc,
  onOpenAccMgr,
  onNewStockAcc,
}: {
  onOpenAcc: (id: string) => void
  onOpenAccMgr: (isNew: boolean, type?: AccountType) => void
  onNewStockAcc: () => void
}) {
  const { accounts, records, defaultHidden } = useLedger()
  // 初始是否隐藏金额跟随「我的」里的设置，页内仍可临时点眼睛切换（与明细页各自独立）
  const [hidden, setHidden] = useState(defaultHidden)
  const [foldStock, setFoldStock] = useState(true)
  const prices = usePriceMap()
  const { quotes, updatedAt } = useQuotes()

  const cash = accounts.filter((a) => a.type === 'cash')
  const credit = accounts.filter((a) => a.type === 'credit')
  const stockAcc = accounts.filter((a) => a.type === 'stock')
  const holdings = holdingsOf(records)

  const cashSum = sumType('cash', accounts, records)
  const debtSum = sumType('credit', accounts, records)
  const net = calcNetWorth(accounts, records, prices)
  const stockSum = stockTotal(accounts, records, prices)
  // 全部持仓市值，用于算个股仓位占比
  const holdingsSum = holdingsMV(holdings, prices)

  const fmt = (txt: string) => (hidden ? '＊＊＊＊' : txt)
  const fv = (n: number) => fmt(nf(n))
  const quoteTime = updatedAt
    ? new Date(updatedAt).toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5)
    : ''

  return (
    <div className="px-4 pt-1 pb-4">
      {/* 净资产 hero */}
      <div
        className="rounded-[18px] p-[18px] mb-3 relative"
        style={{ background: 'linear-gradient(160deg,#E9F4FE 0%,#F3FAFF 100%)' }}
      >
        <div className="text-[13px] text-[#4A5A6A] mb-[2px]">净资产</div>
        <div className="text-[40px] font-bold tracking-[-0.02em] leading-[1.15] tnum">
          {fv(net)}
          <span className="text-[16px] font-medium text-[#4A5A6A] ml-1">元</span>
        </div>
        <button
          onClick={() => setHidden(!hidden)}
          className="absolute top-4 right-4 w-[30px] h-[30px] rounded-full flex items-center justify-center text-[#3E4E5E]"
          style={{ backgroundColor: 'rgba(255,255,255,.5)' }}
          aria-label="隐藏金额"
        >
          {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
        <div className="flex mt-[14px] pt-[14px] border-t border-[rgba(120,140,160,.18)]">
          <div className="flex-1">
            <div className="text-[12px] text-[#5B6B7B] mb-[2px]">现金账户</div>
            <div className="text-[16px] font-semibold tnum text-red">{fv(cashSum)}</div>
          </div>
          <div className="flex-1">
            <div className="text-[12px] text-[#5B6B7B] mb-[2px]">负债</div>
            <div className="text-[16px] font-semibold tnum text-green-d">{fmt('-' + nf(debtSum))}</div>
          </div>
          <div className="flex-1">
            <div className="text-[12px] text-[#5B6B7B] mb-[2px]">股票账户</div>
            <div className="text-[16px] font-semibold tnum text-red">
              <QuoteNumber
                value={stockSum}
                text={fv(stockSum)}
                at={hidden ? 0 : updatedAt}
              />
            </div>
          </div>
        </div>
      </div>

      <AccountCard
        title="现金账户"
        type="cash"
        list={cash}
        records={records}
        hidden={hidden}
        label="余额"
        onOpenAcc={onOpenAcc}
        onOpenAccMgr={onOpenAccMgr}
      />
      <AccountCard
        title="信贷账户"
        type="credit"
        list={credit}
        records={records}
        hidden={hidden}
        label="欠款"
        onOpenAcc={onOpenAcc}
        onOpenAccMgr={onOpenAccMgr}
      />

      {/* 股票账户：＋ 新增股票账户，持仓由买入/卖出记录派生 */}
      <div className="bg-white rounded-r px-[14px] py-[14px] mb-3">
        <div className="flex items-center justify-between mb-[10px]">
          <h3 className="text-[14px] font-semibold">股票账户</h3>
          <div className="flex gap-3 text-[#B4BABF]">
            <button onClick={onNewStockAcc} aria-label="新增股票账户">
              <Plus size={16} />
            </button>
            <button onClick={() => onOpenAccMgr(false)} aria-label="管理账户">
              <Pencil size={14} />
            </button>
          </div>
        </div>

        {stockAcc.length === 0 && (
          <div className="text-[12.5px] text-ink-3 pb-[6px]">
            还没有股票账户，点右上「＋」新建
          </div>
        )}

        {stockAcc.map((a) => {
          const accHoldings = holdingsOf(records, a.id)
          const total = bal(a, records) + holdingsMV(accHoldings, prices)
          return (
            <div
              key={a.id}
              onClick={() => onOpenAcc(a.id)}
              className="flex items-center gap-2 py-[7px] cursor-pointer"
            >
              <span
                className="text-[12px] px-[9px] py-[2px] rounded-[6px] font-medium flex-none"
                style={{ backgroundColor: a.color, color: inkOn(a.color) }}
              >
                {a.name}
              </span>
              {accHoldings.length > 0 && (
                <span className="text-[11px] text-ink-3 tnum flex-none">
                  {accHoldings.length} 只持仓
                </span>
              )}
              <span className="flex-1" />
              <span className="text-[13px] tnum">
                <span className="text-[11px] text-ink-3 mr-1">总资产</span>
                <QuoteNumber value={total} text={fv(total)} at={hidden ? 0 : updatedAt} />
              </span>
            </div>
          )
        })}

        <div className="flex items-center justify-between py-[7px] text-[12.5px] text-ink-2 border-t border-line mt-[6px]">
          <span>其中：可用现金</span>
          <span className="tnum text-ink font-medium">{fv(stockCash(accounts, records))}</span>
        </div>
        <div className="flex items-center justify-between py-[7px] text-[12.5px] text-ink-2">
          <span>其中：持仓市值</span>
          <span className="tnum text-ink font-medium">
            <QuoteNumber
              value={holdingsMV(holdings, prices)}
              text={fv(holdingsMV(holdings, prices))}
              at={hidden ? 0 : updatedAt}
            />
          </span>
        </div>

        {holdings.length > 0 && (
          <>
            <button
              onClick={() => setFoldStock(!foldStock)}
              className="flex items-center gap-1 text-ink-3 text-[12px] py-1"
            >
              {foldStock ? '展开持仓明细' : '收起持仓明细'}
              {foldStock ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
            </button>

            {!foldStock && (
              <div className="overflow-x-auto no-scrollbar mt-[6px]">
                <div className="min-w-[432px]">
                  {/* 表头：两行字段的读法写在斜杠两侧 */}
                  <div className="flex items-end gap-2 pb-[6px] border-b border-line">
                    <div className="sticky left-0 z-[2] bg-white w-[98px] flex-none text-[9.5px] text-ink-3">
                      名称/市值
                    </div>
                    <div className="w-[54px] flex-none text-right text-[9.5px] text-ink-3">
                      持股/可卖
                    </div>
                    <div className="w-[56px] flex-none text-right text-[9.5px] text-ink-3">
                      现价/成本
                    </div>
                    <div className="w-[70px] flex-none text-right text-[9.5px] text-ink-3">
                      持仓盈亏
                    </div>
                    <div className="w-[70px] flex-none text-right text-[9.5px] text-ink-3">
                      今日盈亏
                    </div>
                    <div className="w-[44px] flex-none text-right text-[9.5px] text-ink-3">
                      仓位
                    </div>
                  </div>

                  {holdings.map((h) => {
                    const q = quotes[h.code]
                    const price = priceOf(h.code, prices, h.cost)
                    const val = holdingMV(h, prices)
                    const pl = val - h.costTotal
                    const plPct = h.costTotal > 0 ? (pl / h.costTotal) * 100 : null
                    // 休市日行情停留在上一交易日，此时不显示「今日」盈亏
                    const qToday = !!q && isQuoteToday(q)
                    const todayPl = q && qToday ? (q.price - q.prevClose) * h.shares : null
                    const todayPct =
                      q && qToday && q.prevClose > 0
                        ? ((q.price - q.prevClose) / q.prevClose) * 100
                        : null
                    const pos = holdingsSum > 0 ? (val / holdingsSum) * 100 : null
                    const plCls = pl >= 0 ? 'text-red' : 'text-green-d'
                    const todayCls = (todayPl ?? 0) >= 0 ? 'text-red' : 'text-green-d'
                    const at = hidden ? 0 : updatedAt
                    return (
                      <div
                        key={`${h.accId}-${h.code}`}
                        className="flex items-center gap-2 py-[9px] border-b border-[#F5F6F8] last:border-b-0"
                      >
                        {/* 冻结列：名称 + 市值 */}
                        <div className="sticky left-0 z-[1] bg-white w-[98px] flex-none pr-1">
                          <div className="text-[12.5px] font-medium truncate">{h.name}</div>
                          <div className="text-[10.5px] text-ink-3 tnum mt-[1px]">
                            <QuoteNumber value={val} text={fv(val)} at={at} />
                          </div>
                        </div>

                        {/* 持股 / 可卖 */}
                        <div className="w-[54px] flex-none text-right">
                          <div className="text-[12.5px] font-medium tnum">{h.shares}</div>
                          <div className="text-[10.5px] text-ink-3 tnum mt-[1px]">
                            {h.available}
                          </div>
                        </div>

                        {/* 现价 / 成本 */}
                        <div className="w-[56px] flex-none text-right">
                          <div className="text-[12.5px] font-medium tnum">
                            <QuoteNumber value={price} text={price.toFixed(2)} at={updatedAt} />
                          </div>
                          <div className="text-[10.5px] text-ink-3 tnum mt-[1px]">
                            {h.cost.toFixed(3)}
                          </div>
                        </div>

                        {/* 持仓盈亏：金额 / 百分比 */}
                        <div className={`w-[70px] flex-none text-right ${plCls}`}>
                          <div className="text-[12.5px] font-semibold tnum">
                            <QuoteNumber
                              value={pl}
                              text={
                                hidden
                                  ? '＊＊＊＊'
                                  : `${pl >= 0 ? '+' : '-'}${nf(Math.abs(pl))}`
                              }
                              at={at}
                            />
                          </div>
                          <div className="text-[10.5px] tnum mt-[1px]">
                            <QuoteNumber
                              value={pl}
                              text={
                                plPct === null
                                  ? '—'
                                  : `${plPct >= 0 ? '+' : '-'}${Math.abs(plPct).toFixed(2)}%`
                              }
                              at={updatedAt}
                            />
                          </div>
                        </div>

                        {/* 今日盈亏：金额 / 百分比 */}
                        <div
                          className={`w-[70px] flex-none text-right ${
                            todayPl === null ? 'text-ink-3' : todayCls
                          }`}
                        >
                          <div className="text-[12.5px] font-semibold tnum">
                            <QuoteNumber
                              value={todayPl ?? 0}
                              text={
                                todayPl === null
                                  ? '--'
                                  : hidden
                                    ? '＊＊＊＊'
                                    : `${todayPl >= 0 ? '+' : '-'}${nf(Math.abs(todayPl))}`
                              }
                              at={todayPl === null || hidden ? 0 : updatedAt}
                            />
                          </div>
                          <div className="text-[10.5px] tnum mt-[1px]">
                            <QuoteNumber
                              value={todayPl ?? 0}
                              text={
                                todayPct === null
                                  ? '--'
                                  : `${todayPct >= 0 ? '+' : '-'}${Math.abs(todayPct).toFixed(2)}%`
                              }
                              at={todayPct === null ? 0 : updatedAt}
                            />
                          </div>
                        </div>

                        {/* 个股仓位（占全部持仓市值） */}
                        <div className="w-[44px] flex-none text-right text-[11.5px] tnum text-ink-2">
                          {pos === null ? '—' : `${pos.toFixed(2)}%`}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="text-[10px] text-ink-3 mt-[6px]">
              {quoteTime ? `行情更新于 ${quoteTime}` : '行情加载中，稍后自动刷新'}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function AccountCard({
  title,
  type,
  list,
  records,
  hidden,
  label,
  onOpenAcc,
  onOpenAccMgr,
}: {
  title: string
  // 本卡片对应的账户类型：点「＋」新增时按它预选，避免信贷组也弹成现金账户
  type: AccountType
  list: import('../types').Account[]
  records: import('../types').Transaction[]
  hidden: boolean
  label: string
  onOpenAcc: (id: string) => void
  onOpenAccMgr: (isNew: boolean, type?: AccountType) => void
}) {
  const fmt = (txt: string) => (hidden ? '＊＊＊＊' : txt)
  return (
    <div className="bg-white rounded-r px-[14px] py-[14px] mb-3">
      <div className="flex items-center justify-between mb-[10px]">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        <div className="flex gap-3 text-[#B4BABF]">
          <button onClick={() => onOpenAccMgr(true, type)} aria-label="新增账户">
            <Plus size={16} />
          </button>
          <button onClick={() => onOpenAccMgr(false)} aria-label="管理账户">
            <Pencil size={14} />
          </button>
        </div>
      </div>
      {list.map((a) => (
        <div
          key={a.id}
          onClick={() => onOpenAcc(a.id)}
          className="flex items-center gap-2 py-[7px] cursor-pointer"
        >
          <span
            className="text-[12px] px-[9px] py-[2px] rounded-[6px] font-medium flex-none"
            style={{ backgroundColor: a.color, color: inkOn(a.color) }}
          >
            {a.name}
          </span>
          <span className="flex-1" />
          <span className="text-[13px] tnum">
            <span className="text-[11px] text-ink-3 mr-1">{label}</span>
            {fmt(nf(bal(a, records)))}
          </span>
        </div>
      ))}
    </div>
  )
}
