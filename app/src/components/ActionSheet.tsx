import type { Transaction } from '../types'
import { nf } from '../data/calc'
import { useBackLayer } from '../useBackLayer'

// 点流水弹出的底部操作单（对齐原型 .actsheet）
export function ActionSheet({
  tx,
  onEdit,
  onDelete,
  onClose,
}: {
  tx: Transaction | null
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}) {
  useBackLayer(!!tx, onClose)
  if (!tx) return null

  const sign = tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : ''
  const canEdit = tx.type !== 'adjust'

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-20" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[23] bg-white rounded-t-[18px] px-[14px] pt-2 pb-[calc(env(safe-area-inset-bottom)+14px)]"
        style={{ animation: 'sheetIn .24s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label="记录操作"
      >
        <div className="text-[12px] text-ink-3 text-center pt-2 pb-[10px] border-b border-line mb-[6px] tnum truncate">
          {tx.note} · {sign}
          {nf(Math.abs(tx.amount))}
        </div>
        {canEdit && (
          <button
            onClick={onEdit}
            className="block w-full text-[16px] text-ink py-[14px] border-b border-line"
          >
            编辑
          </button>
        )}
        <button
          onClick={onDelete}
          className="block w-full text-[16px] py-[14px] border-b border-line text-red"
        >
          删除
        </button>
        <button onClick={onClose} className="block w-full text-[15px] text-ink-3 py-[14px] mt-1">
          取消
        </button>
      </div>
    </>
  )
}
