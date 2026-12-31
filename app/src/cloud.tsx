import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './supabase'
import { useLedger } from './store'

// 自动备份：数据变化后防抖 5 分钟上传一次整包快照
const DEBOUNCE_MS = 5 * 60 * 1000
const PREFS_KEY = 'funds.cloud.prefs.v1'
const SYNC_KEY = 'funds.cloud.sync.v1'

export type CloudState =
  | 'off' // 未配置云端
  | 'loading' // 正在检查登录态
  | 'signedOut' // 未登录
  | 'synced' // 已是最新
  | 'pending' // 有改动待备份
  | 'syncing' // 正在备份
  | 'conflict' // 云端有别的设备写入
  | 'error'

interface SyncInfo {
  // 同步基准属于哪个账号：换账号时不能沿用上一个账号的基准
  userId: string | null
  lastCloudAt: string | null
  // 上次同步的内容指纹：只有内容真的变了才算“有改动”
  lastHash: string | null
}

function hashOf(text: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}

function readSync(): SyncInfo {
  try {
    const raw = localStorage.getItem(SYNC_KEY)
    if (!raw) return { userId: null, lastCloudAt: null, lastHash: null }
    const saved = JSON.parse(raw) as Partial<SyncInfo>
    return {
      userId: typeof saved.userId === 'string' ? saved.userId : null,
      lastCloudAt: typeof saved.lastCloudAt === 'string' ? saved.lastCloudAt : null,
      lastHash: typeof saved.lastHash === 'string' ? saved.lastHash : null,
    }
  } catch {
    return { userId: null, lastCloudAt: null, lastHash: null }
  }
}

function writeSync(info: SyncInfo) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(info))
  } catch {
    // 存储不可用时不影响当前会话
  }
}

function readAutoBackup(): boolean {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return false
    return Boolean((JSON.parse(raw) as { autoBackup?: boolean }).autoBackup)
  } catch {
    return false
  }
}

function writeAutoBackup(value: boolean) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ autoBackup: value }))
  } catch {
    // 静默失败
  }
}

export function errorText(error: { message: string; code?: string }) {
  const message = error.message
  if (
    error.code === 'PGRST205' ||
    message.includes('Could not find the table') ||
    message.includes('schema cache')
  ) {
    return '云端备份表还没建好，请先在 Supabase SQL Editor 执行 supabase/backup.sql'
  }
  if (message.includes('Invalid login credentials')) return '邮箱或密码不正确'
  if (message.includes('User already registered')) return '这个邮箱已经注册过，请直接登录'
  if (message.includes('Email not confirmed')) {
    return '邮箱还没确认，请先到 Supabase 关闭 Confirm email，或点邮件里的确认链接'
  }
  if (message.includes('Password should be at least')) return '密码至少需要 6 位'
  if (message.toLowerCase().includes('rate limit') || error.code === '429') {
    return '操作太频繁，请稍后再试'
  }
  if (error.code === 'signup_disabled' || message.includes('Signups not allowed')) {
    return 'Supabase 关闭了新用户注册，请到 Authentication → Sign In / Providers 打开'
  }
  if (message.includes('permission denied')) return '当前账号没有备份权限，请重新登录后再试'
  if (message.includes('Failed to fetch')) return '无法连接云端，请检查网络后重试'
  return message
}

interface CloudContextValue {
  configured: boolean
  ready: boolean
  user: User | null
  state: CloudState
  lastBackupAt: string | null
  autoBackup: boolean
  setAutoBackup: (value: boolean) => void
  busy: 'backup' | 'restore' | null
  error: string
  setError: (value: string) => void
  backupNow: () => Promise<boolean>
  restoreNow: () => Promise<boolean>
  resolveConflict: (choice: 'cloud' | 'local') => Promise<boolean>
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; needsConfirm?: boolean; error?: string }>
  signOut: () => Promise<void>
}

const Ctx = createContext<CloudContextValue | null>(null)

