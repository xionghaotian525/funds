# 记账 App 项目文档

## 1. 项目背景

一个给自己用的本地优先记账应用。目标不是做一个功能大而全的记账软件，而是：

- 记一笔要快，打开就能输入，不需要多层跳转；
- 数据属于自己，默认只存在本机，不强制注册；
- 能装在手机上，像正常 App 一样打开，不是浏览器书签；
- 功能克制，明确拒绝为了"完整"而堆砌预算、CSV 导入等低频功能。

当前形态：Web 应用（PWA）+ Android 原生外壳（TWA），通过 HTTPS 站点分发。

## 2. 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite 5 |
| 样式 | Tailwind CSS v3 |
| 本地存储 | localStorage（本地优先，无后端依赖） |
| 云端 | Supabase（仅整包备份/恢复 + 定时推送） |
| 离线 | Service Worker 缓存外壳 |
| 安卓外壳 | Trusted Web Activity（androidbrowserhelper 2.8.0） |
| 构建 | Node 18 / JDK 17 / Gradle 8.11.1 / AGP 8.9.1 / compileSdk 36 |

### 环境约束

- Node 固定 18.19，`@supabase/supabase-js` 固定 `2.57.4`，不要升级到要求 Node ≥22 的版本。
- 安卓构建：`minSdk 24`、`targetSdk 35`、`compileSdk 36`。
- 机器无 Python，脚本一律用 Node。

## 3. 目录结构

```
c:\funds
├─ app\                     前端工程
│  ├─ src\
│  │  ├─ pages\             账本 / 统计 / 账户 / 我的 / 账户明细
│  │  ├─ components\        记账弹层、操作单、各类管理面板
│  │  ├─ store.tsx          账本、账户、流水、分类的状态与持久化
│  │  ├─ cloud.tsx          云备份、自动备份、冲突处理
│  │  ├─ push.ts            Web Push 订阅与提醒设置同步
│  │  ├─ useBackLayer.ts    手机返回键逐层关闭浮层
│  │  └─ data\              计算、分类、行情等纯逻辑
│  ├─ public\               图标、manifest、Service Worker、assetlinks
│  └─ supabase\             备份表 SQL、推送表 SQL、Edge Function
└─ android\
   ├─ twa\                  TWA 安卓工程（含签名密钥）
   └─ apk\                  构建产物
      ├─ jizhang-v1.4.apk   当前可用安装包
      └─ archive\           历史版本
```

## 4. 数据模型

### 本地存储键

| 键 | 内容 |
| --- | --- |
| `funds.ledger.meta.v2` | 账本列表、当前账本、全局设置 |
| `funds.book.<id>.v2` | 单本账的账户、流水、分类 |
| `funds.cloud.prefs.v1` | 自动备份开关（默认关闭） |
| `funds.cloud.sync.v1` | 云同步基准（上次时间、内容指纹、账号） |
| `funds.push.device.v1` | 当前设备推送订阅状态 |

### 核心规则

- 账户余额、统计均由流水实时计算，不存冗余余额。
- 余额校准生成独立记录，**不计入收支统计**。
- 多账本之间数据完全隔离，设置项全局共享。
- 内容指纹（FNV-1a）用于判断是否真的有改动，避免误报"待备份"。

## 5. 功能清单（已完成）

**记账**
- 支出 / 收入 / 转账三类，自绘数字键盘
- 分类、账户选择，账户切换与记忆上次选择
- 日期可前后调整，不允许选未来
- 点击流水可编辑、删除

**账户**
- 现金 / 信贷 / 股票三类账户
- 股票账户支持持仓、买卖、成本与市值
- 行情数字红涨绿跌闪烁
- 账户明细、余额校准

**统计与账本**
- 月度收支统计与分类占比
- 多账本切换、新建、重命名、删除
- 金额隐藏开关

**云端**
- Supabase 邮箱 + 密码登录
- 手动整包备份 / 恢复（恢复前校验并二次确认）
- 自动备份（防抖 5 分钟，检测到其他设备写入时暂停并让用户裁决）

**手机端**
- PWA 可安装、离线可用
- TWA 原生外壳，全屏无地址栏
- 状态栏与手势条安全区适配
- 返回键逐层关闭浮层，不直接退出

**提醒**
- 页面内定时提醒（前台生效）
- Web Push 后台推送（需服务端定时任务配合）

## 6. 发布流程

### 前端（绝大多数改动只需这一步）

```powershell
cd c:\funds\app
npm.cmd run build
```

构建后通过 Trae 部署工具发布到固定站点，网址保持不变：

```text
https://37svchm3qj8qn3o4lrz.traesite.cn
```

发布目录需包含 `dist` 全部内容，并确保 `.well-known` 目录一并上传。

