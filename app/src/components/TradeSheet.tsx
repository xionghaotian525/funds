import { useEffect, useMemo, useRef, useState } from 'react'
import { bal, holdingsOf, iso, nf, rawDelta, round2 } from '../data/calc'
import { useQuotes } from '../quotes'
import { useLedger } from '../store'
import type { Account, TradeSide, Transaction } from '../types'

// 买入 / 卖出表单：只记录成交，现金和持仓都由这条记录派生
export function TradeSheet({
  acc,
  side,
  editing,
  presetCode,
  onClose,
  onToast,
}: {
  acc: Account
  side: TradeSide
  editing?: Transaction | null
  presetCode?: string
  onClose: () => void
  onToast: (msg: string) => void
}) {
  const { records, addRecord, updateRecord, deleteRecord } = useLedger()
  const { quotes, loadCode } = useQuotes()

  const [code, setCode] = useState(editing?.code ?? presetCode ?? '')
  const [name, setName] = useState(editing?.name ?? '')
  const [price, setPrice] = useState(editing ? String(editing.price ?? '') : '')
  const [shares, setShares] = useState(editing ? String(editing.shares ?? '') : '')
  const [fee, setFee] = useState(String(editing?.fee ?? 0))
  const [date, setDate] = useState(editing?.date ?? iso(new Date()))

  // 用户手动改过名称/价格后，行情自动填充就不再覆盖
  const nameTouched = useRef(!!editing)
  const priceTouched = useRef(!!editing)

  const cd = code.replace(/\D/g, '').slice(0, 6)
  const quote = quotes[cd]

  // 输入满 6 位就按需拉这只票的行情，名称和现价自动带出
  useEffect(() => {
    if (cd.length === 6) loadCode(cd)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cd])

  useEffect(() => {
    if (!quote) return
    if (!nameTouched.current) setName(quote.name)
    if (!priceTouched.current) setPrice(quote.price.toFixed(2))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cd, quote?.price, quote?.name])

  const num = (v: string) => {
    const n = parseFloat(v)
    return Number.isFinite(n) ? n : 0
  }
  const pr = num(price)
  const sh = Math.floor(num(shares))
  const fv = num(fee)
  const nm = name.trim()

  // 修改已有交易时先把它自身的影响剔出去，再校验现金 / 可卖数量
  const cash = bal(acc, records) - (editing ? rawDelta(editing, acc) : 0)
  // 编辑时排除这条记录自身，避免卖出校验把自己算进去
  const holding = useMemo(
    () =>
      holdingsOf(records, acc.id, iso(new Date()), editing?.id).find((h) => h.code === cd) ??
      null,
    [records, acc.id, cd, editing?.id],
  )
  const available = holding?.available ?? 0
  const maxBuy = pr > 0 ? Math.floor(cash / pr / 100) * 100 : 0

  const gross = round2(sh * pr)
  const total = side === 'buy' ? round2(gross + fv) : round2(gross - fv)

  const enough = side === 'buy' ? total <= cash + 1e-6 : sh <= available
  const ready = cd.length === 6 && nm !== '' && pr > 0 && sh > 0 && enough

  const shiftDate = (n: number) => {
    const [y, m, d] = date.split('-').map(Number)
    const next = iso(new Date(y, m - 1, d + n))
    if (next > iso(new Date())) return
    setDate(next)
  }

  const submit = () => {
    if (!ready) return
    const now = new Date()
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const fields = {
      type: 'trade' as const,
      side,
      amount: gross,
      cat: side === 'buy' ? '股票买入' : '股票卖出',
      acc: acc.id,
      note: `${side === 'buy' ? '买入' : '卖出'} ${nm}`,
      date,
      code: cd,
      name: nm,
      shares: sh,
      price: pr,
      fee: fv,
    }
    if (editing) {
      updateRecord(editing.id, fields)
      onToast('已保存修改')
    } else {
      addRecord({ ...fields, time: hhmm })
      onToast(`${side === 'buy' ? '已买入' : '已卖出'} ${nm}`)
    }
    onClose()
  }

  const accent = side === 'buy' ? '#2ED9A0' : '#E8452C'
  const title = `${side === 'buy' ? '买入' : '卖出'}${editing ? ' · 修改记录' : ''}`

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-[26]" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[27] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label={title}
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">{title}</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            取消
          </button>
        </div>

        <div className="flex items-center gap-[6px] text-[12px] text-ink-3 mb-[2px]">
          <span>{acc.name}</span>
          <span className="text-[#D5D9DD]">·</span>
          <span className="tnum">
            {side === 'buy' ? `可用现金 ${nf(cash)}` : `可卖 ${available} 股`}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-3">
          <Field
            label="代码"
            value={code}
            onChange={(v) => {
              setCode(v)
              nameTouched.current = false
              priceTouched.current = false
            }}
            placeholder="600000"
            numeric
          />
          <Field
            label="名称"
            value={name}
            onChange={(v) => {
              setName(v)
              nameTouched.current = true
            }}
            placeholder="自动带出"
          />
          <Field
            label="成交价"
            value={price}
            onChange={(v) => {
              setPrice(v)
              priceTouched.current = true
            }}
            placeholder="0.00"
            numeric
          />
          <Field
            label="数量（股）"
            value={shares}
            onChange={setShares}
            placeholder="0"
            numeric
          />
          <Field label="手续费" value={fee} onChange={setFee} placeholder="0.00" numeric />

          {/* 成交日期：支持补录，T+1 可用数量按日期算 */}
          <div className="mt-[12px]">
            <div className="text-[11px] text-ink-3 mb-[3px]">成交日期</div>
            <div className="flex items-center gap-[1px] bg-[#F5F6F8] rounded-[9px] p-0.5 w-[152px]">
              <button
                onClick={() => shiftDate(-1)}
                className="w-5 h-[26px] text-[#9AA0A6] text-[14px] flex items-center justify-center rounded-[6px]"
                aria-label="前一天"
              >
                ‹
              </button>
              <button className="relative flex-1 text-ink-2 text-[12px] px-1 py-1 rounded-[6px] tnum">
                {date}
                <input
                  type="date"
                  value={date}
                  max={iso(new Date())}
                  onChange={(e) => setDate(e.target.value || iso(new Date()))}
                  className="absolute inset-0 opacity-0 cursor-pointer border-none p-0"
                  aria-label="成交日期"
                />
              </button>
              <button
                onClick={() => shiftDate(1)}
                className="w-5 h-[26px] text-[#9AA0A6] text-[14px] flex items-center justify-center rounded-[6px]"
                aria-label="后一天"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        {/* 金额预览 */}
        <div className="mt-[14px] bg-[#F7F8FA] rounded-[12px] px-[12px] py-[10px]">
          <div className="flex items-center justify-between text-[12.5px] text-ink-2">
            <span>成交金额</span>
            <span className="tnum">{nf(gross)}</span>
          </div>
          <div className="flex items-center justify-between text-[12.5px] text-ink-2 mt-[4px]">
            <span>{side === 'buy' ? '手续费' : '手续费（从回款中扣除）'}</span>
            <span className="tnum">{nf(fv)}</span>
          </div>
          <div className="flex items-center justify-between text-[13.5px] font-semibold mt-[7px] pt-[7px] border-t border-line">
            <span>{side === 'buy' ? '合计扣款' : '预计回款'}</span>
            <span className="tnum">{nf(total)}</span>
          </div>
        </div>

        {/* 校验提示 */}
        {cd.length === 6 && !enough && (
          <p className="text-[11.5px] text-red mt-[8px] leading-[1.5]">
            {side === 'buy'
              ? `可用现金不足，最多可买 ${maxBuy} 股`
              : `可卖数量不足（T+1：当日买入次日才可卖），最多可卖 ${available} 股`}
          </p>
        )}

        <button
          onClick={submit}
          disabled={!ready}
          className="w-full mt-[14px] h-11 rounded-[11px] text-white text-[15px] font-semibold"
          style={{ background: accent, opacity: ready ? 1 : 0.5 }}
        >
          {side === 'buy' ? '确认买入' : '确认卖出'}
        </button>

        {editing && (
          <button
            onClick={() => {
              deleteRecord(editing.id)
              onClose()
              onToast('已删除交易记录')
            }}
            className="w-full h-11 text-[14px] text-red mt-1"
          >
            删除这条交易
          </button>
        )}
      </div>
    </>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  numeric,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  numeric?: boolean
}) {
  return (
    <div className="mt-[12px]">
      <div className="text-[11px] text-ink-3 mb-[3px]">{label}</div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={numeric ? 'decimal' : 'text'}
        className={`w-full border-none text-[14px] py-[5px] outline-none bg-transparent ${
          numeric ? 'tnum' : ''
        }`}
        style={{ borderBottom: '1px solid #EDEFF2' }}
        aria-label={label}
      />
    </div>
  )
}
