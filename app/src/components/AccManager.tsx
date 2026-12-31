import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { useLedger } from '../store'
import { bal, holdingsMV, holdingsOf, inkOn, nf } from '../data/calc'
import { usePriceMap } from '../quotes'
import { useBackLayer } from '../useBackLayer'
import type { Account, AccountType } from '../types'

// 可选的账户配色（沿用全局色板）
const COLORS = ['#2ED9A0', '#7FC4E8', '#F5BE3D', '#E8452C', '#5AD9D9', '#F070B8', '#8B9299']

const TYPE_TABS: { key: AccountType; label: string; bg: string; fg: string }[] = [
  { key: 'cash', label: '现金账户', bg: '#E6FBF3', fg: '#20B984' },
  { key: 'credit', label: '信贷账户', bg: '#FDEAE7', fg: '#E8452C' },
  { key: 'stock', label: '股票账户', bg: '#E9F4FE', fg: '#3B7EA8' },
]

// 期初金额的叫法随账户类型变化
const initLabel = (t: AccountType) =>
  t === 'credit' ? '期初欠款' : t === 'stock' ? '期初可用现金' : '期初余额'

export function AccManager({
  onClose,
  initialNew,
  initialType,
  onToast,
}: {
  onClose: () => void
  initialNew?: boolean
  initialType?: AccountType
  onToast: (msg: string) => void
}) {
  useBackLayer(true, onClose)
  const { accounts, records, addAccount, updateAccount, deleteAccount } = useLedger()
  const prices = usePriceMap()
  // 表单状态：acc 为空表示新增，type 是默认选中的账户类型
  const [editing, setEditing] = useState<{ acc: Account | null; type: AccountType } | null>(
    initialNew ? { acc: null, type: initialType ?? 'cash' } : null,
  )
  useBackLayer(!!editing, () => setEditing(null))

  const cash = accounts.filter((a) => a.type === 'cash')
  const credit = accounts.filter((a) => a.type === 'credit')
  const stock = accounts.filter((a) => a.type === 'stock')


  return (
    <div
      className="absolute inset-0 z-[28] bg-bg flex flex-col pt-[env(safe-area-inset-top)]"
      style={{ animation: 'detailIn .28s cubic-bezier(.22,.61,.36,1)' }}
      role="dialog"
      aria-modal="true"
      aria-label="账户管理"
    >
      <div className="flex-none h-[54px] flex items-center gap-1.5 px-[10px] bg-white border-b border-line">
        <button
          onClick={onClose}
          className="w-[38px] h-[38px] rounded-full flex items-center justify-center text-ink"
          aria-label="返回"
        >
          <ChevronLeft size={20} strokeWidth={1.9} />
        </button>
        <span className="text-[15px] font-semibold flex-1">账户管理</span>
        <button
          onClick={() => setEditing({ acc: null, type: 'cash' })}
          className="text-[13px] font-semibold text-green-deep px-2 py-1"
        >
          ＋ 新增
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-[14px] pb-6">
        <Group
          title="现金账户"
          label="余额"
          list={cash}
          records={records}
          onPick={(a) => setEditing({ acc: a, type: a.type })}
        />
        <Group
          title="信贷账户"
          label="欠款"
          list={credit}
          records={records}
          onPick={(a) => setEditing({ acc: a, type: a.type })}
        />
        <Group
          title="股票账户"
          label="总资产"
          list={stock}
          records={records}
          prices={prices}
          onPick={(a) => setEditing({ acc: a, type: a.type })}
        />
      </div>

      {editing && (
        <AccForm
          acc={editing.acc}
          defaultType={editing.type}
          onClose={() => setEditing(null)}
          onSave={(fields) => {
            if (!editing.acc) {
              addAccount(fields)
              onToast('已添加账户')
            } else {
              updateAccount(editing.acc.id, fields)
              onToast('已保存')
            }
            setEditing(null)
          }}
          onDelete={() => {
            if (!editing.acc) return
            const n = records.filter(
              (r) => r.acc === editing.acc!.id || r.toAcc === editing.acc!.id,
            ).length
            if (n > 0) {
              onToast(`该账户还有 ${n} 笔流水，先处理掉再删`)
              return
            }
            deleteAccount(editing.acc.id)
            setEditing(null)
            onToast('已删除')
          }}
        />
      )}
    </div>
  )
}

function Group({
  title,
  label,
  list,
  records,
  prices,
  onPick,
}: {
  title: string
  label: string
  list: Account[]
  records: import('../types').Transaction[]
  prices?: Record<string, number>
  onPick: (a: Account) => void
}) {
  // 股票账户显示「可用现金 + 持仓市值」，其他账户就是余额
  const valueOf = (a: Account) =>
    a.type === 'stock' && prices
      ? bal(a, records) + holdingsMV(holdingsOf(records, a.id), prices)
      : bal(a, records)
  return (
    <div className="bg-white rounded-r mb-3 overflow-hidden">
      <div className="px-[14px] pt-[13px] pb-[6px] text-[12px] text-ink-3">{title}</div>
      {list.length === 0 && (
        <div className="px-[14px] pb-[16px] text-[12.5px] text-ink-3">还没有账户</div>
      )}
      {list.map((a) => (
        <button
          key={a.id}
          onClick={() => onPick(a)}
          className="w-full flex items-center gap-2 px-[14px] py-[11px] text-left active:bg-[#FAFBFC]"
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
            {nf(valueOf(a))}
          </span>
          <ChevronRight size={14} className="text-[#C6CBD1] flex-none" />
        </button>
      ))}
    </div>
  )
}

