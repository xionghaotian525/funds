import { iconKeyOf } from '../data/calc'
import { catIcon } from './catIcons'
import type { TxType } from '../types'

// 图标底色由流水类型决定（对齐原型 .ico.exp/.inc/.trf）
const THEME: Record<TxType, { bg: string; color: string }> = {
  expense: { bg: '#E6FBF3', color: '#17A876' },
  income: { bg: '#FDEAE7', color: '#E8452C' },
  transfer: { bg: '#FEF4DE', color: '#C8901A' },
  adjust: { bg: '#F2F4F6', color: '#6B7076' },
  trade: { bg: '#E9F4FE', color: '#3B7EA8' },
}

export function CategoryIcon({
  cat,
  type,
  size = 17,
  tone,
}: {
  cat: string
  type: TxType
  size?: number
  // 账户详情里按「对该账户是流入还是流出」上色，而非记录本身的类型
  tone?: 'inc' | 'exp'
}) {
  const iconKey = type === 'transfer' ? 'ArrowRightLeft' : iconKeyOf(cat)
  const Icon = catIcon(iconKey)
  const theme = tone === 'inc' ? THEME.income : tone === 'exp' ? THEME.expense : THEME[type]
  return (
    <div
      className="w-[34px] h-[34px] rounded-full flex items-center justify-center flex-none"
      style={{ backgroundColor: theme.bg, color: theme.color }}
    >
      <Icon size={size} strokeWidth={2} />
    </div>
  )
}
