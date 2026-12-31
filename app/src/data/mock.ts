import type { Account, Transaction } from '../types'

// ---------- 账户（每个账户自带配色，新建账户时可自定义） ----------
export const accounts: Account[] = [
  { id: 'a1', name: '花呗', type: 'credit', init: 0, color: '#7FC4E8' },
  { id: 'a2', name: '民生银行储蓄卡', type: 'cash', init: 40000, color: '#2ED9A0' },
  { id: 'a3', name: '农业银行储蓄卡', type: 'cash', init: 30000, color: '#2ED9A0' },
  { id: 'a4', name: '美团月付', type: 'credit', init: 500, color: '#F5BE3D' },
  { id: 'a5', name: '招商银行信用卡', type: 'credit', init: 3400, color: '#E8452C' },
  { id: 'a6', name: '国信证券', type: 'stock', init: 2000, color: '#E8452C' },
]

// ---------- 股票持仓不再预置，持仓完全由「买入/卖出」交易派生 ----------

// ---------- 完整分类清单（与原型一致） ----------
export const EXP_CATS = [
  '交通出行', '餐饮美食', '日用购物', '房租水电', '通讯网络',
  '服饰鞋包', '美妆个护', '休闲娱乐', '医疗健康', '其他支出',
]

export const INC_CATS = [
  '工资收入', '公积金', '退款', '其他收入', '红包', '理财收益', '兼职收入', '报销',
]

// 历史月份键（用于月份切换 / 柱状图）
export const THIS_MONTH = '2026-12'