function AccForm({
  acc,
  defaultType,
  onClose,
  onSave,
  onDelete,
}: {
  acc: Account | null
  defaultType: AccountType
  onClose: () => void
  onSave: (fields: Omit<Account, 'id'>) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(acc?.name ?? '')
  const [type, setType] = useState<AccountType>(acc?.type ?? defaultType)
  const [init, setInit] = useState(acc ? String(acc.init) : '')
  const [color, setColor] = useState(acc?.color ?? COLORS[0])

  useEffect(() => {
    setName(acc?.name ?? '')
    setType(acc?.type ?? defaultType)
    setInit(acc ? String(acc.init) : '')
    setColor(acc?.color ?? COLORS[0])
  }, [acc, defaultType])

  const ready = name.trim() !== ''

  const save = () => {
    if (!ready) return
    const v = parseFloat(init)
    onSave({
      name: name.trim(),
      // 账户类型决定了历史流水的口径，编辑时一律沿用原类型
      type: acc ? acc.type : type,
      // 期初只在新建时写入，编辑时保持原值不动
      init: acc ? acc.init : Number.isFinite(v) ? v : 0,
      color,
    })
  }

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-[29]" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[30] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+12px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label={acc ? '编辑账户' : '新增账户'}
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">{acc ? '编辑账户' : '新增账户'}</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            取消
          </button>
        </div>

        <div className="pt-1">
          <div className="text-[11px] text-ink-3 mb-[5px]">账户名称</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：招商银行储蓄卡"
            className="w-full border-none text-[14px] py-[6px] outline-none bg-transparent"
            style={{ borderBottom: '1px solid #EDEFF2' }}
            aria-label="账户名称"
          />

          <div className="text-[11px] text-ink-3 mt-[16px] mb-[7px]">账户类型</div>
          <div className="flex gap-[8px] h-10">
            {TYPE_TABS.map((t) => {
              const on = t.key === type
              // 已有账户不允许改类型：否则历史流水会被重判口径
              const disabled = Boolean(acc)
              return (
                <button
                  key={t.key}
                  onClick={() => setType(t.key)}
                  disabled={disabled}
                  className={`flex-1 flex items-center justify-center rounded-[10px] text-[13px] transition ${
                    on ? 'font-semibold' : 'text-[#9AA0A6] font-medium'
                  } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                  style={{ background: on ? t.bg : '#F2F4F6', color: on ? t.fg : '#9AA0A6' }}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
          {acc && (
            <p className="text-[11px] text-ink-3 leading-[1.5] mt-[6px]">
              类型会影响流水口径与余额算法，创建后不可修改；需要别的类型请新建账户。
            </p>
          )}

          {acc ? (
            <>
              <div className="text-[11px] text-ink-3 mt-[16px] mb-[5px]">
                {initLabel(type)}
              </div>
              <div className="flex items-center justify-between py-[7px] border-b border-line">
                <span className="text-[14px] tnum text-ink-2">{nf(acc.init)}</span>
                <span className="text-[11px] text-ink-3">创建后不可修改</span>
              </div>
              <p className="text-[11px] text-ink-3 leading-[1.5] mt-[6px]">
                {type === 'stock'
                  ? '持仓由「买入 / 卖出」记录自动产生；可用现金对账请到账户详情点「校准」。'
                  : '对账请到账户详情点「校准」，会生成一条校准记录补齐差额。'}
              </p>
            </>
          ) : (
            <>
              <div className="text-[11px] text-ink-3 mt-[16px] mb-[5px]">
                {initLabel(type)}
              </div>
              <input
                value={init}
                onChange={(e) => setInit(e.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                className="w-full border-none text-[14px] py-[6px] outline-none bg-transparent tnum"
                style={{ borderBottom: '1px solid #EDEFF2' }}
                aria-label={initLabel(type)}
              />
              {type === 'stock' && (
                <p className="text-[11px] text-ink-3 leading-[1.5] mt-[6px]">
                  先填券商账户里的可用现金，持仓在账户详情里用「买入」记录。
                </p>
              )}
            </>
          )}

          <div className="text-[11px] text-ink-3 mt-[16px] mb-[9px]">账户配色</div>
          <div className="flex items-center gap-[12px]">
            {COLORS.map((c) => {
              const on = c === color
              return (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className="w-[30px] h-[30px] rounded-full flex items-center justify-center flex-none"
                  style={{
                    backgroundColor: c,
                    boxShadow: on ? `0 0 0 2px #fff, 0 0 0 3.5px ${c}` : 'none',
                  }}
                  aria-label={`配色 ${c}`}
                  aria-pressed={on}
                >
                  {on && <Check size={15} strokeWidth={3} color={inkOn(c)} />}
                </button>
              )
            })}
          </div>
        </div>

        <button
          onClick={save}
          disabled={!ready}
          className="w-full mt-[20px] h-11 rounded-[11px] text-white text-[15px] font-semibold"
          style={{ background: '#2ED9A0', opacity: ready ? 1 : 0.5 }}
        >
          保存
        </button>

        {acc && (
          <button onClick={onDelete} className="w-full h-11 text-[14px] text-red mt-1">
            删除账户
          </button>
        )}
      </div>
    </>
  )
}
