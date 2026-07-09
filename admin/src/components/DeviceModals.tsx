import { X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'

import { api } from '../lib/api'
import {
  CATEGORY_LABELS,
  OS_FIELD_CATEGORIES,
  STATUS_LABELS,
  type Device,
  type DeviceCategory,
} from '../types'
import { borrowQrPayload, QrDisplay } from './QrModals'

const DEVICE_CODE_PATTERN = /^[A-Z]{1,5}-[0-9]{3,}$/

interface DeviceFormValues {
  device_code: string
  manualCode: boolean
  name: string
  category: DeviceCategory
  manufacturer: string
  model: string
  os_type: string
  os_version: string
}

const EMPTY_FORM: DeviceFormValues = {
  device_code: '',
  manualCode: false,
  name: '',
  category: 'smartphone',
  manufacturer: '',
  model: '',
  os_type: '',
  os_version: '',
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="閉じる">
          <X size={18} />
        </button>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

function DeviceFormFields({
  values,
  onChange,
  showCodeField,
}: {
  values: DeviceFormValues
  onChange: (values: DeviceFormValues) => void
  showCodeField: boolean
}) {
  // 分類がスマホ/タブレット/PCの場合のみOS関連フィールドを表示 (7-3)
  const showOsFields = OS_FIELD_CATEGORIES.includes(values.category)

  return (
    <div className="form-grid">
      {showCodeField && (
        <>
          <div className="form-field full check-row">
            <input
              id="manualCode"
              type="checkbox"
              checked={values.manualCode}
              onChange={(e) => onChange({ ...values, manualCode: e.target.checked, device_code: '' })}
            />
            <label htmlFor="manualCode">管理コードを手動で指定する</label>
          </div>
          {values.manualCode && (
            <div className="form-field full">
              <label className="required">管理コード (例: AN-001)</label>
              <input
                value={values.device_code}
                onChange={(e) => onChange({ ...values, device_code: e.target.value.toUpperCase() })}
                placeholder="AN-001"
                maxLength={20}
              />
            </div>
          )}
        </>
      )}
      <div className="form-field">
        <label className="required">分類</label>
        <select
          value={values.category}
          onChange={(e) => onChange({ ...values, category: e.target.value as DeviceCategory })}
        >
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label>端末名</label>
        <input
          value={values.name}
          onChange={(e) => onChange({ ...values, name: e.target.value })}
          maxLength={200}
          placeholder="例: 貸出用 iPhone (1号機)"
        />
      </div>
      <div className="form-field">
        <label>メーカー</label>
        <input
          value={values.manufacturer}
          onChange={(e) => onChange({ ...values, manufacturer: e.target.value })}
          maxLength={200}
        />
      </div>
      {showOsFields ? (
        <>
          <div className="form-field">
            <label className="required">モデル名</label>
            <input
              value={values.model}
              onChange={(e) => onChange({ ...values, model: e.target.value })}
              maxLength={200}
            />
          </div>
          <div className="form-field">
            <label className="required">OS種別</label>
            <input
              value={values.os_type}
              onChange={(e) => onChange({ ...values, os_type: e.target.value })}
              maxLength={100}
              placeholder="iOS / Android / Windows など"
            />
          </div>
          <div className="form-field">
            <label>OSバージョン</label>
            <input
              value={values.os_version}
              onChange={(e) => onChange({ ...values, os_version: e.target.value })}
              maxLength={100}
            />
          </div>
        </>
      ) : (
        <div className="form-field">
          <label>モデル名</label>
          <input
            value={values.model}
            onChange={(e) => onChange({ ...values, model: e.target.value })}
            maxLength={200}
          />
        </div>
      )}
    </div>
  )
}

function validate(values: DeviceFormValues): string | null {
  if (values.manualCode && !DEVICE_CODE_PATTERN.test(values.device_code)) {
    return '管理コードは「AN-001」の形式 (英大文字1〜5字 + ハイフン + 数字3桁以上) で入力してください'
  }
  // スマホ/タブレット/PC はモデル名・OS種別が必須 (7-3)
  if (OS_FIELD_CATEGORIES.includes(values.category)) {
    if (!values.model.trim()) return 'モデル名は必須です'
    if (!values.os_type.trim()) return 'OS種別は必須です'
  }
  return null
}

function toPayload(values: DeviceFormValues) {
  return {
    device_code: values.manualCode && values.device_code ? values.device_code : null,
    name: values.name.trim() || null,
    category: values.category,
    manufacturer: values.manufacturer.trim() || null,
    model: values.model.trim() || null,
    os_type: values.os_type.trim() || null,
    os_version: values.os_version.trim() || null,
  }
}

export function DeviceCreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<DeviceFormValues>(EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const validationError = validate(values)
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    setSaving(true)
    try {
      await api('/devices', { method: 'POST', body: JSON.stringify(toPayload(values)) })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : '登録に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="端末追加" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <DeviceFormFields values={values} onChange={setValues} showCodeField />
        {!values.manualCode && (
          <p className="muted" style={{ marginTop: 12 }}>
            管理コードは自動採番されます (AN-001 形式)
          </p>
        )}
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            キャンセル
          </button>
          <button className="primary" type="submit" disabled={saving}>
            {saving ? '登録中…' : '登録'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function DeviceDetailModal({
  device,
  canEdit,
  onClose,
  onSaved,
}: {
  device: Device
  canEdit: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [values, setValues] = useState<DeviceFormValues>({
    device_code: device.device_code,
    manualCode: false,
    name: device.name ?? '',
    category: device.category,
    manufacturer: device.manufacturer ?? '',
    model: device.model ?? '',
    os_type: device.os_type ?? '',
    os_version: device.os_version ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showQr, setShowQr] = useState(false)

  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    setSaving(true)
    try {
      await action()
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const validationError = validate(values)
    if (validationError) {
      setError(validationError)
      return
    }
    const payload = toPayload(values)
    void run(() =>
      api(`/devices/${device.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...payload, device_code: undefined }),
      }),
    )
  }

  const onRetire = () => {
    if (!window.confirm(`${device.device_code} を廃止にしますか?`)) return
    void run(() => api(`/devices/${device.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'retired' }) }))
  }

  const onDelete = () => {
    if (!window.confirm(`${device.device_code} を削除しますか? この操作は取り消せません。`)) return
    void run(() => api(`/devices/${device.id}`, { method: 'DELETE' }))
  }

  return (
    <Modal title={`端末詳細 — ${device.device_code}`} onClose={onClose}>
      <p className="muted" style={{ marginTop: -8 }}>
        ステータス: {STATUS_LABELS[device.status]}
        {device.current_borrower_name && ` / 借用者: ${device.current_borrower_name}`}
        {device.due_date && ` / 返却期限: ${device.due_date}`}
        {' / '}
        <button type="button" style={{ padding: '2px 10px' }} onClick={() => setShowQr((v) => !v)}>
          {showQr ? 'QRを隠す' : '貸出用QRコードを表示'}
        </button>
      </p>
      {showQr && (
        <QrDisplay
          value={borrowQrPayload(device)}
          caption={`${device.device_code} の貸出用QRコード。印刷して端末に貼付し、モバイルアプリで読み取ると貸出できます`}
        />
      )}
      <form onSubmit={onSubmit}>
        <DeviceFormFields values={values} onChange={setValues} showCodeField={false} />
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          {canEdit && (
            <span className="left">
              {device.status !== 'retired' && (
                <button type="button" onClick={onRetire} disabled={saving}>
                  廃止
                </button>
              )}
              <button type="button" className="danger" onClick={onDelete} disabled={saving} style={{ marginLeft: 8 }}>
                削除
              </button>
            </span>
          )}
          <button type="button" onClick={onClose}>
            閉じる
          </button>
          {canEdit && (
            <button className="primary" type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
