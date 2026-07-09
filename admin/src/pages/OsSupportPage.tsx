import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { api } from '../lib/api'
import type { OsSupport } from '../types'

interface OsSupportFormValues {
  manufacturer: string
  model_name: string
  os_type: string
  supported_os_versions: string
  latest_os_version: string
  support_end_date: string
  notes: string
}

function toForm(item: OsSupport | null): OsSupportFormValues {
  return {
    manufacturer: item?.manufacturer ?? '',
    model_name: item?.model_name ?? '',
    os_type: item?.os_type ?? '',
    supported_os_versions: item?.supported_os_versions.join(', ') ?? '',
    latest_os_version: item?.latest_os_version ?? '',
    support_end_date: item?.support_end_date ?? '',
    notes: item?.notes ?? '',
  }
}

function OsSupportFormModal({
  item,
  onClose,
  onSaved,
}: {
  item: OsSupport | null
  onClose: () => void
  onSaved: () => void
}) {
  const [values, setValues] = useState<OsSupportFormValues>(toForm(item))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!values.manufacturer.trim() || !values.model_name.trim()) {
      setError('メーカーと機種名は必須です')
      return
    }
    setError(null)
    setSaving(true)
    const payload = {
      manufacturer: values.manufacturer.trim(),
      model_name: values.model_name.trim(),
      os_type: values.os_type.trim() || null,
      supported_os_versions: values.supported_os_versions
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      latest_os_version: values.latest_os_version.trim() || null,
      support_end_date: values.support_end_date || null,
      notes: values.notes.trim() || null,
    }
    try {
      if (item) {
        await api(`/os-support/${item.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await api('/os-support', { method: 'POST', body: JSON.stringify(payload) })
      }
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="閉じる">
          <X size={18} />
        </button>
        <h2>{item ? '対応OSマスタ編集' : '対応OSマスタ追加'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-grid">
            <div className="form-field">
              <label className="required">メーカー</label>
              <input
                value={values.manufacturer}
                onChange={(e) => setValues({ ...values, manufacturer: e.target.value })}
                maxLength={200}
              />
            </div>
            <div className="form-field">
              <label className="required">機種名</label>
              <input
                value={values.model_name}
                onChange={(e) => setValues({ ...values, model_name: e.target.value })}
                maxLength={200}
              />
            </div>
            <div className="form-field">
              <label>OS種別</label>
              <input
                value={values.os_type}
                onChange={(e) => setValues({ ...values, os_type: e.target.value })}
                maxLength={100}
                placeholder="iOS / Android など"
              />
            </div>
            <div className="form-field">
              <label>最新OSバージョン</label>
              <input
                value={values.latest_os_version}
                onChange={(e) => setValues({ ...values, latest_os_version: e.target.value })}
                maxLength={50}
              />
            </div>
            <div className="form-field full">
              <label>対応OSバージョン (カンマ区切り)</label>
              <input
                value={values.supported_os_versions}
                onChange={(e) => setValues({ ...values, supported_os_versions: e.target.value })}
                placeholder="17, 18"
              />
            </div>
            <div className="form-field">
              <label>サポート終了日</label>
              <input
                type="date"
                value={values.support_end_date}
                onChange={(e) => setValues({ ...values, support_end_date: e.target.value })}
              />
            </div>
            <div className="form-field full">
              <label>備考</label>
              <textarea
                value={values.notes}
                onChange={(e) => setValues({ ...values, notes: e.target.value })}
                maxLength={2000}
                rows={2}
              />
            </div>
          </div>
          {error && <p className="error-text">{error}</p>}
          <div className="modal-actions">
            <button type="button" onClick={onClose}>
              キャンセル
            </button>
            <button className="primary" type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function OsSupportPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<OsSupport | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const query = useQuery({
    queryKey: ['os-support'],
    queryFn: () => api<OsSupport[]>('/os-support'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/os-support/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['os-support'] }),
    onError: (err) => window.alert(err instanceof Error ? err.message : '削除に失敗しました'),
  })

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['os-support'] })

  return (
    <div>
      <h1 className="page-title">マスタデータ管理 (対応OS)</h1>
      <div className="toolbar">
        <span className="muted">メーカー・機種名・対応OSバージョンのマスタデータを手動管理します (自動収集はしません)</span>
        <button className="primary" style={{ marginLeft: 'auto' }} onClick={() => setShowCreate(true)}>
          <Plus size={14} />
          追加
        </button>
      </div>

      {query.isLoading ? (
        <div className="empty-state">読み込み中…</div>
      ) : (query.data ?? []).length === 0 ? (
        <div className="empty-state">マスタデータがありません</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>メーカー</th>
                <th>機種名</th>
                <th>OS種別</th>
                <th>対応OSバージョン</th>
                <th>最新OS</th>
                <th>サポート終了日</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(query.data ?? []).map((item) => (
                <tr key={item.id} onClick={() => setEditing(item)}>
                  <td>{item.manufacturer}</td>
                  <td>{item.model_name}</td>
                  <td>{item.os_type ?? '-'}</td>
                  <td>{item.supported_os_versions.join(', ') || '-'}</td>
                  <td>{item.latest_os_version ?? '-'}</td>
                  <td>{item.support_end_date ?? '-'}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="danger"
                      onClick={() => {
                        if (window.confirm(`「${item.manufacturer} ${item.model_name}」を削除しますか?`)) {
                          deleteMutation.mutate(item.id)
                        }
                      }}
                    >
                      <Trash2 size={13} />
                      削除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(showCreate || editing) && (
        <OsSupportFormModal
          item={editing}
          onClose={() => {
            setShowCreate(false)
            setEditing(null)
          }}
          onSaved={() => {
            setShowCreate(false)
            setEditing(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
