import { useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react'
import { THIS_MONTH } from '../data/mock'
import { nf, pretty, weekday, groupByDay, recsOf, sumIn, sumOut, monthCN, monthShift } from '../data/calc'
import { RecordRow } from '../components/RecordRow'
import { useLedger } from '../store'

export function LedgerPage({
  onAddDay,
  onRecordTap,
}: {
  onAddDay: (date?: string) => void
  onRecordTap: (tx: import('../types').Transaction) => void
}) {
  const { records, month, setMonth, defaultHidden, currentBook } = useLedger()
  // 初始是否隐藏金额跟随「我的」里的设置，页内仍可临时点眼睛切换（与账户页各自独立）
  const [hidden, setHidden] = useState(defaultHidden)

  // 股票买卖属于资产内部转换，不计入收支流水
  const list = recsOf(records, month).filter((r) => r.type !== 'trade')
  const inc = sumIn(list)
  const out = sumOut(list)
  const balance = inc - out
  const groups = groupByDay(list)
  const atMax = month >= THIS_MONTH

  const fmt = (txt: string) => (hidden ? '＊'.repeat(4) : txt)

  return (
    <div className="px-4 pt-1 pb-4">
      {/* 标题行：左账本名 + 右月份切换，同一行 */}
      <div className="flex items-center justify-between min-h-[46px] py-1">
        <div className="flex items-center gap-[8px] min-w-0">
          <span className="w-[6px] h-[6px] rounded-full bg-green flex-none" aria-hidden />
          <h1 className="text-[17px] font-semibold truncate">{currentBook.name}</h1>
        </div>
        <div className="flex items-center gap-[6px] flex-none">
          <button
            onClick={() => setMonth(monthShift(month, -1))}
            className="w-[28px] h-[28px] rounded-[8px] bg-white border border-line flex items-center justify-center text-ink-2"
            aria-label="上个月"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="px-3 py-1 bg-white border border-line rounded-[8px] text-[13px] font-semibold min-w-[96px] text-center tnum">
            {monthCN(month)}
          </div>
          <button
            onClick={() => !atMax && setMonth(monthShift(month, 1))}
            className={`w-[28px] h-[28px] rounded-[8px] bg-white border border-line flex items-center justify-center text-ink-2 ${
              atMax ? 'opacity-30 pointer-events-none' : ''
            }`}
            aria-label="下个月"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* 本月结余 hero */}
      <div
        className="rounded-[18px] p-[18px] mb-3 relative"
        style={{ background: 'linear-gradient(160deg,#E9F4FE 0%,#F3FAFF 100%)' }}
      >
        <div className="text-[13px] text-[#4A5A6A] mb-[2px]">本月结余</div>
        <div className="text-[40px] font-bold tracking-[-0.02em] leading-[1.15] tnum">
          {fmt(nf(balance))}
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
            <div className="text-[12px] text-[#5B6B7B] mb-[2px]">本月收入</div>
            <div className="text-[17px] font-semibold tnum text-red">{fmt('+' + nf(inc))}</div>
          </div>
          <div className="flex-1">
            <div className="text-[12px] text-[#5B6B7B] mb-[2px]">本月支出</div>
            <div className="text-[17px] font-semibold tnum text-green-d">{fmt('-' + nf(out))}</div>
          </div>
        </div>
      </div>

      {/* 空状态 */}
      {groups.length === 0 && (
        <div className="bg-white rounded-r px-6 py-[38px] text-center">
          <div className="w-[56px] h-[56px] rounded-full bg-[#F1F3F5] mx-auto mb-[14px]" />
          <div className="text-[14px] font-semibold mb-4">本月还没有记录</div>
          <button
            onClick={() => onAddDay(month === THIS_MONTH ? undefined : month + '-01')}
            className="bg-green text-white text-[14px] font-semibold px-6 py-[10px] rounded-[10px]"
          >
            记第一笔
          </button>
        </div>
      )}

      {/* 按天分组 */}
      {groups.map((g) => {
        const gi = sumIn(g.items)
        const go = sumOut(g.items)
        return (
          <div key={g.date} className="bg-white rounded-r px-[14px] mb-3">
            <div className="flex items-center justify-between py-[13px] gap-2">
              <div className="text-[14px] font-semibold flex-1 min-w-0 whitespace-nowrap">
                {pretty(g.date)} {weekday(g.date)}
              </div>
              <div className="text-[12px] text-ink-3 tnum flex-none">
                收 <b style={{ color: '#E8452C' }}>{fmt(nf(gi))}</b>
                {'  '}
                支 <b style={{ color: '#20B984' }}>{fmt(nf(go))}</b>
              </div>
              <button
                onClick={() => onAddDay(g.date)}
                className="w-[23px] h-[23px] rounded-[7px] bg-[#F2F4F6] text-[#9AA0A6] flex items-center justify-center flex-none text-[14px] leading-none"
                aria-label="补记这一天"
              >
                ＋
              </button>
            </div>
            {g.items.map((tx) => (
              <RecordRow key={tx.id} tx={tx} hidden={hidden} onTap={() => onRecordTap(tx)} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
