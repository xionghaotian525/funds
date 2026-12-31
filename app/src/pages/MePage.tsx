import { useEffect, useState } from 'react'
import { useLedger } from '../store'
import { useCloud } from '../cloud'
import { useBackLayer } from '../useBackLayer'
import { CloudBackupSheet } from '../components/CloudBackupSheet'
import {
  disableCloudReminder,
  notificationsSupported,
  pushConfigured,
  readPushStatus,
  saveReminderSetting,
  subscribeAndSave,
  type PushStatus,
} from '../push'
import { iso } from '../data/calc'
import type { Transaction, TxType } from '../types'

export function MePage({
  onOpenAccMgr,
  onOpenCatMgr,
  onToast,
}: {
  onOpenAccMgr: (isNew: boolean) => void
  onOpenCatMgr: () => void
  onToast: (msg: string) => void
}) {
  const {
    records,
    accounts,
    rememberLast,
    setRememberLast,
    defaultHidden,
    setDefaultHidden,
    reminderOn,
    setReminderOn,
    reminderTime,
    setReminderTime,
    setReminderFired,
    currentBook,
  } = useLedger()
  const { state: cloudState, lastBackupAt } = useCloud()

  // 云备份行：一眼看出当前同步状态
  const cloudRow = (() => {
    if (cloudState === 'syncing') return { right: '备份中… ›', color: undefined }
    if (cloudState === 'conflict') return { right: '云端有更新 ›', color: '#E8452C' }
    if (cloudState === 'error') return { right: '同步失败 ›', color: '#E8452C' }
    if (cloudState === 'pending') {
      return {
        right: lastBackupAt ? '待备份 ›' : '未备份 ›',
        color: '#C8901A',
      }
    }
    if (cloudState === 'synced' && lastBackupAt) {
      const time = new Date(lastBackupAt)
      const label = Number.isNaN(time.getTime())
        ? ''
        : ` ${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
      return { right: `已备份${label} ›`, color: undefined }
    }
    if (cloudState === 'off') return { right: '未配置 ›', color: '#E8452C' }
    if (cloudState === 'loading') return { right: '… ›', color: undefined }
    return { right: '未登录 ›', color: '#E8452C' }
  })()

  const [reminderOpen, setReminderOpen] = useState(false)
  const [bookOpen, setBookOpen] = useState(false)
  const [cloudOpen, setCloudOpen] = useState(false)

  // 股票买卖不算“记账”，统计口径与明细页保持一致
  const bookkeeping = records.filter((r) => r.type !== 'trade')
  const dayList = [...new Set(bookkeeping.map((r) => r.date))].sort()

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const toDate = (ds: string) => {
    const [y, m, d] = ds.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  // 已记账天数：从第一笔记账到今天（含首尾）
  const bookDays = dayList.length
    ? Math.round((today.getTime() - toDate(dayList[0]).getTime()) / 86400000) + 1
    : 0

  // 连续记账：今天还没记就从昨天往前数
  const daySet = new Set(dayList)
  const cursor = new Date(today)
  if (!daySet.has(iso(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (streak < daySet.size && daySet.has(iso(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }

  // 实际用过的收支分类数
  const catCount = new Set(
    bookkeeping.filter((r) => r.type !== 'adjust' && r.cat).map((r) => r.cat),
  ).size

  const handleExport = () => {
    if (records.length === 0) {
      onToast('还没有可导出的数据')
      return
    }
    const csv = buildCsv(records, accounts)
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    // 文件名带上账本名，多本导出后能分清
    a.download = `记账数据_${currentBook.name.replace(/[\\/:*?"<>|]/g, '_')}_${iso(new Date())}.csv`
    a.click()
    URL.revokeObjectURL(url)
    onToast(`已导出 ${records.length} 条记录`)
  }

  return (
    <div className="px-4 pt-1 pb-4">
      {/* 用户卡 */}
      <div className="bg-white rounded-r px-[16px] py-4 mb-3">
        <div className="flex items-center gap-3">
          <div className="w-[48px] h-[48px] rounded-full bg-green text-white flex items-center justify-center text-[18px] font-semibold flex-none">
            田
          </div>
          <div>
            <div className="text-[16px] font-semibold">用户1</div>
            <div className="text-[12px] text-ink-3 mt-[2px] tnum">
              {bookDays > 0 ? `已记账 ${bookDays} 天 · 连续 ${streak} 天` : '还没有记账记录'}
            </div>
          </div>
        </div>
        <div className="flex mt-[14px] pt-[14px] border-t border-line">
          <Stat value={String(bookkeeping.length)} label="总笔数" />
          <Stat value={String(catCount)} label="分类" />
          <Stat value={String(accounts.length)} label="账户" />
        </div>
      </div>

      {/* 设置列表 */}
      <div className="bg-white rounded-r px-[14px] divide-y divide-line">
        <SwitchRow
          label="记住上次记账选项"
          on={rememberLast}
          onToggle={() => setRememberLast(!rememberLast)}
        />
        <SwitchRow
          label="金额默认隐藏"
          on={defaultHidden}
          onToggle={() => setDefaultHidden(!defaultHidden)}
        />
        <Row label="当前账本" right={`${currentBook.name} ›`} onClick={() => setBookOpen(true)} />
        <Row label="分类管理" right="›" onClick={onOpenCatMgr} />
        <Row label="账户管理" right="›" onClick={() => onOpenAccMgr(false)} />
        <Row label="数据导出" right="CSV ›" onClick={handleExport} />
        <Row
          label="云备份"
          right={cloudRow.right}
          rightColor={cloudRow.color}
          onClick={() => setCloudOpen(true)}
        />
        <Row
          label="记账提醒"
          right={reminderOn ? `${reminderTime} ›` : '已关闭 ›'}
          onClick={() => setReminderOpen(true)}
        />
      </div>

      {reminderOpen && (
        <ReminderSheet
          on={reminderOn}
          onToggle={setReminderOn}
          time={reminderTime}
          onTime={(v) => {
            // 改了时间就把「今天已提醒」清掉，否则新时间当天不会响
            setReminderFired('')
            setReminderTime(v)
          }}
          onClose={() => setReminderOpen(false)}
          onToast={onToast}
          onOpenCloud={() => {
            setReminderOpen(false)
            setCloudOpen(true)
          }}
        />
      )}

      {bookOpen && <BookSheet onClose={() => setBookOpen(false)} onToast={onToast} />}
      {cloudOpen && <CloudBackupSheet onClose={() => setCloudOpen(false)} onToast={onToast} />}
    </div>
  )
}

// ---------- 账本管理：切换 / 新建 / 重命名 / 删除 ----------
function BookSheet({ onClose, onToast }: { onClose: () => void; onToast: (msg: string) => void }) {
  useBackLayer(true, onClose)
  const { books, currentBook, switchBook, addBook, renameBook, deleteBook } = useLedger()
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const create = () => {
    if (!addBook(newName)) {
      onToast(newName.trim() ? '账本名重复' : '账本名不能为空')
      return
    }
    setNewName('')
    setAdding(false)
    onToast('已新建并切换')
  }

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-20" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[21] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label="账本管理"
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">当前账本</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            完成
          </button>
        </div>

        <div className="max-h-[300px] overflow-y-auto no-scrollbar -mx-[4px]">
          {books.map((b) => {
            const isCur = b.id === currentBook.id
            if (editingId === b.id) {
              return (
                <div key={b.id} className="flex items-center gap-2 px-[4px] py-[8px]">
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="flex-1 min-w-0 text-[14px] py-[6px] px-[8px] rounded-[8px] bg-[#F5F6F8] outline-none"
                    aria-label="账本名称"
                  />
                  <button
                    onClick={() => {
                      if (!renameBook(b.id, editName)) {
                        onToast('账本名重复或为空')
                        return
                      }
                      setEditingId(null)
                      onToast('已重命名')
                    }}
                    className="text-[13px] font-semibold text-green-deep px-1"
                  >
                    保存
                  </button>
                  <button onClick={() => setEditingId(null)} className="text-[13px] text-ink-3 px-1">
                    取消
                  </button>
                </div>
              )
            }
            if (confirmId === b.id) {
              return (
                <div key={b.id} className="flex items-center gap-2 px-[4px] py-[10px] border-t border-line first:border-t-0">
                  <span className="text-[13px] flex-1 truncate">删除「{b.name}」及其全部记录？</span>
                  <button
                    onClick={() => {
                      if (!deleteBook(b.id)) {
                        onToast('至少保留一个账本')
                        return
                      }
                      setConfirmId(null)
                      onToast('已删除账本')
                    }}
                    className="text-[13px] font-semibold text-red px-1"
                  >
                    删除
                  </button>
                  <button onClick={() => setConfirmId(null)} className="text-[13px] text-ink-3 px-1">
                    取消
                  </button>
                </div>
              )
            }
            return (
              <div
                key={b.id}
                className="flex items-center gap-[10px] py-[11px] px-[4px] border-t border-line first:border-t-0"
              >
                <button
                  onClick={() => {
                    switchBook(b.id)
                    onToast(`已切换到「${b.name}」`)
                  }}
                  className="flex items-center gap-[9px] flex-1 min-w-0 text-left"
                >
                  <span
                    className={`w-[16px] h-[16px] rounded-full flex-none border ${
                      isCur ? 'bg-green border-green' : 'border-[#D5D9DE]'
                    }`}
                  />
                  <span className="text-[14px] truncate">{b.name}</span>
                  {isCur && (
                    <span
                      className="text-[10px] px-[6px] py-[1px] rounded-[4px] flex-none"
                      style={{ background: '#E6FBF3', color: '#20B984' }}
                    >
                      当前
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    setConfirmId(null)
                    setEditingId(b.id)
                    setEditName(b.name)
                  }}
                  className="text-[12px] text-ink-3 px-1 flex-none"
                >
                  重命名
                </button>
                <button
                  onClick={() => {
                    setEditingId(null)
                    setConfirmId(b.id)
                  }}
                  className="text-[12px] text-red px-1 flex-none"
                  aria-label={`删除账本 ${b.name}`}
                >
                  删除
                </button>
              </div>
            )
          })}
        </div>

        {adding ? (
          <div className="flex items-center gap-2 mt-[10px]">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="账本名称，例如：家庭账本"
              className="flex-1 min-w-0 text-[14px] py-[8px] px-[10px] rounded-[9px] bg-[#F5F6F8] outline-none"
              aria-label="新账本名称"
            />
            <button
              onClick={create}
              className="text-[13px] font-semibold text-green-deep px-1 flex-none"
            >
              创建
            </button>
            <button
              onClick={() => {
                setAdding(false)
                setNewName('')
              }}
              className="text-[13px] text-ink-3 px-1 flex-none"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="w-full mt-[12px] h-10 rounded-[10px] bg-[#F2F4F6] text-[13px] font-medium text-ink-2"
          >
            ＋ 新建账本
          </button>
        )}

        <p className="text-[11.5px] text-ink-3 leading-[1.55] mt-[10px]">
          每本账有独立的账户、流水和分类；提醒、金额隐藏等设置对所有账本通用。
        </p>
      </div>
    </>
  )
}

// ---------- 记账提醒：本地兜底 + Supabase/Web Push 后台推送 ----------
function ReminderSheet({
  on,
  onToggle,
  time,
  onTime,
  onClose,
  onToast,
  onOpenCloud,
}: {
  on: boolean
  onToggle: (v: boolean) => void
  time: string
  onTime: (v: string) => void
  onClose: () => void
  onToast: (msg: string) => void
  onOpenCloud: () => void
}) {
  useBackLayer(true, onClose)
  const { user } = useCloud()
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(
    notificationsSupported ? Notification.permission : 'unsupported',
  )
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void readPushStatus()
      .then((next) => {
        if (!active) return
        setStatus(next)
        setPerm(next.permission)
      })
      .catch(() => {
        // 打开面板时的状态读取失败不阻塞本地提醒
      })
    return () => {
      active = false
    }
  }, [user])

  const serverEnabled = status?.cloudEnabled === true
  const deviceReady =
    status?.supported === true && perm === 'granted' && status.hasSubscription

  const refreshStatus = async () => {
    const next = await readPushStatus()
    setStatus(next)
    setPerm(next.permission)
    return next
  }

  const enableCloud = async (value: string) => {
    if (!user) {
      onOpenCloud()
      return
    }
    if (!pushConfigured) {
      setNotice('当前线上版本还没有配置推送公钥，请重新部署包含推送配置的版本。')
      return
    }

    setBusy(true)
    setNotice('')
    try {
      await subscribeAndSave(value)
      const next = await refreshStatus()
      setPerm(next.permission)
      onToast('后台提醒已开启')
    } catch (error) {
      const message = error instanceof Error ? error.message : '后台推送开启失败'
      setNotice(`${message}。页面打开时仍会提醒。`)
      onToast('后台推送未开启')
    } finally {
      setBusy(false)
    }
  }

  const handleToggle = (next: boolean) => {
    onToggle(next)
    setNotice('')

    if (next) {
      if (!user) {
        setNotice('当前先启用页面内提醒；登录云备份后，才能保存云端设置并在锁屏/退出页面时推送。')
        return
      }
      if (!pushConfigured) {
        setNotice('当前线上版本还没有推送公钥；重新部署后可开启后台推送。')
        return
      }
      void enableCloud(time)
      return
    }

    if (!user || !pushConfigured) return
    setBusy(true)
    void disableCloudReminder(time)
      .then(() => refreshStatus())
      .then(() => onToast('云端提醒已关闭'))
      .catch(() => setNotice('云端设置关闭失败，请检查网络后重试。'))
      .finally(() => setBusy(false))
  }

  const handleTime = (value: string) => {
    const next = value || '21:00'
    onTime(next)
    setNotice('')

    if (!user || !pushConfigured || !serverEnabled) return
    setBusy(true)
    void saveReminderSetting(true, next)
      .then(() => refreshStatus())
      .then(() => onToast('提醒时间已同步到云端'))
      .catch((error: unknown) => {
        setNotice(error instanceof Error ? error.message : '云端时间同步失败')
      })
      .finally(() => setBusy(false))
  }

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-20" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[21] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label="记账提醒"
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">记账提醒</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            完成
          </button>
        </div>

        <div className="flex items-center justify-between py-[13px] border-b border-line">
          <span className="text-[14px]">每天提醒我记账</span>
          <button
            onClick={() => handleToggle(!on)}
            disabled={busy}
            className={`w-[44px] h-[26px] rounded-[13px] relative transition flex-none disabled:opacity-60 ${
              on ? 'bg-green' : 'bg-[#E2E5E9]'
            }`}
            role="switch"
            aria-checked={on}
            aria-label="每天提醒我记账"
          >
            <span
              className="absolute top-[3px] left-[3px] w-[20px] h-[20px] rounded-full bg-white shadow transition-transform"
              style={{ transform: on ? 'translateX(18px)' : 'translateX(0)' }}
            />
          </button>
        </div>

        <div className="flex items-center justify-between py-[13px] border-b border-line">
          <span className="text-[14px]">提醒时间（北京时间）</span>
          <input
            type="time"
            value={time}
            disabled={busy}
            onChange={(e) => handleTime(e.target.value)}
            className="text-[14px] tnum text-ink-2 bg-transparent border-none outline-none text-right disabled:opacity-60"
            aria-label="提醒时间"
          />
        </div>

        {busy && <p className="text-[11.5px] text-ink-3 mt-[10px]">正在同步提醒设置…</p>}
        {notice && <p className="text-[11.5px] leading-[1.55] text-[#B25E09] mt-[10px]">{notice}</p>}

        {!user && (
          <button
            onClick={onOpenCloud}
            className="w-full mt-[12px] h-10 rounded-[10px] bg-[#F2F4F6] text-[13px] font-medium text-ink-2"
          >
            登录云备份以开启锁屏推送
          </button>
        )}

        {user && pushConfigured && perm === 'default' && (
          <button
            onClick={() => void enableCloud(time)}
            disabled={busy}
            className="w-full mt-[12px] h-10 rounded-[10px] bg-[#F2F4F6] text-[13px] font-medium text-ink-2 disabled:opacity-60"
          >
            允许系统通知并开启后台推送
          </button>
        )}

        {user && pushConfigured && perm === 'granted' && !deviceReady && (
          <button
            onClick={() => void enableCloud(time)}
            disabled={busy}
            className="w-full mt-[12px] h-10 rounded-[10px] bg-[#F2F4F6] text-[13px] font-medium text-ink-2 disabled:opacity-60"
          >
            开启这台手机的后台推送
          </button>
        )}

        {perm === 'denied' && (
          <p className="text-[11.5px] text-[#C2412D] mt-[10px] leading-[1.55]">
            系统通知被浏览器拦了。请在浏览器站点设置里允许通知；在权限恢复前，仍会保留 App
            内提示。
          </p>
        )}

        {deviceReady && (
          <div className="mt-[12px] rounded-[10px] bg-[#EAFBF4] px-3 py-2 text-[12px] leading-[1.5] text-[#087A55]">
            这台手机的后台推送已就绪，服务器会在每天 {status?.cloudTime ?? time}{' '}
            （北京时间）尝试推送。建议把 PWA 安装到主屏幕，并允许安卓后台运行。
          </div>
        )}

        {user && serverEnabled && !deviceReady && perm !== 'denied' && (
          <p className="text-[11.5px] text-[#B25E09] mt-[10px] leading-[1.55]">
            云端提醒时间已保存，但这台设备还没有完成推送订阅；点击上方按钮即可启用本机推送。
          </p>
        )}

        <p className="text-[11.5px] text-ink-3 leading-[1.55] mt-[12px]">
          不登录也能使用页面内提醒；登录并完成推送订阅后，即使退出页面或锁屏，也能收到云端提醒。
          安卓省电策略可能让通知略有延迟，安装到主屏幕后通常更稳定。
        </p>
      </div>
    </>
  )
}

// ---------- 导出 CSV：普通流水、余额校准、股票交易都在里面 ----------
const TYPE_LABEL: Record<TxType, string> = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
  adjust: '余额校准',
  trade: '股票交易',
}

