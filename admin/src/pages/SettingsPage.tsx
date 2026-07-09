import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'

import { api } from '../lib/api'
import type { Setting } from '../types'

interface SettingsForm {
  max_loan_days: number
  return_reminder_days: number
  allow_external_borrow: boolean
  auto_refresh_interval: number
}

// 設定画面ではキー名を日本語ラベルで表示する (仕様 4-6)
const FIELD_DEFS: { key: keyof SettingsForm; label: string; help: string }[] = [
  { key: 'max_loan_days', label: '貸出上限日数', help: '1回の貸出で設定できる返却期限の上限 (日)' },
  { key: 'return_reminder_days', label: '返却リマインド日数', help: '返却期限の何日前にSlack通知するか' },
  { key: 'allow_external_borrow', label: '社外利用者への貸出可否', help: 'オフにすると社外利用者の貸出操作をブロックします' },
  { key: 'auto_refresh_interval', label: 'ダッシュボード自動更新間隔', help: 'ダッシュボードの自動更新間隔 (秒)' },
]

export function SettingsPage() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<SettingsForm | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<Setting[]>('/settings'),
  })

  useEffect(() => {
    if (!settingsQuery.data || form !== null) return
    const byKey = Object.fromEntries(settingsQuery.data.map((s) => [s.key, s.value]))
    setForm({
      max_loan_days: Number(byKey.max_loan_days ?? 30),
      return_reminder_days: Number(byKey.return_reminder_days ?? 3),
      allow_external_borrow: Boolean(byKey.allow_external_borrow ?? true),
      auto_refresh_interval: Number(byKey.auto_refresh_interval ?? 60),
    })
  }, [settingsQuery.data, form])

  const saveMutation = useMutation({
    mutationFn: (values: SettingsForm) => api('/settings', { method: 'PUT', body: JSON.stringify(values) }),
    onSuccess: () => {
      setMessage('設定を保存しました')
      void queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : '保存に失敗しました'),
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (form) saveMutation.mutate(form)
  }

  if (settingsQuery.isLoading || !form) {
    return (
      <div>
        <h1 className="page-title">設定</h1>
        <div className="empty-state">読み込み中…</div>
      </div>
    )
  }

  return (
    <div>
      <h1 className="page-title">設定</h1>
      <form onSubmit={onSubmit} style={{ maxWidth: 560 }}>
        <div className="table-wrap" style={{ padding: 20 }}>
          {FIELD_DEFS.map(({ key, label, help }) => (
            <div className="form-field" key={key} style={{ marginBottom: 16 }}>
              <label>{label}</label>
              {key === 'allow_external_borrow' ? (
                <div className="check-row">
                  <input
                    id={key}
                    type="checkbox"
                    checked={form.allow_external_borrow}
                    onChange={(e) => setForm({ ...form, allow_external_borrow: e.target.checked })}
                  />
                  <label htmlFor={key}>社外利用者への貸出を許可する</label>
                </div>
              ) : (
                <input
                  type="number"
                  min={key === 'auto_refresh_interval' ? 10 : key === 'return_reminder_days' ? 0 : 1}
                  max={key === 'auto_refresh_interval' ? 3600 : 365}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
                />
              )}
              <span className="muted" style={{ fontSize: 12 }}>
                {help}
              </span>
            </div>
          ))}
          {message && <p className={saveMutation.isError ? 'error-text' : 'muted'}>{message}</p>}
          <button className="primary" type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? '保存中…' : '保存'}
          </button>
        </div>
      </form>

      <h2 style={{ fontSize: 16, marginTop: 32 }}>外部連携 (準備中)</h2>
      <p className="muted">
        MDM (Jamf / Microsoft Intune) との連携は将来のリリースで対応予定です。本システムはデバイスの把握・記録が目的であり、リモート制御・ロック・ワイプは行いません。
      </p>
      <div style={{ display: 'flex', gap: 12 }}>
        {['Jamf Pro', 'Microsoft Intune'].map((name) => (
          <div key={name} className="table-wrap" style={{ padding: 16, width: 240 }}>
            <strong>{name}</strong>
            <p className="muted" style={{ margin: '8px 0' }}>
              未接続
            </p>
            <button disabled>接続 (準備中)</button>
          </div>
        ))}
      </div>
    </div>
  )
}
