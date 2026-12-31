import { supabase } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

export const notificationsSupported =
  typeof window !== 'undefined' && 'Notification' in window

export const pushConfigured = Boolean(VAPID_PUBLIC_KEY)

export const pushSupported =
  pushConfigured &&
  notificationsSupported &&
  'serviceWorker' in navigator &&
  'PushManager' in window

const SHANGHAI_TZ = 'Asia/Shanghai'
const DEVICE_PUSH_KEY = 'funds.push.device.v1'

export function isCloudPushActive() {
  try {
    return (JSON.parse(localStorage.getItem(DEVICE_PUSH_KEY) ?? '{}') as { active?: boolean })
      .active === true
  } catch {
    return false
  }
}

function setCloudPushActive(active: boolean) {
  try {
    localStorage.setItem(
      DEVICE_PUSH_KEY,
      JSON.stringify({ active, updatedAt: new Date().toISOString() }),
    )
  } catch {
    // 仅用于避免前台重复通知，存储失败不影响推送订阅
  }
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}

async function readyRegistration() {
  if (!('serviceWorker' in navigator)) throw new Error('当前浏览器不支持后台推送')
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((_, reject) => {
      window.setTimeout(() => reject(new Error('Service Worker 启动超时，请稍后重试')), 8000)
    }),
  ])
}

async function requireUser() {
  if (!supabase) throw new Error('云端尚未配置')
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('请先登录云备份账号')
  return user
}

export async function saveReminderSetting(enabled: boolean, time: string) {
  const user = await requireUser()
  const { error } = await supabase!
    .from('reminder_settings')
    .upsert(
      {
        user_id: user.id,
        enabled,
        at_time: time,
        tz: SHANGHAI_TZ,
      },
      { onConflict: 'user_id' },
    )
  if (error) throw new Error(error.message)
}

// 申请系统通知权限、建立浏览器推送订阅，并把订阅写到当前用户名下。
export async function subscribeAndSave(time: string) {
  const user = await requireUser()
  if (!pushSupported || !VAPID_PUBLIC_KEY) {
    throw new Error('当前浏览器或部署环境不支持后台推送')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('系统通知权限未开启')

  const registration = await readyRegistration()
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }

  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!p256dh || !auth) throw new Error('浏览器没有返回完整的推送密钥')

  const { error: subscriptionError } = await supabase!
    .from('push_subscriptions')
    .upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' },
    )
  if (subscriptionError) throw new Error(subscriptionError.message)

  await saveReminderSetting(true, time)
  setCloudPushActive(true)
}

// 关闭时先把云端总开关关掉；本机订阅清理失败不影响设置关闭。
export async function disableCloudReminder(time: string) {
  await saveReminderSetting(false, time)
  setCloudPushActive(false)
  try {
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (!subscription) return

    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', user.id)
          .eq('endpoint', subscription.endpoint)
      }
    }
    await subscription.unsubscribe()
  } catch {
    // 浏览器本地订阅已经失效或网络失败时，云端 enabled=false 仍会阻止推送。
  }
}

export interface PushStatus {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  hasSubscription: boolean
  cloudEnabled: boolean | null
  cloudTime: string | null
}

export async function readPushStatus(): Promise<PushStatus> {
  const permission: NotificationPermission | 'unsupported' = notificationsSupported
    ? Notification.permission
    : 'unsupported'

  if (!pushSupported || !supabase) {
    return {
      supported: false,
      permission,
      hasSubscription: false,
      cloudEnabled: null,
      cloudTime: null,
    }
  }

  let hasSubscription = false
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    hasSubscription = Boolean(await registration?.pushManager.getSubscription())
  } catch {
    hasSubscription = false
  }

  let cloudEnabled: boolean | null = null
  let cloudTime: string | null = null
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase
        .from('reminder_settings')
        .select('enabled, at_time')
        .eq('user_id', user.id)
        .maybeSingle()
      cloudEnabled = data?.enabled ?? false
      cloudTime = data?.at_time ?? null
    }
  } catch {
    // 表尚未创建或网络异常时，设置面板仍允许用户重试并显示具体错误。
  }

  const active = cloudEnabled === true && hasSubscription
  setCloudPushActive(active)

  return { supported: true, permission, hasSubscription, cloudEnabled, cloudTime }
}
