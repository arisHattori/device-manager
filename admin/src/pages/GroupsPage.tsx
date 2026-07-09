import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { api } from '../lib/api'
import type { Group } from '../types'

interface GroupFormValues {
  name: string
  description: string
  sort_order: number
}

function GroupFormModal({
  group,
  onClose,
  onSaved,
}: {
  group: Group | null
  onClose: () => void
  onSaved: () => void
}) {
  const [values, setValues] = useState<GroupFormValues>({
    name: group?.name ?? '',
    description: group?.description ?? '',
    sort_order: group?.sort_order ?? 0,
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!values.name.trim()) {
      setError('グループ名は必須です')
      return
    }
    setError(null)
    setSaving(true)
    const payload = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      sort_order: values.sort_order,
    }
    try {
      if (group) {
        await api(`/groups/${group.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await api('/groups', { method: 'POST', body: JSON.stringify(payload) })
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
        <h2>{group ? 'グループ編集' : 'グループ追加'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-grid">
            <div className="form-field full">
              <label className="required">グループ名</label>
              <input
                value={values.name}
                onChange={(e) => setValues({ ...values, name: e.target.value })}
                maxLength={100}
              />
            </div>
            <div className="form-field full">
              <label>説明</label>
              <textarea
                value={values.description}
                onChange={(e) => setValues({ ...values, description: e.target.value })}
                maxLength={1000}
                rows={3}
              />
            </div>
            <div className="form-field">
              <label>並び順</label>
              <input
                type="number"
                min={0}
                value={values.sort_order}
                onChange={(e) => setValues({ ...values, sort_order: Number(e.target.value) })}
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

export function GroupsPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Group | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: () => api<Group[]>('/groups'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/groups/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['groups'] }),
    onError: (err) => window.alert(err instanceof Error ? err.message : '削除に失敗しました'),
  })

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['groups'] })

  return (
    <div>
      <h1 className="page-title">グループ管理</h1>
      <div className="toolbar">
        <span className="muted">グループの追加・編集・削除、名前・説明・並び順を設定できます</span>
        <button className="primary" style={{ marginLeft: 'auto' }} onClick={() => setShowCreate(true)}>
          <Plus size={14} />
          グループ追加
        </button>
      </div>

      {groupsQuery.isLoading ? (
        <div className="empty-state">読み込み中…</div>
      ) : (groupsQuery.data ?? []).length === 0 ? (
        <div className="empty-state">グループがありません</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>並び順</th>
                <th>グループ名</th>
                <th>説明</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(groupsQuery.data ?? []).map((g) => (
                <tr key={g.id} onClick={() => setEditing(g)}>
                  <td>{g.sort_order}</td>
                  <td>{g.name}</td>
                  <td>{g.description ?? '-'}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="danger"
                      onClick={() => {
                        if (window.confirm(`「${g.name}」を削除しますか?`)) deleteMutation.mutate(g.id)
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
        <GroupFormModal
          group={editing}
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
