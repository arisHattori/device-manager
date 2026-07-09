import { useCallback, useEffect, useState } from 'react'
import { Alert, FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native'

import { api } from '../../lib/api'
import { deviceLabel, type Device, type Loan } from '../../types'
import { styles } from '../../ui'

interface LoanRow {
  loan: Loan
  device: Device | undefined
}

/** 運用担当者向け 返却画面: 貸出一覧から対象端末を選んで返却 (6-2) */
export function ActiveLoansScreen() {
  const [rows, setRows] = useState<LoanRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [loans, devices] = await Promise.all([
        api<Loan[]>('/loans?active=true'),
        api<Device[]>('/devices'),
      ])
      const byId = new Map(devices.map((d) => [d.id, d]))
      setRows(loans.map((loan) => ({ loan, device: byId.get(loan.device_id) })))
    } catch (err) {
      setError(err instanceof Error ? err.message : '取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const onReturn = (row: LoanRow) => {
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

  return (
    <View style={styles.screen}>
      <View style={styles.container}>
        <Text style={styles.title}>貸出中の端末</Text>
        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>
      <FlatList
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        data={rows}
        keyExtractor={(row) => row.loan.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={!loading ? <Text style={styles.emptyState}>貸出中の端末はありません</Text> : null}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {item.device ? `${item.device.device_code} — ${deviceLabel(item.device)}` : item.loan.device_id}
            </Text>
            <Text style={styles.cardMeta}>
              借用者: {item.device?.current_borrower_name ?? '-'}
              {item.loan.due_date ? ` / 期限: ${item.loan.due_date}` : ''}
            </Text>
            <TouchableOpacity style={[styles.button, { marginTop: 10 }]} onPress={() => onReturn(item)}>
              <Text style={styles.buttonText}>返却する</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  )
}
