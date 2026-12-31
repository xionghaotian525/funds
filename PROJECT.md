# 记账 App 项目文档

> **本文档的目标**：任何人（包括未来换电脑后的你）只拿到「本仓库代码 + 本文件 + 一份 `.env.local`」，就能完整跑起来、构建、发版、维护。
> 如果发现文档与代码不一致，以代码为准，并回头修正本文档。

---

## 0. 快速开始（TL;DR）

```powershell
# 1. 克隆
git clone https://github.com/xionghaotian525/funds.git
cd funds\app

# 2. 安装依赖（必须 Node 18，见第 3 节）
npm install

# 3. 配置环境变量（可选，不配也能记账，只是云功能不可用）
copy .env.example .env.local
#    然后编辑 .env.local 填入真实值，清单见第 5 节

# 4. 开发运行
npm run dev          # http://localhost:5173

# 5. 生产构建
npm run build        # 产物在 app\dist
```

---

## 1. 项目背景

个人自用的本地优先记账应用。核心诉求是：

- **记账要快**：打开就能输入，不需要多层跳转；
- **数据归自己**：默认只存本机，不注册也能用；
- **像个 App**：装在手机上全屏打开，不是浏览器书签；
- **功能克制**：明确拒绝为了"完整"而堆砌低频功能。

当前形态：**Web 应用（PWA）+ Android 原生外壳（TWA）**，通过 HTTPS 站点分发。

---

## 2. 架构总览

很多人会误以为"没有后端"。实际上后端是有的，只是以 **BaaS（Supabase）** 形态托管，没有自己写服务器。

| 层 | 职责 | 运行位置 |
| --- | --- | --- |
| 界面 + 全部计算 | React 静态包；余额、统计、持仓都在前端算 | Trae 静态托管（CDN） |
| 本地数据 | 账本、流水、设置 | 用户手机浏览器 localStorage |
| 登录认证 | 邮箱 + 密码 | Supabase Auth |
| 云端备份 | 整包 JSON，每账号一行 | Supabase Postgres |
| 定时推送 | Edge Function + pg_cron | Supabase 云 |
| 安卓外壳 | TWA 壳，加载线上 URL | 用户手机 |

**关键设计：数据以本地为准。** 云端只做整包备份/恢复，不是实时同步。断网、Supabase 暂停、账号登不上，都**不影响记账**。

### 数据流向

```
手机上记账
   └→ 写入 localStorage（主存储，立即生效）
        └→ 用户登录 + 开启自动备份
             └→ 有改动时防抖 5 分钟，整包上传 Supabase
                  └→ 换设备/重装时手动恢复
```

---

## 3. 环境要求

| 项 | 版本 | 说明 |
| --- | --- | --- |
| **Node.js** | **18.19.x** | **必须 18**。`@supabase/supabase-js` 锁定在 `2.57.4`，升级到要求 Node ≥22 的版本会装不上/运行报错 |
| npm | 10.x | 随 Node 18 附带即可 |
| 浏览器 | Chrome / Edge 新版本 | 需支持 Service Worker、Web Push |
| JDK | 17 | **仅构建 APK 时需要** |
| Android SDK | platform-tools、android-34、build-tools 34.0.0 | **仅构建 APK 时需要** |
| Gradle | 8.11.1 | **仅构建 APK 时需要** |

> **只改前端功能的话，只需要 Node 18 和 npm**，不需要任何安卓工具链。

---

## 4. 目录结构

