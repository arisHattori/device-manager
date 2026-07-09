import { useState } from 'react'
import { Text, TextInput, TouchableOpacity, View } from 'react-native'

import { QrScanner } from '../../components/QrScanner'
import { api } from '../../lib/api'
import { deviceLabel, STATUS_LABELS, type Device } from '../../types'
import { styles } from '../../ui'

type Step =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'confirm'; device: Device }
  | { kind: 'done'; device: Device }

/**
 * QRコードで貸出 (6-3): 端末のQRコード (type=borrow) を読み取ると端末情報が
 * 自動で特定され貸出画面に遷移する。対象外のQRはQrScanner側でエラーにする。
 * 社外利用者で allow_external_borrow がオフの場合はAPI側でブロックされ、
 * そのエラーメッセージを表示する。
 */
export function QrBorrowScreen() {
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const onScanned = async (deviceId: string) => {
    try {
      const device = await api<Device>(`/devices/${deviceId}`)
      setError(null)
      setStep({ kind: 'confirm', device })
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'エラーが発生しました'
          ? err.message
          : '端末が見つかりません。QRコードを確認してください',
      )
      setStep({ kind: 'idle' })
    }
  }

  const onBorrow = async (device: Device) => {
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError('返却期限は YYYY-MM-DD 形式で入力してください')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await api(`/devices/${device.id}/borrow`, {
        method: 'POST',
        body: JSON.stringify({ due_date: dueDate || null }),
      })
      setStep({ kind: 'done', device })
      setDueDate('')
    } catch (err) {
      // 「貸出中」「権限不足(社外貸出オフ)」を区別して表示 (7-5)
      setError(err instanceof Error ? err.message : '貸出に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  if (step.kind === 'scanning') {
    return (
      <QrScanner
        expectedType="borrow"
        onScanned={(payload) => {
          if (payload.type === 'borrow') void onScanned(payload.device_id)
        }}
        onCancel={() => setStep({ kind: 'idle' })}
      />
    )
  }

  if (step.kind === 'confirm') {
    const { device } = step
    return (
      <View style={[styles.screen, styles.container]}>
        <Text style={styles.title}>この端末を借りますか?</Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {device.device_code} — {deviceLabel(device)}
          </Text>
          <Text style={styles.cardMeta}>
            {device.manufacturer ?? ''} {device.model ?? ''} / 状態: {STATUS_LABELS[device.status]}
          </Text>
        </View>
        <Text style={styles.label}>返却期限 (YYYY-MM-DD、任意)</Text>
        <TextInput
          style={styles.input}
          value={dueDate}
          onChangeText={setDueDate}
          placeholder="2026-07-31"
          autoCapitalize="none"
        />
        {error && <Text style={styles.errorText}>{error}</Text>}
        <TouchableOpacity style={styles.button} onPress={() => void onBorrow(device)} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? '処理中…' : '借りる'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.buttonSecondary, { marginTop: 8 }]}
          onPress={() => setStep({ kind: 'idle' })}
        >
          <Text style={styles.buttonSecondaryText}>キャンセル</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <View style={[styles.screen, styles.container, { justifyContent: 'center' }]}>
      {step.kind === 'done' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>✓ 借りました</Text>
          <Text style={styles.cardMeta}>
            {step.device.device_code} — {deviceLabel(step.device)}
          </Text>
        </View>
      )}
      {error && <Text style={styles.errorText}>{error}</Text>}
      <TouchableOpacity style={styles.button} onPress={() => setStep({ kind: 'scanning' })}>
        <Text style={styles.buttonText}>QRコードを読み取って借りる</Text>
      </TouchableOpacity>
      <Text style={[styles.mutedText, { marginTop: 12, textAlign: 'center' }]}>
        端末に貼付されたQRコードを読み取ると貸出画面に進みます
      </Text>
    </View>
  )
}
