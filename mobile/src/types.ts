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

// QRペイロード仕様 (7-1): type識別子で登録用/貸出用を区別する
export interface QrPayloadBorrow {
  v: 1
  type: 'borrow'
  device_id: string
}

export interface QrPayloadRegister {
  v: 1
  type: 'register'
}

export type QrPayload = QrPayloadBorrow | QrPayloadRegister

export function parseQrPayload(raw: string): QrPayload | null {
  try {
    const data = JSON.parse(raw)
    if (data?.v !== 1) return null
    if (data.type === 'borrow' && typeof data.device_id === 'string') {
      return { v: 1, type: 'borrow', device_id: data.device_id }
    }
    if (data.type === 'register') {
      return { v: 1, type: 'register' }
    }
    return null
  } catch {
    return null
  }
}

export function deviceLabel(device: Device): string {
  return device.name || device.model || device.device_code
}
