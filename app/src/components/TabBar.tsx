import { Grid3X3, ChartPie, Wallet, User, Plus } from 'lucide-react'

export type TabKey = 'ledger' | 'stats' | 'accounts' | 'me'

const tabs: { key: TabKey; label: string; icon: typeof Grid3X3 }[] = [
  { key: 'ledger', label: '明细', icon: Grid3X3 },
  { key: 'stats', label: '统计', icon: ChartPie },
  { key: 'accounts', label: '账户', icon: Wallet },
  { key: 'me', label: '我的', icon: User },
]

export function TabBar({
  active,
  onChange,
  onAdd,
}: {
  active: TabKey
  onChange: (k: TabKey) => void
  onAdd: () => void
}) {
  return (
    <nav className="flex-none bg-white border-t border-line px-2 pb-[calc(env(safe-area-inset-bottom)+6px)] pt-1.5">
      <div className="flex items-end">
        {tabs.slice(0, 2).map((t) => (
          <TabItem key={t.key} tab={t} active={active === t.key} onClick={() => onChange(t.key)} />
        ))}
        {/* 中央 + 按钮 */}
        <div className="flex-1 flex flex-col items-center">
          <button
            onClick={onAdd}
            className="w-[52px] h-[52px] rounded-full bg-green text-white flex items-center justify-center -mt-5 shadow-lg shadow-green/30 active:scale-95 transition"
            aria-label="记一笔"
          >
            <Plus size={26} strokeWidth={2.5} />
          </button>
          <span className="text-[10px] text-ink-3 mt-0.5">记账</span>
        </div>
        {tabs.slice(2).map((t) => (
          <TabItem key={t.key} tab={t} active={active === t.key} onClick={() => onChange(t.key)} />
        ))}
      </div>
    </nav>
  )
}

function TabItem({
  tab,
  active,
  onClick,
}: {
  tab: { key: TabKey; label: string; icon: typeof Grid3X3 }
  active: boolean
  onClick: () => void
}) {
  const Icon = tab.icon
  return (
    <button
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 ${
        active ? 'text-green-deep' : 'text-ink-3'
      }`}
    >
      <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
      <span className="text-[10px]">{tab.label}</span>
    </button>
  )
}
