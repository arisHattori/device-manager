import { Text, TouchableOpacity, View } from 'react-native'

import { CATEGORY_LABELS, deviceLabel, STATUS_LABELS, type Device } from '../types'
import { colors, styles } from '../ui'

const BADGE_STYLES: Record<Device['status'], { backgroundColor: string; color: string }> = {
  available: { backgroundColor: colors.successBg, color: colors.successText },
  lending: { backgroundColor: colors.lendingBg, color: colors.lendingText },
  retired: { backgroundColor: colors.retiredBg, color: colors.retiredText },
}

export function isOverdue(device: Device): boolean {
  if (device.status !== 'lending' || !device.due_date) return false
  return device.due_date < new Date().toISOString().slice(0, 10)
}

export function DeviceCard({ device, onPress }: { device: Device; onPress?: () => void }) {
  const overdue = isOverdue(device)
  const badge = BADGE_STYLES[device.status]

  return (
    <TouchableOpacity
      style={[styles.card, overdue && styles.cardOverdue]}
      onPress={onPress}
      disabled={!onPress}
    >
      <Text style={styles.cardTitle}>
        {device.device_code} — {deviceLabel(device)}
      </Text>
      <Text style={styles.cardMeta}>
        {CATEGORY_LABELS[device.category]}
        {device.manufacturer ? ` / ${device.manufacturer}` : ''}
        {device.os_type ? ` / ${device.os_type} ${device.os_version ?? ''}` : ''}
      </Text>
      {device.current_borrower_name && (
        <Text style={styles.cardMeta}>
          借用者: {device.current_borrower_name}
          {device.due_date ? ` (期限: ${device.due_date})` : ''}
        </Text>
      )}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Text style={[styles.badge, badge]}>{STATUS_LABELS[device.status]}</Text>
        {overdue && (
          <Text style={[styles.badge, { backgroundColor: colors.dangerBg, color: colors.danger }]}>
            期限超過
          </Text>
        )}
      </View>
    </TouchableOpacity>
  )
}
