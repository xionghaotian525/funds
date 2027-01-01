import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { nf, recsOf, sumIn, sumOut, monthCN, monthShift, monthShort, thisMonth } from '../data/calc'
import { useLedger } from '../store'

const PALETTE = ['#2ED9A0', '#1FBF8C', '#0FA377', '#F5BE3D', '#E8452C', '#8B9299', '#5AD9D9', '#F070B8', '#7BD98A', '#C6CBD1']
// 收入构成用红色系，和全局「收入红、支出绿」的语义一致
const IN_PALETTE = ['#E8452C', '#EF5C43', '#F4795F', '#F5BE3D', '#C8901A', '#8B9299', '#B85C4A', '#F0A08C', '#D93A20', '#C6CBD1']

export function StatsPage() {
  const { records, month, setMonth, currentBook } = useLedger()
  const atMax = month >= thisMonth()
  const [basis, setBasis] = useState<'expense' | 'income'>('expense')

  const list = recsOf(records, month)
  const inc = sumIn(list)
  const out = sumOut(list)
  const prevOut = sumOut(recsOf(records, monthShift(month, -1)))

  // 柱状图范围 =「近 12 个月」与「所选月份」的并集：
  // 往历史翻时向左扩展，当前月始终留在图上，随时能点回来。
  const nowMonth = thisMonth()
  const from = month < monthShift(nowMonth, -11) ? month : monthShift(nowMonth, -11)
  const to = month > nowMonth ? month : nowMonth
  const series: { m: string; inc: number; out: number }[] = []
  for (let mk = from; mk <= to; mk = monthShift(mk, 1)) {
    const mRecs = recsOf(records, mk)
    series.push({ m: mk, inc: sumIn(mRecs), out: sumOut(mRecs) })
  }
  const maxV = Math.max(...series.map((s) => Math.max(s.inc, s.out)), 1)
  // 范围跨年时，1 月柱子要标出年份，否则两个「1月」分不清
  const spansYears = from.slice(0, 4) !== to.slice(0, 4)
  // 柱顶气泡用的短金额：上万折算成「1.2万」，避免撑破 32px 柱宽
  const shortAmt = (n: number) =>
    n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(Math.round(n))

  // 构成数据（支出 / 收入共用一套逻辑）
  const basisList = list.filter((r) => r.type === basis)
  const total = basis === 'expense' ? out : inc
  const byCat: Record<string, number> = {}
  basisList.forEach((r) => {
    byCat[r.cat] = (byCat[r.cat] || 0) + r.amount
  })
  const arr = Object.keys(byCat)
    .map((k) => ({ k, v: byCat[k] }))
    .sort((a, b) => b.v - a.v)

  const prevByCat: Record<string, number> = {}
  recsOf(records, monthShift(month, -1))
    .filter((r) => r.type === basis)
    .forEach((r) => {
      prevByCat[r.cat] = (prevByCat[r.cat] || 0) + r.amount
    })

  const palette = basis === 'expense' ? PALETTE : IN_PALETTE
  let acc = 0
  const stops = arr.map((it, i) => {
    const p = total > 0 ? (it.v / total) * 100 : 0
    const s = `${palette[i % palette.length]} ${acc.toFixed(2)}% ${(acc + p).toFixed(2)}%`
    acc += p
    return s
  })

  // 选中的月份保持在可视区域内
  const trackRef = useRef<HTMLDivElement>(null)
  const barRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  useEffect(() => {
    const host = trackRef.current
    const el = barRefs.current[month]
    if (!host || !el) return
    host.scrollLeft = el.offsetLeft - host.clientWidth / 2 + el.clientWidth / 2
  }, [month])

  const diff = prevOut > 0 ? ((out - prevOut) / prevOut) * 100 : 0
  const dir = Math.abs(diff) < 0.5 ? '持平' : diff > 0 ? '多花' : '少花'

  return (
    <div className="px-4 pt-1 pb-4">
      {/* 标题行：左账本名 + 右月份切换，同一行 */}
      <div className="flex items-center justify-between min-h-[46px] py-1">
        <div className="flex items-center gap-[8px] min-w-0">
          <span className="w-[6px] h-[6px] rounded-full bg-green flex-none" aria-hidden />
          <h1 className="text-[17px] font-semibold truncate">{currentBook.name}</h1>
        </div>
        <div className="flex items-center gap-[6px] flex-none">
          <button
            onClick={() => setMonth(monthShift(month, -1))}
            className="w-[28px] h-[28px] rounded-[8px] bg-white border border-line flex items-center justify-center text-ink-2"
            aria-label="上个月"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="px-3 py-1 bg-white border border-line rounded-[8px] text-[13px] font-semibold min-w-[96px] text-center tnum">
            {monthCN(month)}
          </div>
          <button
            onClick={() => !atMax && setMonth(monthShift(month, 1))}
            className={`w-[28px] h-[28px] rounded-[8px] bg-white border border-line flex items-center justify-center text-ink-2 ${
              atMax ? 'opacity-30 pointer-events-none' : ''
            }`}
            aria-label="下个月"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* 近 12 个月收支 */}
      <div className="bg-white rounded-r px-[14px] pt-4 pb-3 mb-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[14px] font-semibold">月度收支</h3>
          <span className="flex items-center gap-[10px] text-[10.5px] text-ink-3">
            <span className="flex items-center gap-[4px]">
              <i className="w-[6px] h-[6px] rounded-full block" style={{ background: '#E8452C' }} />
              收入
            </span>
            <span className="flex items-center gap-[4px]">
              <i className="w-[6px] h-[6px] rounded-full block" style={{ background: '#2ED9A0' }} />
              支出
            </span>
          </span>
        </div>

        <div ref={trackRef} className="overflow-x-auto no-scrollbar -mx-[14px] px-[14px]">
          <div className="flex items-end gap-[9px] min-w-max">
            {series.map((s) => {
              const on = s.m === month
              return (
                <button
                  key={s.m}
                  ref={(el) => {
                    barRefs.current[s.m] = el
                  }}
                  onClick={() => setMonth(s.m)}
                  className="relative w-[32px] flex-none flex flex-col items-center gap-[6px] pt-[26px]"
                  aria-label={`查看 ${monthCN(s.m)}`}
                  aria-current={on ? 'true' : undefined}
                >
                  {/* 选中柱顶部浮出该月收支，省得低头看下方明细 */}
                  {on && (s.inc > 0 || s.out > 0) && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center text-[8.5px] leading-[1.35] whitespace-nowrap pointer-events-none">
                      {s.inc > 0 && (
                        <span style={{ color: '#E8452C' }}>收 {shortAmt(s.inc)}</span>
                      )}
                      {s.out > 0 && (
                        <span style={{ color: '#2ED9A0' }}>支 {shortAmt(s.out)}</span>
                      )}
                    </span>
                  )}
                  <div className="flex items-end gap-[3px] h-[104px]">
                    <span
                      className="w-[13px] rounded-t-[3px] transition-colors"
                      style={{
                        height: `${Math.max((s.inc / maxV) * 100, s.inc > 0 ? 4 : 0)}%`,
                        background: on ? '#E8452C' : '#F6C7BF',
                      }}
                    />
                    <span
                      className="w-[13px] rounded-t-[3px] transition-colors"
                      style={{
                        height: `${Math.max((s.out / maxV) * 100, s.out > 0 ? 4 : 0)}%`,
                        background: on ? '#2ED9A0' : '#CBEDE2',
                      }}
                    />
                  </div>
                  <span
                    className={`h-[26px] flex flex-col items-center justify-center text-[10px] leading-[1.3] tnum ${
                      on ? 'text-ink font-semibold' : 'text-ink-3'
                    }`}
                  >
                    {spansYears && s.m.slice(5) === '01' ? (
                      <>
                        <span className="text-[8px]">{s.m.slice(2, 4)}年</span>
                        <span>1月</span>
                      </>
                    ) : (
                      monthShort(s.m)
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 所选月份的收支 */}
        <div className="flex mt-[14px] pt-[13px] border-t border-line">
          <div className="flex-1">
            <div className="text-[11px] text-ink-3 mb-[2px]">收入</div>
            <div className="text-[15px] font-semibold tnum text-red">+{nf(inc)}</div>
          </div>
          <div className="flex-1">
            <div className="text-[11px] text-ink-3 mb-[2px]">支出</div>
            <div className="text-[15px] font-semibold tnum text-green-d">-{nf(out)}</div>
          </div>
          <div className="flex-1">
            <div className="text-[11px] text-ink-3 mb-[2px]">结余</div>
            <div className="text-[15px] font-semibold tnum">{nf(inc - out)}</div>
          </div>
        </div>

        {prevOut > 0 && (
          <div className="mt-[10px] text-[11.5px] text-ink-2 leading-[1.5]">
            支出比上月
            <span className={diff > 0 ? 'text-red font-semibold' : 'text-green-deep font-semibold'}>
              {dir}
              {dir === '持平' ? '' : ` ${Math.abs(diff).toFixed(1)}%`}
            </span>
            。
          </div>
        )}
      </div>

      {/* 构成：支出 / 收入 */}
      <div className="bg-white rounded-r px-[14px] py-4 mb-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[14px] font-semibold">
            {basis === 'expense' ? '支出构成' : '收入构成'}
          </h3>
          <div className="flex items-center gap-[2px] bg-[#F2F4F6] rounded-[8px] p-[2px]">
            {(['expense', 'income'] as const).map((k) => {
              const on = k === basis
              return (
                <button
                  key={k}
                  onClick={() => setBasis(k)}
                  className={`text-[11px] px-[10px] py-[3px] rounded-[6px] transition ${
                    on ? 'bg-white text-ink font-semibold shadow-sm' : 'text-ink-3'
                  }`}
                >
                  {k === 'expense' ? '支出' : '收入'}
                </button>
              )
            })}
          </div>
        </div>

        <div
          className="w-[152px] h-[152px] rounded-full mx-auto relative"
          style={{ background: stops.length ? `conic-gradient(${stops.join(',')})` : '#F1F3F5' }}
        >
          <div className="absolute inset-[24px] bg-white rounded-full" />
          <div className="absolute inset-0 flex flex-col items-center justify-center z-[2]">
            <div className="text-[11px] text-ink-3">合计</div>
            <div className="text-[18px] font-bold tnum">{nf(total).replace(/\.00$/, '')}</div>
          </div>
        </div>

        <div className="mt-2">
          {arr.length === 0 && (
            <div className="py-5 text-center text-ink-3 text-[12px]">
              {basis === 'expense' ? '本月还没有支出' : '本月还没有收入'}
            </div>
          )}
          {arr.slice(0, 6).map((it, i) => {
            const p = total > 0 ? (it.v / total) * 100 : 0
            const pv = prevByCat[it.k] || 0
            let dtag: React.ReactNode = null
            if (pv > 0) {
              const dp = ((it.v - pv) / pv) * 100
              if (Math.abs(dp) < 3)
                dtag = (
                  <span className="text-[11px] font-semibold px-[5px] py-[1px] rounded-[5px] bg-[#F2F4F6] text-ink-3 flex-none">
                    持平
                  </span>
                )
              else
                dtag = (
                  <span
                    className={`text-[11px] font-semibold px-[5px] py-[1px] rounded-[5px] flex-none ${
                      dp > 0 ? 'bg-[#FDEAE7] text-[#D93A20]' : 'bg-[#E6FBF3] text-[#149C6E]'
                    }`}
                  >
                    {dp > 0 ? '↑' : '↓'}
                    {Math.abs(dp).toFixed(0)}%
                  </span>
                )
            } else if (it.v > 0) {
              dtag = (
                <span className="text-[11px] font-semibold px-[5px] py-[1px] rounded-[5px] bg-[#FEF4DE] text-[#8A6B12] flex-none">
                  新增
                </span>
              )
            }

            return (
              <div key={it.k} className="py-[9px]">
                <div className="flex items-center gap-[6px] text-[13px] mb-[5px]">
                  <span className="flex-1 min-w-0 truncate">{it.k}</span>
                  {dtag}
                  <span className="text-ink-3 tnum flex-none">
                    {p.toFixed(1)}% · {nf(it.v)}
                  </span>
                </div>
                <div className="h-[6px] rounded-[3px] bg-[#F1F3F5] overflow-hidden">
                  <div
                    className="h-full rounded-[3px]"
                    style={{ width: `${p.toFixed(1)}%`, background: palette[i % palette.length] }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