export function CloudProvider({ children }: { children: ReactNode }) {
  const { createBackup, restoreBackup, dataVersion } = useLedger()
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(!supabaseConfigured)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null)
  const [autoBackup, setAutoBackupState] = useState(readAutoBackup)
  const [dirty, setDirty] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null)
  const [error, setError] = useState('')

  const skipDirty = useRef(false)
  const inFlight = useRef(false)
  // createBackup 每次渲染都会变，用 ref 固定，避免监听 effect 反复触发
  const createRef = useRef(createBackup)
  createRef.current = createBackup

  // 换账号时清掉上一个账号的同步基准，避免拿别人的时间去比自己的云端
  const bindSyncAccount = (next: User | null) => {
    if (!next) return
    const sync = readSync()
    if (sync.userId === next.id) return
    // 旧版本没记账号：已备份过的就当前账号继承，否则直接绑定
    if (sync.userId === null) {
      writeSync({ ...sync, userId: next.id })
      return
    }
    writeSync({ userId: next.id, lastCloudAt: null, lastHash: null })
    setDirty(true)
  }

  // 登录态统一入口：直接写本地状态，不再依赖 auth 事件是否送达
  const applySession = (session: Session | null) => {
    const next = session?.user ?? null
    setUser(next)
    bindSyncAccount(next)
    setReady(true)
    if (next) {
      setConflict(false)
      setError('')
    }
  }
  const applyRef = useRef(applySession)
  applyRef.current = applySession

  // 登录态：整个应用共用一份，页面与自动备份同步
  useEffect(() => {
    if (!supabase) {
      setReady(true)
      return
    }
    let active = true
    // 先订阅再读会话，避免初始化期间的事件被漏掉
    let eventSeen = false
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      eventSeen = true
      applyRef.current(session)
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || eventSeen) return
      if (sessionError) setError(errorText(sessionError))
      applyRef.current(data.session ?? null)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  // 只有内容真的变了才算“有改动”：切账本、切月份、重渲染都不算
  useEffect(() => {
    const hash = hashOf(JSON.stringify(createRef.current().books))
    if (skipDirty.current) {
      skipDirty.current = false
      writeSync({ ...readSync(), lastHash: hash })
      setDirty(false)
      return
    }
    const sync = readSync()
    // 旧版本没有内容指纹：已备份过的就以当前内容为基准，避免升级后误报“有改动”
    if (sync.lastHash === null && sync.lastCloudAt) {
      writeSync({ ...sync, lastHash: hash })
      setDirty(false)
      return
    }
    setDirty(hash !== sync.lastHash)
  }, [dataVersion])

  // 读取云端最近备份时间
  const reloadCloud = useCallback(async () => {
    if (!supabase || !user) {
      setLastBackupAt(null)
      return
    }
    const { data, error: loadError } = await supabase
      .from('ledger_backups')
      .select('updated_at')
      .eq('user_id', user.id)
      .maybeSingle()
    if (loadError) {
      setError(errorText(loadError))
      return
    }
    setLastBackupAt(data?.updated_at ?? null)
  }, [user])

  useEffect(() => {
    void reloadCloud()
  }, [reloadCloud])

  // force = 用户手动备份，不与云端冲突检测
  const push = useCallback(
    async (force: boolean) => {
      if (!supabase || !user || inFlight.current) return false
      inFlight.current = true
      setSyncing(true)
      setBusy('backup')
      setError('')
      try {
        const sync = readSync()
        if (!force) {
          const { data: row, error: readError } = await supabase
            .from('ledger_backups')
            .select('updated_at')
            .eq('user_id', user.id)
            .maybeSingle()
          if (readError) {
            setError(errorText(readError))
            return false
          }
          // 云端有本机没推过的写入，说明别的设备改过，暂停自动备份交给人决定
          if (row && row.updated_at !== sync.lastCloudAt) {
            setConflict(true)
            return false
          }
        }
        const snapshot = createBackup()
        const { data, error: saveError } = await supabase
          .from('ledger_backups')
          .upsert({ user_id: user.id, data: snapshot }, { onConflict: 'user_id' })
          .select('updated_at')
          .single()
        if (saveError) {
          setError(errorText(saveError))
          return false
        }
        setLastBackupAt(data.updated_at)
        writeSync({
          ...readSync(),
          lastCloudAt: data.updated_at,
          lastHash: hashOf(JSON.stringify(snapshot.books)),
        })
        setDirty(false)
        setConflict(false)
        return true
      } finally {
        inFlight.current = false
        setSyncing(false)
        setBusy(null)
      }
    },
    [user, createBackup],
  )

  const restoreNow = useCallback(async () => {
    if (!supabase || !user || busy) return false
    setBusy('restore')
    setError('')
    try {
      const { data, error: readError } = await supabase
        .from('ledger_backups')
        .select('updated_at, data')
        .eq('user_id', user.id)
        .single()
      if (readError) {
        setError(errorText(readError))
        return false
      }
      skipDirty.current = true
      restoreBackup(data.data)
      writeSync({ ...readSync(), lastCloudAt: data.updated_at })
      setDirty(false)
      setConflict(false)
      setLastBackupAt(data.updated_at)
      return true
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : '恢复失败，本地数据未修改')
      return false
    } finally {
      setBusy(null)
      // effect 在本轮渲染后同步执行，宏任务再清标记
      window.setTimeout(() => {
        skipDirty.current = false
      }, 0)
    }
  }, [user, busy, restoreBackup])

  const setAutoBackup = (value: boolean) => {
    setAutoBackupState(value)
    writeAutoBackup(value)
  }

  const resolveConflict = async (choice: 'cloud' | 'local') => {
    if (choice === 'cloud') return restoreNow()
    return push(true)
  }

  const signIn = async (email: string, password: string) => {
    if (!supabase) return { ok: false, error: '云端服务还没配置好' }
    setError('')
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) return { ok: false, error: errorText(signInError) }
    // 直接用登录结果更新状态，不等 auth 事件
    applySession(data.session)
    return { ok: true }
  }

  const signUp = async (email: string, password: string) => {
    if (!supabase) return { ok: false, error: '云端服务还没配置好' }
    setError('')
    const { data, error: signUpError } = await supabase.auth.signUp({ email, password })
    if (signUpError) return { ok: false, error: errorText(signUpError) }
    if (!data.session) return { ok: true, needsConfirm: true }
    applySession(data.session)
    return { ok: true }
  }

  const signOut = async () => {
    if (!supabase) return
    setError('')
    // 只清本机凭据，离线或网络异常时也能立刻退出
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
    applySession(null)
    setLastBackupAt(null)
    setDirty(false)
    setConflict(false)
    if (signOutError) setError(errorText(signOutError))
  }

  // 自动备份：只有开启、已登录、有改动且无冲突时排队
  useEffect(() => {
    if (!supabase || !user || !autoBackup || !dirty || conflict) return
    const id = window.setTimeout(() => {
      void push(false)
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(id)
  }, [user, autoBackup, dirty, conflict, push])

  // 切到后台时补一次，避免关页面丢掉待备份
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return
      if (!user || !autoBackup || !dirty || conflict) return
      void push(false)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [user, autoBackup, dirty, conflict, push])

  const state: CloudState = !supabaseConfigured
    ? 'off'
    : !ready
      ? 'loading'
      : !user
        ? 'signedOut'
        : conflict
          ? 'conflict'
          : busy === 'backup' || syncing
            ? 'syncing'
            : error
              ? 'error'
              : dirty
                ? 'pending'
                : 'synced'

  return (
    <Ctx.Provider
      value={{
        configured: supabaseConfigured,
        ready,
        user,
        state,
        lastBackupAt,
        autoBackup,
        setAutoBackup,
        busy,
        error,
        setError,
        backupNow: () => push(true),
        restoreNow,
        resolveConflict,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useCloud() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useCloud must be used within CloudProvider')
  return ctx
}
