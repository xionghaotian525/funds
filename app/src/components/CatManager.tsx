import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLedger } from '../store'
import { useBackLayer } from '../useBackLayer'
import { CategoryIcon } from './CategoryIcon'

// 分类管理：支出/收入两栏，可新增、重命名、删除；重命名会同步改掉历史记录
export function CatManager({
  onClose,
  onToast,
}: {
  onClose: () => void
  onToast: (msg: string) => void
}) {
  useBackLayer(true, onClose)
  const { categories, records, addCategory, renameCategory, removeCategory } = useLedger()
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [editing, setEditing] = useState<{ name: string } | 'new' | null>(null)
  useBackLayer(!!editing, () => setEditing(null))

  const list = categories.filter((c) => c.type === type)
  const usage = (name: string) => records.filter((r) => r.type === type && r.cat === name).length

  return (
    <div
      className="absolute inset-0 z-[28] bg-bg flex flex-col pt-[env(safe-area-inset-top)]"
      style={{ animation: 'detailIn .28s cubic-bezier(.22,.61,.36,1)' }}
      role="dialog"
      aria-modal="true"
      aria-label="分类管理"
    >
      <div className="flex-none h-[54px] flex items-center gap-1.5 px-[10px] bg-white border-b border-line">
        <button
          onClick={onClose}
          className="w-[38px] h-[38px] rounded-full flex items-center justify-center text-ink"
          aria-label="返回"
        >
          <ChevronLeft size={20} strokeWidth={1.9} />
        </button>
        <span className="text-[15px] font-semibold flex-1">分类管理</span>
        <button
          onClick={() => setEditing('new')}
          className="text-[13px] font-semibold text-green-deep px-2 py-1"
          aria-label="新增分类"
        >
          ＋ 新增
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-[14px] pb-6">
        {/* 支出 / 收入 切换 */}
        <div className="flex gap-[8px] h-10 mb-3">
          {(
            [
              { key: 'expense', label: '支出分类', bg: '#E6FBF3', fg: '#20B984' },
              { key: 'income', label: '收入分类', bg: '#FDEAE7', fg: '#E8452C' },
            ] as const
          ).map((t) => {
            const on = t.key === type
            return (
              <button
                key={t.key}
                onClick={() => setType(t.key)}
                className={`flex-1 flex items-center justify-center rounded-[10px] text-[13px] transition ${
                  on ? 'font-semibold' : 'text-[#9AA0A6] font-medium'
                }`}
                style={{ background: on ? t.bg : '#F2F4F6', color: on ? t.fg : '#9AA0A6' }}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        <div className="bg-white rounded-r overflow-hidden">
          {list.length === 0 && (
            <div className="px-[14px] py-[30px] text-center text-[12.5px] text-ink-3">
              还没有分类，点右上「＋ 新增」
            </div>
          )}
          {list.map((c) => {
            const n = usage(c.name)
            return (
              <button
                key={c.name}
                onClick={() => setEditing({ name: c.name })}
                className="w-full flex items-center gap-[11px] px-[14px] py-[10px] text-left active:bg-[#FAFBFC] border-t border-line first:border-t-0"
              >
                <CategoryIcon cat={c.name} type={type} size={16} />
                <span className="text-[14px] flex-1 truncate">{c.name}</span>
                <span className="text-[11px] text-ink-3 tnum">{n > 0 ? `${n} 笔` : '未使用'}</span>
                <ChevronRight size={14} className="text-[#C6CBD1] flex-none" />
              </button>
            )
          })}
        </div>

        <p className="text-[11px] text-ink-3 leading-[1.6] mt-3">
          分类改名会同步改掉历史记录；已经被记录用到的分类不能删除。
        </p>
      </div>

      {editing && (
        <CatForm
          type={type}
          cat={editing === 'new' ? null : editing.name}
          usedCount={editing === 'new' ? 0 : usage(editing.name)}
          onClose={() => setEditing(null)}
          onSave={(name) => {
            if (editing === 'new') {
              if (!addCategory(type, name)) {
                onToast('分类名重复或为空')
                return
              }
              onToast('已添加分类')
            } else {
              if (!renameCategory(type, editing.name, name)) {
                onToast('分类名重复或为空')
                return
              }
              onToast('已保存')
            }
            setEditing(null)
          }}
          onDelete={() => {
            if (editing === 'new') return
            const n = usage(editing.name)
            if (n > 0) {
              onToast(`该分类还有 ${n} 笔记录，先改成其他分类再删`)
              return
            }
            if (list.length <= 1) {
              onToast('至少保留一个分类')
              return
            }
            removeCategory(type, editing.name)
            setEditing(null)
            onToast('已删除分类')
          }}
        />
      )}
    </div>
  )
}

function CatForm({
  type,
  cat,
  usedCount,
  onClose,
  onSave,
  onDelete,
}: {
  type: 'expense' | 'income'
  cat: string | null
  usedCount: number
  onClose: () => void
  onSave: (name: string) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(cat ?? '')
  const ready = name.trim() !== ''

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-[29]" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[30] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+12px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label={cat ? '编辑分类' : '新增分类'}
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">
            {cat ? '编辑分类' : `新增${type === 'expense' ? '支出' : '收入'}分类`}
          </span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            取消
          </button>
        </div>

        <div className="flex items-center gap-3 mt-[6px]">
          <CategoryIcon cat={name || '新分类'} type={type} size={17} />
          <div className="flex-1">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="分类名称，例如：宠物"
              className="w-full border-none text-[16px] py-[6px] outline-none bg-transparent"
              style={{ borderBottom: '1px solid #EDEFF2' }}
              aria-label="分类名称"
            />
          </div>
        </div>

        {cat && usedCount > 0 && (
          <p className="text-[11.5px] text-ink-3 leading-[1.55] mt-[10px]">
            这个分类已经记了 {usedCount} 笔，改名会一起改掉；删除前需要先把这些记录改成别的分类。
          </p>
        )}

        <button
          onClick={() => onSave(name)}
          disabled={!ready}
          className="w-full mt-[16px] h-11 rounded-[11px] text-white text-[15px] font-semibold"
          style={{ background: '#2ED9A0', opacity: ready ? 1 : 0.5 }}
        >
          保存
        </button>

        {cat && (
          <button onClick={onDelete} className="w-full h-11 text-[14px] text-red mt-1">
            删除分类
          </button>
        )}
      </div>
    </>
  )
}
