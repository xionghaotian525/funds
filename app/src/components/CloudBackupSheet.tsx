import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useCloud } from '../cloud'
import { useBackLayer } from '../useBackLayer'

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间未知'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function CloudBackupSheet({
  onClose,
  onToast,
}: {
  onClose: () => void
  onToast: (msg: string) => void
}) {
  useBackLayer(true, onClose)
  const {
    configured,
    ready,
    user,
    state,
    lastBackupAt,
    autoBackup,
    setAutoBackup,
    busy,
    error,
    setError,
    backupNow,
    restoreNow,
    resolveConflict,
    signIn,
    signUp,
    signOut,
  } = useCloud()

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault()
    if (authBusy) return
    setAuthBusy(true)
    setError('')
    const mail = email.trim()
    if (authMode === 'signup') {
      const result = await signUp(mail, password)
      setAuthBusy(false)
      if (!result.ok) {
        setError(result.error ?? '注册失败')
        return
      }
      if (result.needsConfirm) setError('注册成功，请到邮箱完成确认后再登录')
      return
    }
    const result = await signIn(mail, password)
    setAuthBusy(false)
    if (!result.ok) setError(result.error ?? '登录失败')
  }

  const statusText = (() => {
    if (!user) return ''
    if (state === 'conflict') return '云端有另一台设备的更新'
    if (state === 'syncing') return '正在备份…'
    if (state === 'error') return '上次同步失败'
    if (state === 'pending') {
      if (!lastBackupAt) return '尚未备份'
      return autoBackup ? '有改动，稍后会自动备份' : '有改动，尚未备份'
    }
    return '已是最新'
  })()

  return (
    <>
      <div className="absolute inset-0 bg-black/30 z-20" onClick={onClose} />
      <div
        className="absolute left-0 right-0 bottom-0 z-[21] bg-white rounded-t-[22px] px-[18px] pt-1 pb-[calc(env(safe-area-inset-bottom)+16px)]"
        style={{ animation: 'sheetIn .26s cubic-bezier(.22,.61,.36,1)' }}
        role="dialog"
        aria-label="云备份"
      >
        <div className="flex items-center justify-between h-11">
          <span className="text-[15px] font-semibold">云备份</span>
          <button onClick={onClose} className="text-[13px] text-ink-3 px-1">
            完成
          </button>
        </div>

        {!configured ? (
          <p className="text-[13px] text-red py-4">云端服务还没配置好。</p>
        ) : !ready ? (
          <p className="text-[13px] text-ink-3 py-4">加载中…</p>
        ) : !user ? (
          <div>
            <div className="flex gap-[8px] h-9 mb-[12px]">
              {(
                [
                  { key: 'signin', label: '登录' },
                  { key: 'signup', label: '注册' },
                ] as const
              ).map((item) => {
                const on = item.key === authMode
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setAuthMode(item.key)
                      setError('')
                    }}
                    className={`flex-1 rounded-[9px] text-[12.5px] transition ${
                      on ? 'font-semibold' : 'text-[#9AA0A6] font-medium'
                    }`}
                    style={{
                      background: on ? '#E6FBF3' : '#F2F4F6',
                      color: on ? '#20B984' : '#9AA0A6',
                    }}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>

            <form onSubmit={submitAuth}>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="邮箱"
                className="w-full h-11 px-[12px] rounded-[10px] bg-[#F5F6F8] text-[14px] outline-none"
                aria-label="邮箱"
              />
              <div className="relative mt-[10px]">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={authMode === 'signup' ? '设置密码，至少 6 位' : '密码'}
                  className="w-full h-11 pl-[12px] pr-[42px] rounded-[10px] bg-[#F5F6F8] text-[14px] outline-none"
                  aria-label={authMode === 'signup' ? '设置密码' : '密码'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-[6px] top-0 h-11 w-[34px] flex items-center justify-center text-ink-3"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full mt-[14px] h-11 rounded-[11px] text-white text-[15px] font-semibold disabled:opacity-50"
                style={{ background: '#2ED9A0' }}
              >
                {authBusy ? '处理中…' : authMode === 'signup' ? '注册' : '登录'}
              </button>
            </form>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-3 pt-[2px]">
              <span className="text-[13.5px] truncate">{user.email}</span>
              <button
                onClick={signOut}
                disabled={busy !== null}
                className="text-[12px] text-ink-3 px-1 flex-none disabled:opacity-40"
              >
                退出登录
              </button>
            </div>

            <div className="mt-[14px] pt-[12px] border-t border-line">
              <div className="text-[11px] text-ink-3">云端备份</div>
              <div className="text-[14px] mt-[3px] tnum">
                {lastBackupAt ? `最近备份 ${formatTime(lastBackupAt)}` : '还没有备份'}
              </div>
              <div className="flex items-center justify-between mt-[8px]">
                <span
                  className="text-[11.5px]"
                  style={{
                    color:
                      state === 'conflict' || state === 'error'
                        ? '#E8452C'
                        : state === 'pending'
                          ? '#C8901A'
                          : '#8B9299',
                  }}
                >
                  {statusText}
                </span>
                <span className="flex items-center gap-[8px] flex-none">
                  <span className="text-[12px] text-ink-3">自动备份</span>
                  <button
                    onClick={() => setAutoBackup(!autoBackup)}
                    className={`w-[40px] h-[24px] rounded-[12px] relative transition flex-none ${
                      autoBackup ? 'bg-green' : 'bg-[#E2E5E9]'
                    }`}
                    role="switch"
                    aria-checked={autoBackup}
                    aria-label="自动备份"
                  >
                    <span
                      className="absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform"
                      style={{ transform: autoBackup ? 'translateX(16px)' : 'translateX(0)' }}
                    />
                  </button>
                </span>
              </div>
            </div>

            {state === 'conflict' ? (
              <div className="rounded-[11px] bg-[#FFF5F3] px-[13px] py-[12px] mt-[10px]">
                <p className="text-[12.5px] leading-[1.6] text-[#A63B2A]">
                  云端备份来自另一台设备的较新改动。请选择以哪边为准：
                </p>
                <div className="flex gap-[10px] mt-[12px]">
                  <button
                    onClick={async () => {
                      if (await restoreNow()) onToast('已用云端备份覆盖本机')
                    }}
                    disabled={busy !== null}
                    className="flex-1 h-10 rounded-[10px] bg-white text-[12.5px] text-ink-2 disabled:opacity-50"
                  >
                    用云端覆盖本机
                  </button>
                  <button
                    onClick={async () => {
                      if (await resolveConflict('local')) onToast('已用本机数据覆盖云端')
                    }}
                    disabled={busy !== null}
                    className="flex-1 h-10 rounded-[10px] bg-red text-white text-[12.5px] font-semibold disabled:opacity-50"
                  >
                    用本机覆盖云端
                  </button>
                </div>
              </div>
            ) : confirmRestore && lastBackupAt ? (
              <div className="rounded-[11px] bg-[#FFF5F3] px-[13px] py-[12px] mt-[10px]">
                <p className="text-[12.5px] leading-[1.6] text-[#A63B2A]">
                  确定用 {formatTime(lastBackupAt)} 的备份覆盖本机全部账本吗？云端备份不会被改动。
                </p>
                <div className="flex gap-[10px] mt-[12px]">
                  <button
                    onClick={() => setConfirmRestore(false)}
                    disabled={busy !== null}
                    className="flex-1 h-10 rounded-[10px] bg-white text-[13px] text-ink-2"
                  >
                    取消
                  </button>
                  <button
                    onClick={async () => {
                      const ok = await restoreNow()
                      if (ok) {
                        onToast('恢复成功')
                        onClose()
                      }
                    }}
                    disabled={busy !== null}
                    className="flex-1 h-10 rounded-[10px] bg-red text-white text-[13px] font-semibold disabled:opacity-50"
                  >
                    {busy === 'restore' ? '恢复中…' : '确认覆盖'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-[10px] mt-[10px]">
                <button
                  onClick={async () => {
                    if (await backupNow()) onToast('全部账本已备份到云端')
                  }}
                  disabled={busy !== null}
                  className="flex-1 h-11 rounded-[11px] text-white text-[14px] font-semibold disabled:opacity-50"
                  style={{ background: '#2ED9A0' }}
                >
                  {busy === 'backup' ? '备份中…' : '备份到云端'}
                </button>
                <button
                  onClick={() => {
                    setConfirmRestore(true)
                    setError('')
                  }}
                  disabled={!lastBackupAt || busy !== null}
                  className="flex-1 h-11 rounded-[11px] bg-[#F2F4F6] text-[14px] font-medium text-ink-2 disabled:opacity-40"
                >
                  恢复备份
                </button>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="text-[12px] text-red leading-[1.55] mt-[12px]" role="alert">
            {error}
          </p>
        )}
      </div>
    </>
  )
}