```
funds\
├─ PROJECT.md                   本文档
├─ .gitignore                   已排除密钥、依赖、构建产物
├─ app\                         前端工程（主要开发目录）
│  ├─ .env.example              环境变量模板（可提交）
│  ├─ .env.local                ★ 真实配置，不提交，需自己准备
│  ├─ package.json              依赖与脚本
│  ├─ vite.config.ts            Vite 配置
│  ├─ tailwind.config.js        样式配置
│  ├─ index.html                入口 HTML
│  ├─ public\                   原样发布到站点根目录
│  │  ├─ manifest.webmanifest   PWA 清单
│  │  ├─ sw.js                  Service Worker（离线 + 推送）
│  │  ├─ icons\                 应用图标
│  │  └─ .well-known\
│  │     └─ assetlinks.json     ★ TWA 数字资产链接，域名与签名指纹必须匹配
│  ├─ src\
│  │  ├─ App.tsx                布局、TabBar、提醒轮询
│  │  ├─ store.tsx              账本/账户/流水/分类 状态与持久化
│  │  ├─ cloud.tsx              云备份、自动备份、冲突裁决
│  │  ├─ push.ts                Web Push 订阅与提醒设置
│  │  ├─ supabase.ts            Supabase 客户端初始化
│  │  ├─ useBackLayer.ts        手机返回键逐层关闭浮层
│  │  ├─ types.ts               领域类型定义
│  │  ├─ data\                  纯逻辑（重点）
│  │  │  ├─ calc.ts             ★ 余额、持仓、统计、日期等全部算式
│  │  │  ├─ seed.ts             内置分类
│  │  │  └─ mock.ts             内置演示数据（仅用于识别旧演示账本）
│  │  ├─ pages\                 明细/统计/账户/我的/账户详情
│  │  └─ components\            记账弹层、操作单、各类管理面板
│  ├─ supabase\                 云端配置资产
│  │  ├─ backup.sql             备份表结构
│  │  ├─ push.sql               推送表 + RLS + pg_cron
│  │  └─ functions\send-reminders\index.ts   Edge Function
│  └─ dist\                     构建产物（不提交）
├─ android\
│  ├─ twa\                      TWA 安卓工程（手写 Gradle，非 Bubblewrap 生成）
│  │  ├─ app\src\main\AndroidManifest.xml
│  │  ├─ app\src\main\java\cn\traesite\funds\LauncherActivity.java
│  │  ├─ app\build.gradle
│  │  ├─ build.gradle / settings.gradle / gradle.properties
│  │  ├─ keystore.jks           ★ 签名密钥，不提交，必须单独备份
│  │  ├─ keystore-password.txt  ★ 密钥密码，不提交，必须单独备份
│  │  └─ local.properties       本机 SDK 路径，不提交，换机需重建
│  └─ apk\                      安装包产物（不提交）
└─ design\                      交互原型与设计素材
```

**★ 标记的文件不在 GitHub 上**，换电脑必须自行带过去，详见第 15 节。

---

## 5. 环境变量

文件位置：`app/.env.local`（从 `app/.env.example` 复制后填写）。

| 变量 | 是否公开 | 作用 | 从哪获取 |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | 公开 | Supabase 项目地址 | 控制台 → Project Settings → API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | 公开 | 前端访问密钥，受 RLS 保护 | 同上（用 anon / publishable，**不要 service_role**） |
| `VITE_VAPID_PUBLIC_KEY` | 公开 | 前端订阅推送用 | 自己生成，见下 |
| `VAPID_PUBLIC_KEY` | 公开 | Edge Function 签名用 | 与上面同一个值 |
| `VAPID_PRIVATE_KEY` | **机密** | 推送签名私钥 | 自己生成 |
| `VAPID_SUBJECT` | 公开 | VAPID 联系邮箱 | `mailto:你的邮箱` |
| `CRON_SECRET` | **机密** | Edge Function 与 pg_cron 的共享密钥 | 自己随便生成一串长随机字符 |

### 生成 VAPID 密钥

```powershell
npx web-push generate-vapid-keys
```

### 重要约束

- **带 `VITE_` 前缀的变量会被打包进浏览器**，任何人都能看到，只能放公开信息。
- `VAPID_PRIVATE_KEY` 和 `CRON_SECRET` **绝不能加 `VITE_` 前缀**，它们只在本机用于部署 Edge Function，不会进入前端包。
- 不配 `.env.local` 也能正常运行，只是「云备份」和「后台推送」不可用。

---

## 6. 从零跑起来

### 6.1 已克隆仓库

```powershell
cd funds\app
npm install
copy .env.example .env.local   # 可选
npm run dev
```

