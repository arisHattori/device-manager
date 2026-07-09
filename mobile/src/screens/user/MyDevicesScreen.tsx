import { useCallback, useEffect, useState } from 'react'
import { Alert, FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native'

import { api } from '../../lib/api'
import { deviceLabel, type Device, type Loan } from '../../types'
import { colors, styles } from '../../ui'

interface MyLoanRow {
  loan: Loan
  device: Device | undefined
}

/**
 * マイ端末: 自分が借りている端末の一覧と返却 (6-3)。
 * external の devices 閲覧は RLS により借用中の端末のみに絞られる。
 */
export function MyDevicesScreen() {
  const [rows, setRows] = useState<MyLoanRow[]>([])
  const [history, setHistory] = useState<Loan[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [loans, devices] = await Promise.all([
        api<Loan[]>('/loans/me'),
        api<Device[]>('/devices'),
      ])
      const byId = new Map(devices.map((d) => [d.id, d]))
      setRows(
        loans
          .filter((l) => l.returned_at === null)
          .map((loan) => ({ loan, device: byId.get(loan.device_id) })),
      )
      setHistory(loans.filter((l) => l.returned_at !== null))
    } catch (err) {
      setError(err instanceof Error ? err.message : '取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const onReturn = (row: MyLoanRow) => {
    const label = row.device ? `${row.device.device_code} ${deviceLabel(row.device)}` : 'この端末'
    Alert.alert('返却', `${label} を返却しますか?`, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '返却する',
        onPress: () => {
          api(`/loans/${row.loan.id}/return`, { method: 'POST' })
            .then(() => void load())
            .catch((err) =>
              Alert.alert('エラー', err instanceof Error ? err.message : '返却に失敗しました'),
            )
        },
      },
    ])
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <View style={styles.screen}>
      <View style={styles.container}>
        <Text style={styles.title}>マイ端末</Text>
        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>
      <FlatList
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        data={rows}
        keyExtractor={(row) => row.loan.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={
          !loading ? <Text style={styles.emptyState}>借りている端末はありません</Text> : null
        }
        renderItem={({ item }) => {
          const overdue = item.loan.due_date !== null && item.loan.due_date < today
          return (
            <View style={[styles.card, overdue && styles.cardOverdue]}>
              <Text style={styles.cardTitle}>
                {item.device
                  ? `${item.device.device_code} — ${deviceLabel(item.device)}`
                  : item.loan.device_id}
              </Text>
              <Text style={styles.cardMeta}>
                貸出日: {item.loan.borrowed_at.slice(0, 10)}
                {item.loan.due_date ? ` / 返却期限: ${item.loan.due_date}` : ''}
              </Text>
              {overdue && (
                <Text style={[styles.badge, { backgroundColor: colors.dangerBg, color: colors.danger }]}>
                  期限超過
                </Text>
              )}
              <TouchableOpacity style={[styles.button, { marginTop: 10 }]} onPress={() => onReturn(item)}>
                <Text style={styles.buttonText}>返却する</Text>
              </TouchableOpacity>
            </View>
          )
        }}
        ListFooterComponent={
          history.length > 0 ? (
            <View style={{ marginTop: 16 }}>
              <Text style={styles.label}>貸出履歴</Text>
              {history.map((loan) => (
                <View key={loan.id} style={[styles.card, { paddingVertical: 10 }]}>
                  <Text style={styles.cardMeta}>
                    {loan.borrowed_at.slice(0, 10)} 〜 {loan.returned_at?.slice(0, 10)} (返却済み)
                  </Text>
                </View>
              ))}
            </View>
          ) : null
        }
      />
    </View>
  )
}
