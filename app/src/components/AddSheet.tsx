import { useEffect, useState } from 'react'
import { X, Delete, ArrowDown } from 'lucide-react'
import { useBackLayer } from '../useBackLayer'
import type { Transaction, TxType } from '../types'
import { iso, inkOn, iconKeyOf, sheetDateLabel, TYPE_THEME } from '../data/calc'
import { catIcon } from './catIcons'
import { useLedger } from '../store'

const TYPES: { key: TxType; label: string }[] = [
  { key: 'expense', label: '支出' },
  { key: 'income', label: '收入' },
  { key: 'transfer', label: '转账' },
]

export function AddSheet({
  open,
  onClose,
  onSaved,
  onOpenAccMgr,
  preDate,
  editing,
}: {
  open: boolean
  onClose: () => void
  onSaved: (msg: string) => void
  onOpenAccMgr: () => void
  preDate?: string
  editing?: Transaction | null
}) {
  const {
    accounts,
    categories,
    addRecord,
    updateRecord,
    setMonth,
    lastCat,
    rememberLast,
    suggestAcc,
    remember,
    rememberCat,
    setLastAcc,
  } = useLedger()

  // 分类来自「分类管理」，增删改后这里立刻生效
  const expCats = categories.filter((c) => c.type === 'expense').map((c) => c.name)
  const incCats = categories.filter((c) => c.type === 'income').map((c) => c.name)
  const catsOf = (t: TxType) => (t === 'income' ? incCats : expCats)
  const defaultCat = (t: TxType) => catsOf(t)[0] ?? ''
  // 记忆里的分类可能已被删除/改名，回落到第一个可用分类
  const safeCat = (t: TxType, c: string | undefined) =>
    c && catsOf(t).includes(c) ? c : defaultCat(t)

  const todayIso = iso(new Date())

  const [type, setType] = useState<TxType>('expense')
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState('')
  const [acc, setAcc] = useState('')
  const [toAcc, setToAcc] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayIso)
  const [noteEditing, setNoteEditing] = useState(false)
  useBackLayer(open, onClose)

  // 每次打开重置表单：传入 editing 则回填该笔记录，否则用记忆的默认值
  useEffect(() => {
    if (!open) return
    if (editing) {
      setType(editing.type)
      setAmount(String(editing.amount))
      setCat(editing.cat)
      setAcc(editing.acc)
      setToAcc(editing.toAcc || '')
      setNote(editing.note)
      setNoteEditing(false)
      setDate(editing.date)
      return
    }
    setType('expense')
    setAmount('')
    setNote('')
    setNoteEditing(false)
    setToAcc('')
    setDate(preDate || iso(new Date()))
    const c = rememberLast ? safeCat('expense', lastCat.expense) : defaultCat('expense')
    setCat(c)
    setAcc(rememberLast ? suggestAcc('expense', c) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preDate, editing])

  const theme = TYPE_THEME[type]
  const amt = parseFloat(amount)
  const ready =
    amt > 0 &&
    !!acc &&
    (type === 'transfer' ? !!toAcc && toAcc !== acc : !!cat)

  // 切换记账类型
  const switchType = (t: TxType) => {
    setType(t)
    if (t === 'transfer') {
      setCat('')
      return
    }
    const c = rememberLast ? safeCat(t, lastCat[t]) : defaultCat(t)
    setCat(c)
    if (rememberLast) setAcc(suggestAcc(t, c))
  }

  // 键盘输入
  const pressKey = (v: string) => {
    if (v === 'del') {
      setAmount((a) => a.slice(0, -1))
      return
    }
    if (v === '.') {
      setAmount((a) => (a === '' ? '0.' : a.indexOf('.') === -1 ? a + '.' : a))
      return
    }
    setAmount((a) => {
      // 首个数字直接落位；先按 0 自动带出小数点，方便输入 0.5 这类金额
      if (a === '') return v === '0' ? '0.' : v
      const dot = a.indexOf('.')
      if (dot > -1 && a.length - dot > 2) return a
      if (dot === -1 && a.length >= 8) return a
      if (a === '0' && dot === -1) return v
      return a + v
    })
  }

  // 日期前后一天
  const shiftDate = (n: number) => {
    const [y, m, d] = date.split('-').map(Number)
    const nd = new Date(y, m - 1, d + n)
    const next = iso(nd)
    if (next > todayIso) return
    setDate(next)
  }

  // 提交（新增 / 保存修改）
  const submit = () => {
    if (!ready) return
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const fallback = type === 'transfer' ? '转账' : cat
    const fields = {
      type,
      amount: amt,
      cat: type === 'transfer' ? '' : cat,
      acc,
      toAcc: type === 'transfer' ? toAcc : undefined,
      note: note.trim() || fallback,
      date,
    }
    if (editing) {
      updateRecord(editing.id, fields)
      setMonth(date.slice(0, 7))
      onClose()
      onSaved('已保存修改')
      return
    }
    addRecord({ ...fields, time: `${hh}:${mm}` })
    setLastAcc(acc)
    remember(type, cat, acc)
    rememberCat(type, cat)
    setMonth(date.slice(0, 7))
    onClose()
    onSaved(`已记录 ${amt.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`)
  }

  if (!open) return null

  const cats = catsOf(type)
  // 分类变多时让分类区可上下滑，不再被裁掉
  const catsOverflow = cats.length > (type === 'income' ? 8 : 10)
  const solid = theme.solid

  return (
    <>
      {/* 遮罩 */}
      <div className="absolute inset-0 bg-black/30 z-20" onClick={onClose} />

      {/* 弹层 */}
      <div
        className="absolute left-0 right-0 bottom-0 z-[21] bg-white rounded-t-[22px] flex flex-col h-[646px] max-h-[calc(100%_-_env(safe-area-inset-top)_-_20px)] pb-[calc(env(safe-area-inset-bottom)+6px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-modal="true"
        aria-label="记一笔"
      >
        <button
          onClick={onClose}
          className="self-end w-10 h-10 flex items-center justify-center text-ink mt-0.5 mr-2"
          aria-label="关闭"
        >
          <X size={22} strokeWidth={1.9} />
        </button>

        <div className="px-[18px] flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col">
          {/* 类型切换 */}
          <div className="flex-none flex gap-[10px] h-10 mb-1">
            {TYPES.map((t) => {
              const on = t.key === type
              return (
                <button
                  key={t.key}
                  onClick={() => switchType(t.key)}
                  className={`flex-1 flex items-center justify-center rounded-[10px] text-[15px] transition ${
                    on ? 'font-semibold' : 'text-[#9AA0A6] font-medium'
                  }`}
                  style={{
                    background: on ? TYPE_THEME[t.key].bg : '#F2F4F6',
                    color: on ? TYPE_THEME[t.key].fg : '#9AA0A6',
                  }}
                >
                  {t.label}
                </button>
              )
            })}
          </div>

          {/* 金额 + 日期 */}
          <div className="flex items-end justify-between gap-[10px] h-[72px] border-b border-line flex-none">
            <div className="flex items-baseline gap-[7px] min-w-0 pb-2">
              <span className="text-[22px] font-medium">¥</span>
              <span
                className={`text-[34px] font-semibold tracking-[-0.01em] tnum min-h-[42px] leading-[1.2] truncate ${
                  amount === '' ? 'text-[#C6CBD1]' : ''
                }`}
              >
                {amount === '' ? '0.00' : amount}
              </span>
            </div>
            <div className="flex items-center gap-[1px] bg-[#F5F6F8] rounded-[9px] p-0.5 mb-[14px] flex-none">
              <button
                onClick={() => shiftDate(-1)}
                className="w-5 h-[26px] text-[#9AA0A6] text-[14px] flex items-center justify-center rounded-[6px]"
                aria-label="前一天"
              >
                ‹
              </button>
              <button className="relative flex items-center gap-[3px] text-ink-2 text-[12px] px-1 py-1 rounded-[6px]">
                <span>{sheetDateLabel(date, todayIso)}</span>
                <input
                  type="date"
                  value={date}
                  max={todayIso}
                  onChange={(e) => setDate(e.target.value || todayIso)}
                  className="absolute inset-0 opacity-0 cursor-pointer border-none p-0"
                  aria-label="记账日期"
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

          {/* 分类区 / 转账区 */}
          {type === 'transfer' ? (
            <div className="min-h-[132px] flex-none flex flex-col justify-center gap-1.5 py-1">
              <div className="flex items-start gap-2">
                <span className="text-[11px] text-ink-3 flex-none w-[30px] pt-1">付款</span>
                <div className="flex flex-wrap gap-[5px] flex-1">
                  {accounts.map((a) => (
                    <AccChip key={a.id} acc={a} selected={a.id === acc} onClick={() => { setAcc(a.id); setLastAcc(a.id) }} />
                  ))}
                </div>
              </div>
              <div className="flex justify-center text-[#C6CBD1] py-px">
                <ArrowDown size={14} strokeWidth={1.8} />
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[11px] text-ink-3 flex-none w-[30px] pt-1">收款</span>
                <div className="flex flex-wrap gap-[5px] flex-1">
                  {accounts.map((a) => (
                    <AccChip key={a.id} acc={a} selected={a.id === toAcc} onClick={() => setToAcc(a.id)} />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-x-1 gap-y-3 py-[14px] h-[132px] flex-none no-scrollbar ${
                catsOverflow ? 'content-start overflow-y-auto' : 'content-center overflow-hidden'
              }`}
              style={{ gridTemplateColumns: `repeat(${type === 'income' ? 4 : 5},1fr)` }}
            >
              {cats.map((c) => {
                const on = c === cat
                const Icon = catIcon(iconKeyOf(c))
                return (
                  <button
                    key={c}
                    onClick={() => {
                      setCat(c)
                      rememberCat(type, c)
                      if (rememberLast) setAcc(suggestAcc(type, c))
                    }}
                    className="flex flex-col items-center gap-[5px]"
                  >
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center transition"
                      style={{
                        background: on ? solid : '#F2F4F6',
                        color: on ? '#fff' : '#9AA0A6',
                        transform: on ? 'scale(1.04)' : 'none',
                      }}
                    >
                      <Icon size={19} strokeWidth={2} />
                    </span>
                    <span
                      className={`text-[10.5px] leading-[1.2] text-center ${
                        on ? 'font-semibold text-ink' : 'text-ink-2'
                      }`}
                    >
                      {c}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {/* 账户区 / 转账备注 */}
          {type === 'transfer' ? (
            <div className="flex-none pt-3 border-t border-line mt-0.5">
              <div className="text-[11px] text-ink-3 mb-[7px]">备注</div>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：信用卡还款"
                className="w-full border-none text-[13px] py-1.5 outline-none bg-transparent"
                style={{ borderBottom: '1px solid #EDEFF2' }}
                aria-label="备注"
              />
            </div>
          ) : (
            <div className="flex-none pt-3 border-t border-line mt-0.5">
              <div className="text-[11px] text-ink-3 mb-[7px]">账户</div>
              <div className="flex flex-wrap gap-1.5">
                {accounts.map((a) => (
                  <AccChip
                    key={a.id}
                    acc={a}
                    selected={a.id === acc}
                    onClick={() => {
                      setAcc(a.id)
                      setLastAcc(a.id)
                      remember(type, cat, a.id)
                    }}
                  />
                ))}
                <button
                  onClick={onOpenAccMgr}
                  className="text-[12px] px-2 py-0.5 rounded-[7px] text-[#3B82F6]"
                >
                  ⊕ 账户管理
                </button>
              </div>
            </div>
          )}

          {/* 备注行 */}
          {type !== 'transfer' && (
            <div className="flex-none h-[38px] flex items-center">
              {noteEditing ? (
                <div className="flex items-center gap-2 w-full">
                  <input
                    autoFocus
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="例如：地铁、外卖、房租"
                    className="flex-1 text-[13px] py-[5px] outline-none bg-transparent"
                    style={{ borderBottom: '1px solid #EDEFF2' }}
                    aria-label="备注"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setNoteEditing(false)
                    }}
                  />
                  <button
                    onClick={() => setNoteEditing(false)}
                    className="bg-[#F2F4F6] text-ink-2 text-[12px] px-[10px] py-[5px] rounded-[6px]"
                  >
                    完成
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setNoteEditing(true)}
                  className="text-[#3B82F6] text-[13px]"
                >
                  {note ? note : '添加备注'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 键盘 */}
        <div className="flex-none grid grid-cols-4 gap-[7px] px-[14px] pt-[10px] pb-1.5 grid-rows-[repeat(4,46px)]">
          {['1', '2', '3'].map((k) => (
            <Key key={k} onClick={() => pressKey(k)}>
              {k}
            </Key>
          ))}
          <button
            onClick={() => pressKey('del')}
            className="rounded-[9px] bg-[#F5F6F8] flex items-center justify-center text-ink"
            aria-label="删除"
          >
            <Delete size={22} strokeWidth={1.7} />
          </button>

          {['4', '5', '6'].map((k) => (
            <Key key={k} onClick={() => pressKey(k)}>
              {k}
            </Key>
          ))}
          <button
            onClick={submit}
            disabled={!ready}
            className="row-start-2 row-span-3 col-start-4 rounded-[9px] text-white text-[16px] font-semibold tracking-[.06em] transition"
            style={{ background: solid, opacity: ready ? 1 : 0.5 }}
          >
            {editing ? '保存' : '确定'}
          </button>

          {['7', '8', '9'].map((k) => (
            <Key key={k} onClick={() => pressKey(k)}>
              {k}
            </Key>
          ))}

          <button
            onClick={() => pressKey('0')}
            className="col-span-2 rounded-[9px] bg-[#F5F6F8] text-[20px] tnum text-ink"
          >
            0
          </button>
          <Key onClick={() => pressKey('.')}>.</Key>
        </div>
      </div>
    </>
  )
}

function Key({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-[9px] bg-[#F5F6F8] text-[20px] tnum text-ink">
      {children}
    </button>
  )
}

function AccChip({
  acc,
  selected,
  onClick,
}: {
  acc: { id: string; name: string; color: string }
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="text-[12px] px-[10px] py-[3px] rounded-[7px] transition"
      style={
        selected
          ? { background: acc.color, color: inkOn(acc.color), fontWeight: 500 }
          : { background: '#F2F4F6', color: '#9AA0A6' }
      }
    >
      {acc.name}
    </button>
  )
}