### 6.2 可用脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器，默认 `http://localhost:5173` |
| `npm run build` | 类型检查 + 生产构建，产物 `dist\` |
| `npm run lint` | ESLint 检查 |
| `npm run preview` | 本地预览构建产物 |

### 6.3 质量基线

当前状态：`tsc` **0 错误**，ESLint **0 error / 8 warning**。

那 8 条 warning 都是历史遗留且无害：7 条是 `react-refresh` 提示"同一文件里组件和常量混合导出"，1 条是 `AccDetail` 的 `useMemo` 依赖提示（实际只用 `acc.id`，已在依赖数组里）。
**新增代码不应该让 warning 数量上升。**

---

## 7. 云端配置（Supabase）

只有要用云备份和推送时才需要。全部在 Supabase 控制台 + SQL Editor 完成。

### 7.1 建表

按顺序在 SQL Editor 执行：

1. `app/supabase/backup.sql` —— 备份表与 RLS
2. `app/supabase/push.sql` —— 推送订阅表、提醒设置表、RLS、pg_cron 任务

### 7.2 登录方式

使用**邮箱 + 密码**注册/登录（已移除邮件链接登录，避免触发限流）。

- Authentication → Sign In / Providers → 确认 Email 已开启
- 如果不想让用户收确认邮件，关闭 **Confirm email**
- 把线上站点加入 **Site URL / Redirect URLs**：`https://37svchm3qj8qn3o4lrz.traesite.cn`

### 7.3 部署 Edge Function

```powershell
cd funds\app
npx supabase functions deploy send-reminders --project-ref <你的项目ref>
```

需要的服务端环境变量（在 Supabase 控制台设置，不是本机 `.env.local`）：
`VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY`、`VAPID_SUBJECT`、`CRON_SECRET`

### 7.4 定时任务

`push.sql` 通过 pg_cron 调用 Edge Function，密钥从 Vault 的 `push_cron_secret` 读取。

验证是否生效：

```sql
select jobname, schedule, active from cron.job where jobname = 'send-ledger-reminders';
```

若 `active` 为 `false`，后台推送不会工作。

---

## 8. 构建与发布

### 8.1 前端（绝大多数改动只需要这一步）

```powershell
cd funds\app
npm run build
```

产物在 `app\dist\`，通过 Trae 部署工具发布到固定站点：

```
https://37svchm3qj8qn3o4lrz.traesite.cn
```

**站点 ID**：`37svchm3qj8qn3o4lrz`
重新部署时复用该站点，URL 不变，用户的 TWA 和 PWA 无需重装。

发布目录需包含 `dist` 全部内容，**并确保 `.well-known\assetlinks.json` 一并上传**（Trae 托管支持点目录，已验证可访问）。

### 8.2 安卓安装包（仅在改图标、应用名、包名时才需要）

TWA 加载的是线上 URL，所以**改前端功能不需要重新打包 APK**，用户重开应用即可拿到新版本。

构建前需要 `android\twa\local.properties` 指向本机 SDK（该文件被 `.gitignore` 排除，换电脑必须重建）：

```properties
sdk.dir=C\:\\Users\\jiuqi\\.local\\share\\android-toolchain\\sdk
```

> Windows 路径需转义：反斜杠写成 `\\`，盘符后的冒号写成 `\:`。新电脑如果工具链装在别处，把路径换成实际位置即可。

构建命令：

```powershell
$env:JAVA_HOME = 'C:\Users\jiuqi\.local\share\android-toolchain\jdk-17'
$env:ANDROID_HOME = 'C:\Users\jiuqi\.local\share\android-toolchain\sdk'
$pw = (Get-Content 'C:\funds\android\twa\keystore-password.txt' -Raw).Trim()
$env:TWA_STORE_PASSWORD = $pw
$env:TWA_KEY_PASSWORD = $pw
& 'C:\Users\jiuqi\.local\share\android-toolchain\gradle-8.11.1\bin\gradle.bat' -p 'C:\funds\android\twa' assembleRelease
```

产物：`android\twa\app\build\outputs\apk\release\app-release.apk`
复制到 `android\apk\` 并按版本改名（历史版本放 `android\apk\archive\`）。

---

## 9. 安卓 TWA 与签名（重要）

| 项 | 值 |
| --- | --- |
| 包名 | `cn.traesite.funds` |
| 加载地址 | `https://37svchm3qj8qn3o4lrz.traesite.cn/` |
| 回退策略 | `webview`（设备不支持 Custom Tabs 时用 WebView） |
| androidbrowserhelper | **2.8.0** |
| AGP | 8.9.1 |
| Gradle | 8.11.1 |
| compileSdk | 36 |
| targetSdk | 35 |
| minSdk | 24 |
| 签名密钥 | `android\twa\keystore.jks`，别名 `funds` |
| 密钥密码 | `android\twa\keystore-password.txt` |
| SHA-256 指纹 | `27:8D:EC:6B:9B:1C:49:E4:F7:61:5D:49:1F:EC:EB:19:1F:5D:27:10:5F:91:5A:23:0D:62:60:4D:68:1D:E5:30` |

