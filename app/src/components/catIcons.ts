import {
  Send,
  UtensilsCrossed,
  ShoppingBag,
  Home,
  Phone,
  Shirt,
  Sparkles,
  Gamepad2,
  Activity,
  MoreHorizontal,
  CircleDollarSign,
  ArrowUpCircle,
  RotateCcw,
  Gift,
  TrendingUp,
  Briefcase,
  FileText,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react'

// 分类名 → 图标组件（key 与 calc.ts 的 CAT_ICON 对应）
export const CAT_ICONS: Record<string, LucideIcon> = {
  Send,
  UtensilsCrossed,
  ShoppingBag,
  Home,
  Phone,
  Shirt,
  Sparkles,
  Gamepad2,
  Activity,
  MoreHorizontal,
  CircleDollarSign,
  ArrowUpCircle,
  RotateCcw,
  Gift,
  TrendingUp,
  Briefcase,
  FileText,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
}

// 按分类名取图标
export function catIcon(name: string): LucideIcon {
  return CAT_ICONS[name] ?? MoreHorizontal
}