### 安卓安装包（仅改图标、应用名、包名时）

```powershell
$env:JAVA_HOME = 'C:\Users\jiuqi\.local\share\android-toolchain\jdk-17'
$env:ANDROID_HOME = 'C:\Users\jiuqi\.local\share\android-toolchain\sdk'
$pw = (Get-Content 'C:\funds\android\twa\keystore-password.txt' -Raw).Trim()
$env:TWA_STORE_PASSWORD = $pw
$env:TWA_KEY_PASSWORD = $pw
& 'C:\Users\jiuqi\.local\share\android-toolchain\gradle-8.11.1\bin\gradle.bat' -p 'C:\funds\android\twa' assembleRelease
```

产物在 `android\twa\app\build\outputs\apk\release\app-release.apk`，复制到 `android\apk\` 并改名。

**签名密钥**：`android\twa\keystore.jks`，别名 `funds`，密码在 `keystore-password.txt`。
这两个文件必须长期保留，丢失后已安装的应用将无法覆盖升级。

**安装包指纹**（写在 `app/public/.well-known/assetlinks.json`）：
`27:8D:EC:6B:9B:1C:49:E4:F7:61:5D:49:1F:EC:EB:19:1F:5D:27:10:5F:91:5A:23:0D:62:60:4D:68:1D:E5:30`

## 7. 版本记录

### 安装包

| 版本 | versionCode | 结果 | 说明 |
| --- | --- | --- | --- |
| 1.0 | 1 | 白屏 | 缺少 WebView 回退组件声明 |
| 1.1 | 2 | 白屏 | 补回退组件，但主题仍是系统 Material |
| 1.2 | 3 | 白屏 | 改 AppCompat 主题，库版本仍为 2.5.0 |
| 1.3 | 4 | 白屏 | 加入诊断屏，确认 Android 15 + Chrome 正常 |
| 1.4 | 5 | 正常 | 库升级 2.8.0、compileSdk 36、targetSdk 35、minSdk 24 |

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
| 2026-12-31 | 全量回归测试：核心算法 78 项断言全通过，并修复「金额隐藏」未覆盖明细与每日汇总的隐私漏洞 |

## 8. 开发路线

**已完成**：记账、账户、股票、统计、多账本、云备份、自动备份、PWA、TWA、推送骨架、返回键、安全区。

**待做**
- 服务端定时推送的端到端验证（依赖 Supabase Cron 与 Vault 密钥配置）

**已明确不做**
- 预算管理
- CSV 批量导入
- 账本排序等锦上添花功能
- 备份提醒提示（用户选择自行管理）

## 9. 已知限制

1. **数据与设备绑定**：数据存在 Chrome 对该域名的站点存储中。卸载 App 不丢数据，但清除浏览器站点数据、卸载 Chrome、恢复出厂、换机都会丢。
2. **需要主动备份**：自动备份默认关闭，未开启时云端一直为空。
3. **家庭 WiFi 无法访问 Supabase**：`*.supabase.co` 走 Cloudflare 节点，该网络不通，需切移动数据或改 DNS。
4. **后台提醒依赖服务端**：App 关闭后页面内的定时器不会运行，只能靠 Web Push。
5. **Supabase 免费项目 7 天不活跃会暂停**，暂停期间推送与备份均不可用。
6. **时区固定** `Asia/Shanghai`。

## 10. 需求评估：读取系统通知自动记账

**结论：技术上可行，但不建议在当前架构上做。**

### 需要的能力

Android 读取通知必须使用 `NotificationListenerService`，这要求：

- 原生代码实现，并声明 `BIND_NOTIFICATION_LISTENER_SERVICE` 权限；
- 用户在系统设置里手动授予「通知使用权」，属于敏感权限；
- 原生层把解析结果交给网页层。

当前 TWA 架构**无法承载**，因为 TWA 只是把网页显示在 Chrome 里，不允许注入原生能力。必须改成 WebView 壳或纯原生应用。

### 难点

| 难点 | 说明 |
| --- | --- |
| 通知文本不结构化 | 只能拿到「微信支付-12.50」这类文本，需要逐家规则匹配 |
| 规则易失效 | 微信、支付宝更新文案后解析立即失效 |
| 误判成本高 | 把非消费通知识别成账目，会污染账本 |
| 分类困难 | 只能拿到商户名，自动归类准确率有限 |
| 能耗与合规 | 常驻监听通知，系统可能限制后台 |

### 若坚持要做，建议的最小路径

1. 只做「待记账列表」，不自动入账（避免污染数据）；
2. 只解析明确的支付类通知，其余忽略；
3. 用户逐条确认后才写入账本；
4. 先做原生 WebView 壳，再逐步补规则。

投入产出比偏低，建议优先级放在核心记账体验上。