上述指纹必须与 `app/public/.well-known/assetlinks.json` 中的值一致，否则 TWA 会退回带地址栏的浏览器界面。

### 必须遵守的三条

1. **永远使用同一个 keystore**。换密钥 = 变成另一个应用，无法覆盖升级，只能卸载重装（而卸载会丢手机本地数据）。
2. **包名不能改**。改了同样是另一个应用。
3. **改域名必须同步三个地方**：TWA 的 `launch_url`、`assetlinks.json`、重新构建 APK。且**换域名会导致新域名读不到旧域名的 localStorage，账目会"看起来消失"**，必须先云备份再恢复。

### 历史坑（别再踩）

- `androidbrowserhelper` **2.5.0 不支持 Android 15**，表现为启动白屏。升级到 2.8.0 才解决。
- 主题必须用 **AppCompat** 主题，用系统 `android:Theme.Material.Light.NoActionBar` 会白屏。
- `AndroidManifest.xml` 必须声明 `com.google.androidbrowserhelper.trusted.WebViewFallbackActivity`，否则白屏。

---

## 10. 数据模型与业务规则

### 10.1 localStorage 键

| 键 | 内容 |
| --- | --- |
| `funds.ledger.meta.v2` | 账本列表、当前账本、全局设置 |
| `funds.book.<id>.v2` | 单本账的账户、流水、分类 |
| `funds.cloud.prefs.v1` | 自动备份开关（**默认关闭**） |
| `funds.cloud.sync.v1` | 云同步基准：userId / lastCloudAt / lastHash |
| `funds.push.device.v1` | 本机推送订阅状态 |
| `funds.quotes.v1` | 行情缓存 |

多账本按 key 隔离，切换账本只换 key，单本数据不会互相污染。

### 10.2 核心规则（改代码前必须理解）

**余额不存冗余值**，全部由「期初 + 流水」实时计算，算式集中在 `src/data/calc.ts`。

| 规则 | 说明 |
| --- | --- |
| 现金账户 | 支出 `-amount`，收入 `+amount` |
| 信贷账户 | **方向相反**：支出使欠款 `+amount`，收入/还款使欠款 `-amount` |
| 转账 | 转出方减、转入方加；转入信贷账户视为还款冲减欠款 |
| 余额校准（`adjust`） | 记录值就是余额差，**不按信贷方向翻转**；**不计入收支统计** |
| 股票交易（`trade`） | 买入 `-(成交额+手续费)`，卖出 `+(成交额-手续费)`；**不计入收支统计** |
| 收支统计 | 只统计 `income` / `expense`，`adjust` / `trade` / `transfer` 天然排除 |
| 持仓成本 | 买入加权摊薄且含手续费；卖出按比例结转；清仓后成本归零 |
| T+1 | 当日买入的股数当日不可卖（`可用 = 持仓 - 当日买入`） |
| 无行情时 | 按成本价兜底，避免离线时市值显示 0 |
| 净资产 | `现金 + (股票现金 + 持仓市值) - 负债` |

### 10.3 字段不可变约束

- **账户类型创建后不可修改**（改了会让历史流水口径错乱）。UI 已禁用，保存逻辑也强制沿用原类型，属双保险。
- **账户期初金额创建后不可修改**。需要调整请用「校准」，会生成独立记录且不污染收支统计。
- 新增账户时，类型按所属分组预选（现金组新增 → 现金账户）。