// ---------- 流水 ----------
export const transactions: Transaction[] = [
  // 本月（2026-12）
  { id: 1, type: 'expense', amount: 5.0, cat: '交通出行', acc: 'a1', note: '地铁', date: '2026-12-28', time: '08:51' },
  { id: 2, type: 'expense', amount: 1.88, cat: '交通出行', acc: 'a2', note: '共享单车', date: '2026-12-28', time: '09:02' },
  { id: 3, type: 'expense', amount: 5.0, cat: '交通出行', acc: 'a1', note: '地铁', date: '2026-12-27', time: '08:49' },
  { id: 4, type: 'expense', amount: 25.49, cat: '餐饮美食', acc: 'a4', note: '午饭海底捞下饭菜', date: '2026-12-27', time: '11:20' },
  { id: 5, type: 'expense', amount: 200.0, cat: '通讯网络', acc: 'a2', note: '中国移动套餐费', date: '2026-12-27', time: '14:49' },
  { id: 6, type: 'income', amount: 5000.0, cat: '工资收入', acc: 'a3', note: '工资', date: '2026-12-27', time: '10:05' },
  { id: 7, type: 'transfer', amount: 2400.0, cat: '', acc: 'a3', toAcc: 'a5', note: '信用卡还款', date: '2026-12-26', time: '11:20' },
  { id: 8, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-12-26', time: '10:00' },
  { id: 9, type: 'expense', amount: 32.0, cat: '餐饮美食', acc: 'a1', note: '咖啡', date: '2026-12-25', time: '15:30' },
  { id: 10, type: 'expense', amount: 8.0, cat: '餐饮美食', acc: 'a1', note: '早餐', date: '2026-12-25', time: '07:50' },
  { id: 11, type: 'expense', amount: 460.0, cat: '日用购物', acc: 'a2', note: '日用品', date: '2026-12-24', time: '19:10' },

  // 历史月份（用于月份切换与柱状图对比）
  { id: 101, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-07-05', time: '10:00' },
  { id: 102, type: 'expense', amount: 320.0, cat: '餐饮美食', acc: 'a1', note: '朋友聚餐', date: '2026-07-08', time: '19:30' },
  { id: 103, type: 'expense', amount: 280.0, cat: '餐饮美食', acc: 'a1', note: '日常吃饭', date: '2026-07-15', time: '12:20' },
  { id: 104, type: 'expense', amount: 200.0, cat: '餐饮美食', acc: 'a1', note: '外卖', date: '2026-07-22', time: '18:40' },
  { id: 105, type: 'expense', amount: 300.0, cat: '交通出行', acc: 'a1', note: '通勤', date: '2026-07-25', time: '08:30' },
  { id: 106, type: 'expense', amount: 500.0, cat: '日用购物', acc: 'a2', note: '超市采购', date: '2026-07-18', time: '16:10' },
  { id: 107, type: 'expense', amount: 200.0, cat: '通讯网络', acc: 'a2', note: '话费', date: '2026-07-10', time: '09:15' },
  { id: 108, type: 'expense', amount: 120.0, cat: '休闲娱乐', acc: 'a4', note: '电影票', date: '2026-07-28', time: '20:00' },

  { id: 201, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-08-05', time: '10:00' },
  { id: 202, type: 'expense', amount: 350.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-08-10', time: '12:00' },
  { id: 203, type: 'expense', amount: 300.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-08-18', time: '19:00' },
  { id: 204, type: 'expense', amount: 250.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-08-26', time: '18:30' },
  { id: 205, type: 'expense', amount: 260.0, cat: '交通出行', acc: 'a1', note: '通勤', date: '2026-08-20', time: '08:40' },
  { id: 206, type: 'expense', amount: 300.0, cat: '日用购物', acc: 'a2', note: '日用品', date: '2026-08-12', time: '15:20' },
  { id: 207, type: 'expense', amount: 200.0, cat: '通讯网络', acc: 'a2', note: '话费', date: '2026-08-10', time: '09:10' },

  { id: 301, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-09-05', time: '10:00' },
  { id: 302, type: 'expense', amount: 400.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-09-06', time: '12:10' },
  { id: 303, type: 'expense', amount: 380.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-09-14', time: '19:20' },
  { id: 304, type: 'expense', amount: 320.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-09-24', time: '18:50' },
  { id: 305, type: 'expense', amount: 380.0, cat: '交通出行', acc: 'a1', note: '通勤', date: '2026-09-15', time: '08:20' },
  { id: 306, type: 'expense', amount: 800.0, cat: '日用购物', acc: 'a2', note: '家电', date: '2026-09-20', time: '14:30' },
  { id: 307, type: 'expense', amount: 500.0, cat: '服饰鞋包', acc: 'a2', note: '秋装', date: '2026-09-28', time: '16:00' },
  { id: 308, type: 'expense', amount: 230.0, cat: '医疗健康', acc: 'a2', note: '体检', date: '2026-09-22', time: '09:40' },

  { id: 401, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-10-05', time: '10:00' },
  { id: 402, type: 'expense', amount: 200.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-10-12', time: '12:30' },
  { id: 403, type: 'expense', amount: 180.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-10-20', time: '18:40' },
  { id: 404, type: 'expense', amount: 100.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-10-28', time: '12:10' },
  { id: 405, type: 'expense', amount: 180.0, cat: '交通出行', acc: 'a1', note: '通勤', date: '2026-10-15', time: '08:50' },
  { id: 406, type: 'expense', amount: 120.0, cat: '通讯网络', acc: 'a2', note: '话费', date: '2026-10-10', time: '09:20' },

  { id: 501, type: 'expense', amount: 1200.0, cat: '房租水电', acc: 'a2', note: '房租', date: '2026-11-05', time: '10:00' },
  { id: 502, type: 'expense', amount: 400.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-11-08', time: '12:00' },
  { id: 503, type: 'expense', amount: 350.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-11-16', time: '19:10' },
  { id: 504, type: 'expense', amount: 230.0, cat: '餐饮美食', acc: 'a1', note: '吃饭', date: '2026-11-24', time: '18:20' },
  { id: 505, type: 'expense', amount: 420.0, cat: '交通出行', acc: 'a1', note: '通勤', date: '2026-11-18', time: '08:30' },
  { id: 506, type: 'expense', amount: 650.0, cat: '日用购物', acc: 'a2', note: '日用品', date: '2026-11-22', time: '15:40' },
]
