export type Role = 'admin' | 'member' | 'external'
export type DeviceCategory = 'smartphone' | 'tablet' | 'pc' | 'printer' | 'peripheral'
export type DeviceStatus = 'available' | 'lending' | 'retired'

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  smartphone: 'スマホ',
  tablet: 'タブレット',
  pc: 'PC',
  printer: 'プリンター',
  peripheral: '周辺機器',
}

export const STATUS_LABELS: Record<DeviceStatus, string> = {
  available: '貸出可能',
  lending: '貸出中',
  retired: '廃止',
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: '管理者',
  member: '運用担当者',
  external: '社外利用者',
}

// スマホ/タブレット/PC のみ OS 関連フィールドを表示する (仕様 4-3, 7-3)
export const OS_FIELD_CATEGORIES: DeviceCategory[] = ['smartphone', 'tablet', 'pc']

export interface Device {
  id: string
  device_code: string
  name: string | null
  category: DeviceCategory
  manufacturer: string | null
  model: string | null
  os_type: string | null
  os_version: string | null
  status: DeviceStatus
  created_at: string
  current_borrower_id: string | null
  current_borrower_name: string | null
  due_date: string | null
}

export interface Group {
  id: string
  name: string
  description: string | null
  sort_order: number
  created_at: string
}

export interface User {
  id: string
  email: string
  name: string
  role: Role
  group_id: string | null
  created_at: string
}

export interface Loan {
  id: string
  device_id: string
  user_id: string
  borrowed_at: string
  due_date: string | null
  returned_at: string | null
}

export interface OsSupport {
  id: string
  manufacturer: string
  model_name: string
  os_type: string | null
  supported_os_versions: string[]
  latest_os_version: string | null
  support_end_date: string | null
  notes: string | null
}

export interface Setting {
  key: string
  value: boolean | number | string
  description: string | null
  label_ja: string
}

export interface DashboardSummary {
  total_devices: number
  lending_devices: number
  available_devices: number
  overdue_devices: number
  category_breakdown: { category: DeviceCategory; count: number }[]
  monthly_loans: { month: string; count: number }[]
  group_lending_breakdown: { group_name: string | null; count: number }[]
}

export function isOverdue(device: Device): boolean {
  if (device.status !== 'lending' || !device.due_date) return false
  return device.due_date < new Date().toISOString().slice(0, 10)
}