---

## 11. 关键实现说明

### 11.1 自动备份（`src/cloud.tsx`）

- 默认**关闭**，开关存 `funds.cloud.prefs.v1`
- 用内容哈希（FNV-1a）判断是否真有改动，避免误报
- 防抖 `5 分钟`；页面切到后台（`visibilitychange → hidden`）时补传
- 上传前比对云端 `updated_at` 与 `lastCloudAt`，发现别的设备写过则暂停并让用户裁决「以哪边为准」
- 每账号仅一行（`upsert onConflict: 'user_id'`），**没有历史版本**

### 11.2 登录态（`src/cloud.tsx`）

不依赖 `onAuthStateChange` 回调——该回调在 TWA 环境可能不送达，曾导致"登录了却显示未登录、退出无效"。

正确做法：统一走 `applySession()` 入口；登录/注册直接用返回值写状态；退出用 `signOut({ scope: 'local' })` 并主动清状态。

### 11.3 手机返回键（`src/useBackLayer.ts`）

基于 `history.pushState` + `popstate` 的模块级栈，实现逐层关闭浮层而非退出应用。

**新增全屏或底部浮层时必须调用 `useBackLayer(open, onClose)`**，否则按返回键会直接退出应用。

### 11.4 安全区（Android 15 强制 edge-to-edge 后必须适配）

- 主页面区：`App.tsx` 有 `h-[env(safe-area-inset-top)]` 占位
- **全屏浮层**：容器加 `pt-[env(safe-area-inset-top)]`
- **底部弹层**：`pb-[calc(env(safe-area-inset-bottom)+Npx)]`
- TabBar：已用 safe-area bottom

**新增浮层必须同步补，否则会被状态栏或手势条遮挡。**

### 11.5 金额隐藏

开关必须同时覆盖三处，缺一处就是隐私泄漏：

1. 顶部汇总
2. 每日「收/支」汇总
3. **流水明细行**（`RecordRow` 接收 `hidden` prop）

### 11.6 提醒

- 前台：`App.tsx` 每 30 秒轮询，命中设定时间且当天未提醒过就发系统通知
- 后台：依赖 Supabase Edge Function + pg_cron
- `sw.js` 中，应用已在前台可见时不重复弹通知

---

## 12. 常见问题

### 12.1 `git push` 报 `Failed to connect to github.com port 443`

系统代理开着但 **Git 默认不走系统代理**。只给 GitHub 配代理：

```powershell
git config --global http.https://github.com.proxy http://127.0.0.1:7890
```

端口按你实际代理软件调整。想临时绕开：`git -c http.https://github.com.proxy= push`

### 12.2 手机上云备份提示「无法连接云端」

家庭宽带访问 `*.supabase.co`（Cloudflare 节点）可能不通。**切移动数据即可**。这不是代码缺陷，电脑端同一网络通常正常，无法本地复现。

### 12.3 `git commit` 报 `Please tell me who you are`

没配身份：

```powershell
git config user.name "你的名字"
git config user.email "你的邮箱或GitHub noreply邮箱"
```

### 12.4 云功能全部失效，Supabase 控制台提示项目已暂停

Supabase 免费项目 **7 天不活跃会自动暂停**。登进控制台点恢复即可。

### 12.5 首次初始化出现演示数据

历史上曾错误预置演示数据，现已改为新设备默认「现金账户 0 + 分类、无流水」。
已有账本只有在「账户和流水与内置 demo 完全一致且未被修改」时才会被自动重置，任何新增/修改都会保留。

### 12.6 前端改完，手机上没变化

前端在 TWA 里加载的是**线上 URL**。必须：`npm run build` → 部署到站点 → 手机上把 App 从后台**彻底划掉**再打开。
只改代码不部署，手机看不到任何变化。

---

## 13. 版本记录

### 安装包

