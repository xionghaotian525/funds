import type { Transaction } from '../types'
import { CategoryIcon } from './CategoryIcon'
import { inkOn, nf, shortAcc, tradeCash } from '../data/calc'
import { ArrowRight } from 'lucide-react'
import { useLedger } from '../store'

export function RecordRow({
  tx,
  onTap,
  hidden,
}: {
  tx: Transaction
  onTap?: () => void
  // 跟随「金额隐藏」开关：明细行的金额同样不能明文显示
  hidden?: boolean
}) {
  const { accounts } = useLedger()
  const acc = accounts.find((a) => a.id === tx.acc)
  const toAcc = tx.toAcc ? accounts.find((a) => a.id === tx.toAcc) : undefined
  const isTransfer = tx.type === 'transfer'
  const isAdjust = tx.type === 'adjust'
  // 股票买卖按现金进出显示（买入扣款、卖出入账）
  const isTrade = tx.type === 'trade'
  const tradeAmt = isTrade ? tradeCash(tx) : 0

  // 金额配色：收入红、转账黄、支出绿；余额校准与股票交易按方向着色
  const amtColor = isAdjust
    ? tx.amount >= 0
      ? 'text-red'
      : 'text-green-deep'
    : isTrade
      ? tradeAmt >= 0
        ? 'text-red'
        : 'text-green-deep'
      : tx.type === 'income'
        ? 'text-red'
        : tx.type === 'transfer'
          ? 'text-yellow-d'
          : 'text-green-deep'
  const sign = isAdjust
    ? tx.amount >= 0
      ? '+'
      : '-'
    : isTrade
      ? tradeAmt >= 0
        ? '+'
        : '-'
      : tx.type === 'income'
        ? '+'
        : tx.type === 'expense'
          ? '-'
          : ''
  const shown = isAdjust ? Math.abs(tx.amount) : isTrade ? Math.abs(tradeAmt) : tx.amount

  return (
    <div
      onClick={onTap}
      className="flex items-center gap-[11px] py-[11px] border-t border-line first:border-t-0 px-1 rounded-lg cursor-pointer active:bg-[#FAFBFC]"
    >
      <CategoryIcon cat={tx.cat} type={tx.type} />

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-[6px] mb-1">
          <span className="text-[12px] text-ink-3 tnum flex-none">{tx.time}</span>
          <span className="text-[14px] font-medium truncate">{isTransfer ? '转账' : tx.note}</span>
        </div>
        <div className="flex items-center gap-[5px] flex-wrap">
          {isTransfer ? (
            <>
              {acc && <AccTag name={acc.name} color={acc.color} />}
              <ArrowRight size={10} className="text-[#C6CBD1]" />
              {toAcc && <AccTag name={toAcc.name} color={toAcc.color} />}
            </>
          ) : (
            <>
              {acc && <AccTag name={acc.name} color={acc.color} />}
              <span className="text-[11px] px-[7px] py-[1px] rounded-[5px] border border-line text-ink-2 bg-white">
                {tx.cat}
              </span>
            </>
          )}
        </div>
      </div>

      <div className={`text-[15px] font-semibold tnum flex-none ${amtColor}`}>
        {hidden ? (
          '＊＊＊＊'
        ) : (
          <>
            {sign}
            {nf(shown)}
          </>
        )}
      </div>
    </div>
  )
}

// 账户标签：底色来自账户自身配色，和账户页、记账弹层完全一致
function AccTag({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="text-[11px] px-[7px] py-[1px] rounded-[5px] font-medium"
      style={{ backgroundColor: color, color: inkOn(color) }}
    >
      {shortAcc(name)}
    </span>
  )
}
