// Supabase Edge Function：每分钟由 pg_cron 调用一次。
// 只读取 reminder_settings / push_subscriptions，不接触账目数据。
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'

interface WebPushSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

interface WebPushModule {
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void
  sendNotification(subscription: WebPushSubscription, payload: string): Promise<unknown>
}

// web-push 未附带 Deno 可直接识别的类型声明，这里只声明函数实际用到的最小接口。
const webpush = (await import('npm:web-push@3.6.7')).default as unknown as WebPushModule

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

// 服务器统一按北京时间判断提醒时间，避免用户设备时区变化导致重复/错位。
function shanghaiNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())

  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  let hour = Number(get('hour'))
  // 部分运行时在午夜返回 24
  if (hour === 24) hour = 0

  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hhmm: `${String(hour).padStart(2, '0')}:${get('minute')}`,
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405)

  const expectedSecret = Deno.env.get('CRON_SECRET')
  const providedSecret = req.headers.get('x-cron-secret')
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return json({ ok: false, error: 'Unauthorized' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:reminder@example.com'

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ ok: false, error: 'Missing Supabase server environment' }, 500)
  }
  if (!vapidPublicKey || !vapidPrivateKey) {
    return json({ ok: false, error: 'Missing VAPID environment' }, 500)
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { date, hhmm } = shanghaiNow()

  const { data: settings, error: settingsError } = await admin
    .from('reminder_settings')
    .select('user_id, at_time, last_sent_on')
    .eq('enabled', true)
    .eq('at_time', hhmm)

  if (settingsError) {
    return json({ ok: false, error: settingsError.message }, 500)
  }

  // last_sent_on 是当天幂等闸：cron 重复触发或函数重试时不重复推送。
  const dueUsers = (settings ?? []).filter((row) => row.last_sent_on !== date)
  if (dueUsers.length === 0) {
    return json({ ok: true, date, time: hhmm, users: 0, sent: 0, failed: 0, removed: 0 })
  }

  const userIds = dueUsers.map((row) => row.user_id)
  const { data: subscriptions, error: subscriptionsError } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', userIds)

  if (subscriptionsError) {
    return json({ ok: false, error: subscriptionsError.message }, 500)
  }

  const payload = JSON.stringify({
    title: '该记账了',
    body: '花 10 秒记一笔吧',
    url: '/',
    tag: 'ledger-daily-reminder',
  })

  let sent = 0
  let failed = 0
  let removed = 0

  const userResults = await Promise.all(
    dueUsers.map(async (setting) => {
      const devices = (subscriptions ?? []).filter((sub) => sub.user_id === setting.user_id)

      await Promise.all(
        devices.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              payload,
            )
            sent += 1
          } catch (error) {
            const statusCode =
              typeof error === 'object' && error !== null && 'statusCode' in error
                ? Number((error as { statusCode?: unknown }).statusCode)
                : 0

            // 404/410 表示浏览器推送订阅已经失效，顺手清理，避免每次重试。
            if (statusCode === 404 || statusCode === 410) {
              const { error: deleteError } = await admin
                .from('push_subscriptions')
                .delete()
                .eq('id', sub.id)
              if (!deleteError) removed += 1
            } else {
              failed += 1
            }
          }
        }),
      )

      const { error: updateError } = await admin
        .from('reminder_settings')
        .update({ last_sent_on: date })
        .eq('user_id', setting.user_id)

      return {
        user_id: setting.user_id,
        devices: devices.length,
        marked: !updateError,
      }
    }),
  )

  return json({
    ok: failed === 0,
    date,
    time: hhmm,
    users: dueUsers.length,
    sent,
    failed,
    removed,
    userResults,
  })
})