| 版本 | versionCode | 结果 | 说明 |
| --- | --- | --- | --- |
| 1.0 | 1 | 白屏 | 缺少 WebView 回退组件声明 |
| 1.1 | 2 | 白屏 | 补回退组件，但主题仍是系统 Material |
| 1.2 | 3 | 白屏 | 改 AppCompat 主题，库版本仍为 2.5.0 |
| 1.3 | 4 | 白屏 | 加入诊断屏，确认 Android 15 + Chrome 正常 |
| 1.4 | 5 | **正常** | 库升级 2.8.0、compileSdk 36、targetSdk 35、minSdk 24 |

根因结论：**androidbrowserhelper 2.5.0 不支持 Android 15**，与配置无关。

### 前端

| 时间 | 内容 |
| --- | --- |
| 2026-12-30 | 接入 Supabase 云备份、自动备份与冲突裁决 |
| 2026-12-30 | PWA 第一层：manifest、图标、Service Worker |
| 2026-12-30 | 移除手机壳与演示数据，手机端全屏 |
| 2026-12-30 | 状态栏与手势条安全区适配 |
| 2026-12-30 | 修复首次记账默认月初、转账页重叠、返回键退出、前台提醒被抑制 |
| 2026-12-31 | 修复云备份登录态不生效（登录/退出直接用返回值写状态） |
| 2026-12-31 | 账户类型创建后不可修改；信贷分组「＋新增」预选信贷账户而非现金 |
| 2026-12-31 | 全量回归：核心算法 78 项断言全通过；修复「金额隐藏」未覆盖明细与每日汇总的隐私漏洞 |
| 2026-12-31 | 代码迁入 GitHub 仓库；补充本完整交接文档与 `.env.example` |

---

## 14. 已知限制与明确不做

### 限制

1. **数据与设备绑定**：存在 Chrome 对该域名的站点存储中。卸载 App 不丢，但清站点数据、卸载 Chrome、恢复出厂、换机都会丢。
2. **需要主动开备份**：自动备份默认关闭，不开则云端一直为空。
3. **云端只有最新一份**：无历史版本，无法回滚到更早状态。
4. **后台推送依赖服务端**：App 关闭后页面内定时器不运行，只能靠 Web Push（需 cron 生效）。
5. **时区固定** `Asia/Shanghai`。

### 明确不做

- 预算管理
- CSV 批量导入（仅支持单向导出）
- 账本排序等锦上添花功能
- iOS 原生打包（iPhone 可用 Safari「添加到主屏幕」，但数据与安卓不互通）
- 读取手机系统通知自动记账（需原生通知监听权限，当前 TWA 架构无法承载）

### 技术债

- `addRecord` / `addAccount` 用 `Date.now()` 作 id，同一毫秒连写会撞。手动记账不可能触发，**将来做批量导入前必须换成 UUID 或自增**。
- 信用卡退款当前记为 `income`，会使当月收入虚增。严格口径应冲减原支出，属产品决策未定项。

---

## 15. 交接清单（换电脑 / 离职前必读）

### 不在 GitHub 上、必须自行带走

| 文件 | 丢了会怎样 |
| --- | --- |
| `android/twa/keystore.jks` | **永久无法发布可覆盖升级的 APK** |
| `android/twa/keystore-password.txt` | 同上（打不开密钥） |
| `app/.env.local` | 云备份配置、推送私钥、CRON 密钥全丢 |

这三个加起来不到 4 KB。建议放密码管理器 + 私有网盘各一份，**不要放公开仓库**（这正是它们被 `.gitignore` 排除的原因）。

### 新电脑恢复步骤

1. 装 **Node 18.19**（不要装 20/22）
2. `git clone` 仓库
3. `cd app && npm install`
4. 从备份恢复 `.env.local` 到 `app/`
5. `npm run dev` 验证；`npm run build` 验证构建
6. 只有需要发 APK 时，才恢复 `keystore.jks` + `keystore-password.txt`，并按第 8.2 节重装 JDK 17 / Android SDK / Gradle 8.11.1

### 不依赖本机、无需迁移

- **网站服务**：Trae 静态托管，与你的电脑无关，账号在就一直在
- **代码**：GitHub
- **云端数据**：Supabase 账号
- **手机上的账目**：在手机本地，换电脑完全不影响
