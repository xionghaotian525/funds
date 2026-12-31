import { useEffect, useRef, useState } from 'react'

// 行情数字：只有新一轮行情真的改变了数值，才做一次红涨绿跌的瞬时反馈
export function QuoteNumber({
  value,
  text,
  at,
  className = '',
}: {
  value: number
  text: string
  at: number
  className?: string
}) {
  const previous = useRef<{ value: number; at: number } | null>(null)
  const [pulse, setPulse] = useState<{ direction: 'up' | 'down'; serial: number } | null>(null)

  useEffect(() => {
    const prev = previous.current
    previous.current = { value, at }
    if (!prev || !at || at === prev.at || value === prev.value) return
    setPulse((p) => ({
      direction: value > prev.value ? 'up' : 'down',
      serial: (p?.serial ?? 0) + 1,
    }))
  }, [value, at])

  return (
    <span
      // 连续同方向变化也重新挂载，保证每次都能重新播放动画
      key={pulse?.serial ?? 0}
      className={`quote-number ${pulse ? `quote-flash-${pulse.direction}` : ''} ${className}`}
    >
      {text}
    </span>
  )
}
