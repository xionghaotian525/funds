import { useEffect, useState } from 'react'
import { TabBar, type TabKey } from './components/TabBar'
import { AddSheet } from './components/AddSheet'
import { ActionSheet } from './components/ActionSheet'
import { AccManager } from './components/AccManager'
import { CatManager } from './components/CatManager'
import { LedgerPage } from './pages/LedgerPage'
import { StatsPage } from './pages/StatsPage'
import { AccountsPage } from './pages/AccountsPage'
import { AccDetail } from './pages/AccDetail'
import { MePage } from './pages/MePage'
import { LedgerProvider, useLedger } from './store'
import { CloudProvider } from './cloud'
import { QuoteProvider } from './quotes'
import { iso } from './data/calc'
import type { AccountType, Transaction } from './types'
import { Signal, Wifi, BatteryFull, CheckCircle2 } from 'lucide-react'

export default function App() {
  return (
    <LedgerProvider>
      <CloudProvider>
        <QuoteProvider>
          <Phone />
        </QuoteProvider>
      </CloudProvider>
    </LedgerProvider>
  )
}

function Phone() {
  const {
    deleteRecord,
    reminderOn,
    reminderTime,
    reminderFired,
    setReminderFired,
    currentBook,
  } = useLedger()
  const [tab, setTab] = useState<TabKey>('ledger')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [preDate, setPreDate] = useState<string | undefined>(undefined)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [actionTx, setActionTx] = useState<Transaction | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  // 账户管理：null 关闭，{ isNew, type } 打开（isNew 时直接弹新增表单）
  const [accMgr, setAccMgr] = useState<{ isNew: boolean; type?: AccountType } | null>(null)
  const [catMgr, setCatMgr] = useState(false)
  const [toast, setToast] = useState('')

  const openSheet = (date?: string) => {
    setEditing(null)
    setPreDate(date)
    setSheetOpen(true)
  }

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 1800)
  }

  // 切换账本后关掉所有浮层，避免停留在上一本账的记录/账户上
  useEffect(() => {
    setAccMgr(null)
    setCatMgr(false)
    setDetailId(null)
    setSheetOpen(false)
    setEditing(null)
    setActionTx(null)
  }, [currentBook.id])

  // 记账提醒：页面开着时每分钟看一眼，到点只在当天提醒一次
  useEffect(() => {
    if (!reminderOn) return
    const tick = () => {
      const now = new Date()
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const today = iso(now)
      if (hhmm !== reminderTime || reminderFired === today) return
      setReminderFired(today)
      // 页面在前台时始终提醒；后台与关屏交给 Service Worker 推送兜底
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('该记账了', { body: '今天的收支还没记吧？花 10 秒记一笔。' })
      }
      showToast('该记账了，花 10 秒记一笔吧')
    }
    tick()
    const id = window.setInterval(tick, 30000)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminderOn, reminderTime, reminderFired])

  return (
    <div className="h-[100dvh] md:h-auto md:min-h-screen flex md:items-center justify-center bg-bg md:bg-[#E8E9EC] md:py-6">
      {/* 手机端直接全屏；桌面浏览器保留手机壳预览 */}
      <div className="w-full h-full md:w-[393px] md:h-[852px] bg-bg md:bg-[#0E1113] md:rounded-[46px] md:p-[10px] md:shadow-2xl flex-none">
        <div className="relative w-full h-full bg-bg md:rounded-[37px] overflow-hidden flex flex-col">
          {/* 桌面预览的假状态栏；手机端使用系统真实状态栏 */}
          <div className="md:hidden flex-none h-[env(safe-area-inset-top)] bg-bg" />
          <div className="hidden md:flex flex-none h-[44px] items-center justify-between px-[22px] text-[13px] font-semibold">
            <span className="tnum">9:41</span>
            <span className="flex items-center gap-[5px]">
              <Signal size={14} />
              <Wifi size={14} />
              <BatteryFull size={16} />
            </span>
          </div>

          {/* 页面区 */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
            {tab === 'ledger' && <LedgerPage onAddDay={openSheet} onRecordTap={setActionTx} />}
            {tab === 'stats' && <StatsPage />}
            {tab === 'accounts' && (
              <AccountsPage
                onOpenAcc={setDetailId}
                onOpenAccMgr={(isNew, type) => setAccMgr({ isNew, type })}
                onNewStockAcc={() => setAccMgr({ isNew: true, type: 'stock' })}
              />
            )}
            {tab === 'me' && (
              <MePage
                onOpenAccMgr={(isNew) => setAccMgr({ isNew })}
                onOpenCatMgr={() => setCatMgr(true)}
                onToast={showToast}
              />
            )}
          </div>

          {/* 底部导航 */}
          <TabBar active={tab} onChange={setTab} onAdd={() => openSheet()} />

          {/* 账户详情 */}
          {detailId && (
            <AccDetail
              accId={detailId}
              onClose={() => setDetailId(null)}
              onToast={showToast}
            />
          )}

          {/* 记账弹层（新增 / 编辑共用） */}
          <AddSheet
            open={sheetOpen}
            editing={editing}
            onClose={() => {
              setSheetOpen(false)
              setEditing(null)
            }}
            onSaved={(msg) => {
              setTab('ledger')
              showToast(msg)
            }}
            onOpenAccMgr={() => setAccMgr({ isNew: false })}
            preDate={preDate}
          />

          {/* 记录操作单 */}
          <ActionSheet
            tx={actionTx}
            onClose={() => setActionTx(null)}
            onEdit={() => {
              const rec = actionTx
              setActionTx(null)
              if (!rec) return
              setEditing(rec)
              setPreDate(undefined)
              setSheetOpen(true)
            }}
            onDelete={() => {
              if (!actionTx) return
              deleteRecord(actionTx.id)
              setActionTx(null)
              showToast('已删除')
            }}
          />

          {/* 账户管理 */}
          {accMgr && (
            <AccManager
              initialNew={accMgr.isNew}
              initialType={accMgr.type}
              onClose={() => setAccMgr(null)}
              onToast={showToast}
            />
          )}

          {/* 分类管理 */}
          {catMgr && <CatManager onClose={() => setCatMgr(false)} onToast={showToast} />}

          {/* 轻提示 */}
          {toast && (
            <div
              className="absolute left-4 right-4 bottom-[88px] z-30 bg-[rgba(26,29,31,.93)] text-white rounded-[12px] px-4 py-3 flex items-center"
              style={{ animation: 'toastIn .2s ease' }}
            >
              <span className="text-[13px] flex items-center gap-[7px]">
                <CheckCircle2 size={16} className="text-green" />
                {toast}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