function buildCsv(records: Transaction[], accounts: { id: string; name: string }[]) {
  const accName = (id?: string) => (id ? accounts.find((a) => a.id === id)?.name ?? '' : '')
  const cell = (v: string | number | undefined) => {
    const s = v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const head = [
    '日期',
    '时间',
    '类型',
    '分类',
    '金额',
    '账户',
    '对方账户',
    '备注',
    '股票代码',
    '股票名称',
    '股数',
    '成交价',
    '手续费',
  ]

  const rows = records
    .slice()
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.time < b.time ? -1 : 1))
    .map((r) => [
      r.date,
      r.time,
      r.type === 'trade' ? (r.side === 'buy' ? '买入' : '卖出') : TYPE_LABEL[r.type],
      r.cat,
      r.amount,
      accName(r.acc),
      accName(r.toAcc),
      r.note,
      r.code ?? '',
      r.name ?? '',
      r.shares ?? '',
      r.price ?? '',
      r.fee ?? '',
    ])

  return [head, ...rows].map((line) => line.map(cell).join(',')).join('\r\n')
}

function Row({
  label,
  right,
  rightColor,
  onClick,
}: {
  label: string
  right: string
  rightColor?: string
  onClick?: () => void
}) {
  const inner = (
    <>
      <span className="text-[14px]">{label}</span>
      <span
        className="text-[12px] text-ink-3 tnum truncate ml-2 max-w-[62%] text-right"
        style={rightColor ? { color: rightColor } : undefined}
      >
        {right}
      </span>
    </>
  )
  if (!onClick) {
    return <div className="flex items-center justify-between py-[13px] min-h-[50px]">{inner}</div>
  }
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center justify-between py-[13px] min-h-[50px] text-left active:bg-[#FAFBFC] rounded-[6px]"
    >
      {inner}
    </button>
  )
}

function SwitchRow({
  label,
  on,
  onToggle,
}: {
  label: string
  on: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex items-center justify-between py-[13px] min-h-[50px]">
      <span className="text-[14px]">{label}</span>
      <button
        onClick={onToggle}
        className={`w-[44px] h-[26px] rounded-[13px] relative transition flex-none ${
          on ? 'bg-green' : 'bg-[#E2E5E9]'
        }`}
        role="switch"
        aria-checked={on}
        aria-label={label}
      >
        <span
          className="absolute top-[3px] left-[3px] w-[20px] h-[20px] rounded-full bg-white shadow transition-transform"
          style={{ transform: on ? 'translateX(18px)' : 'translateX(0)' }}
        />
      </button>
    </div>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex-1 text-center">
      <div className="text-[16px] font-semibold tnum">{value}</div>
      <div className="text-[11px] text-ink-3 mt-[2px]">{label}</div>
    </div>
  )
}
