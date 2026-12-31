import { useEffect, useRef } from 'react'

// 手机系统返回键：浮层打开时向浏览器历史压入一条记录，
// 返回键触发 popstate 时关闭最上层浮层，而不是退出整个应用。
let seq = 0
const closers: Array<() => void> = []
// 页面内主动关闭浮层时会回退一条历史，这次 popstate 需要跳过
let skip = 0
let bound = false

function onPopState() {
  if (skip > 0) {
    skip -= 1
    return
  }
  const close = closers.pop()
  if (close) close()
}

function ensureBound() {
  if (bound) return
  window.addEventListener('popstate', onPopState)
  bound = true
}

export function useBackLayer(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    ensureBound()
    const entry = () => closeRef.current()
    closers.push(entry)
    window.history.pushState({ backLayer: (seq += 1) }, '')

    return () => {
      const i = closers.indexOf(entry)
      if (i === -1) return
      closers.splice(i, 1)
      // 只有关闭的是最上层时才回退历史，避免影响更底层的浮层
      if (i === closers.length) {
        skip += 1
        window.history.back()
      }
    }
  }, [open])
}
