import { useCallback, useEffect, useState } from 'react'
import {
  FlatList,
  Modal,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'

import { useAuth } from '../../auth/AuthContext'
import { DeviceCard } from '../../components/DeviceCard'
import { api } from '../../lib/api'
import { deviceLabel, type Device, type User } from '../../types'
import { colors, styles } from '../../ui'

function LendModal({
  device,
  onClose,
  onDone,
}: {
  device: Device
  onClose: () => void
  onDone: () => void
}) {
  const { profile } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [userId, setUserId] = useState<string>(profile?.id ?? '')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api<User[]>('/users').then(setUsers).catch(() => setUsers([]))
  }, [])

  const onSubmit = async () => {
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError('返却期限は YYYY-MM-DD 形式で入力してください')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await api(`/devices/${device.id}/borrow`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId || null, due_date: dueDate || null }),
      })
      onDone()
    } catch (err) {
      // 「貸出中」「権限不足」を区別して表示 (7-5) — APIのdetailをそのまま出す
      setError(err instanceof Error ? err.message : '貸出に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.title}>
            貸出 — {device.device_code} {deviceLabel(device)}
          </Text>
          <Text style={styles.label}>貸出先</Text>
          <View style={{ maxHeight: 200, marginBottom: 10 }}>
            <FlatList
              data={users}
              keyExtractor={(u) => u.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.card,
                    { paddingVertical: 10, marginBottom: 6 },
                    userId === item.id && { borderColor: colors.accent, borderWidth: 2 },
                  ]}
                  onPress={() => setUserId(item.id)}
                >
                  <Text style={styles.cardTitle}>
                    {item.name}
                    {item.id === profile?.id ? ' (自分)' : ''}
                  </Text>
                  <Text style={styles.cardMeta}>{item.email}</Text>
                </TouchableOpacity>
              )}
            />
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
          <TouchableOpacity style={styles.button} onPress={() => void onSubmit()} disabled={saving || !userId}>
            <Text style={styles.buttonText}>{saving ? '処理中…' : '貸出する'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.buttonSecondary, { marginTop: 8 }]} onPress={onClose}>
            <Text style={styles.buttonSecondaryText}>キャンセル</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

export function DeviceListScreen() {
  const [devices, setDevices] = useState<Device[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lending, setLending] = useState<Device | null>(null)

  const load = useCallback(async (q: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = q ? `?q=${encodeURIComponent(q)}` : ''
      setDevices(await api<Device[]>(`/devices${params}`))
    } catch (err) {
      setError(err instanceof Error ? err.message : '取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void load(search), 300)
    return () => clearTimeout(timer)
  }, [search, load])

  return (
    <View style={styles.screen}>
      <View style={styles.container}>
        <TextInput
          style={styles.input}
          value={search}
          onChangeText={setSearch}
          placeholder="端末名・コード・機種名・メーカーで検索"
        />
        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>
      <FlatList
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        data={devices}
        keyExtractor={(d) => d.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load(search)} />}
        ListEmptyComponent={!loading ? <Text style={styles.emptyState}>該当する端末がありません</Text> : null}
        renderItem={({ item }) => (
          <DeviceCard
            device={item}
            onPress={item.status === 'available' ? () => setLending(item) : undefined}
          />
        )}
      />
      {lending && (
        <LendModal
          device={lending}
          onClose={() => setLending(null)}
          onDone={() => {
            setLending(null)
            void load(search)
          }}
        />
      )}
    </View>
  )
}
