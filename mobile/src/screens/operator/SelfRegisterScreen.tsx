import * as ExpoDevice from 'expo-device'
import { useState } from 'react'
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native'

import { QrScanner } from '../../components/QrScanner'
import { api } from '../../lib/api'
import { CATEGORY_LABELS, type DeviceCategory } from '../../types'
import { colors, styles } from '../../ui'

function guessCategory(): DeviceCategory {
  switch (ExpoDevice.deviceType) {
    case ExpoDevice.DeviceType.TABLET:
      return 'tablet'
    case ExpoDevice.DeviceType.DESKTOP:
      return 'pc'
    default:
      return 'smartphone'
  }
}

/**
 * 端末自己登録 (6-2): expo-device で機種名・OS種類・OSバージョン・メーカーを
 * 自動取得してフォームに反映し、端末名のみ手動入力すれば登録できる。
 * 管理システムが表示する登録用QR (type=register) の読み取りにも対応 (7-1)。
 */
export function SelfRegisterScreen() {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<DeviceCategory>(guessCategory())
  const [manufacturer, setManufacturer] = useState(ExpoDevice.manufacturer ?? '')
  const [model, setModel] = useState(ExpoDevice.modelName ?? '')
  const [osType, setOsType] = useState(ExpoDevice.osName ?? '')
  const [osVersion, setOsVersion] = useState(ExpoDevice.osVersion ?? '')
  const [scanning, setScanning] = useState(false)
  const [scanVerified, setScanVerified] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [saving, setSaving] = useState(false)

  const onSubmit = async () => {
    if (!name.trim()) {
      setIsError(true)
      setMessage('端末名を入力してください')
      return
    }
    setMessage(null)
    setSaving(true)
    try {
      const created = await api<{ device_code: string }>('/devices', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          manufacturer: manufacturer.trim() || null,
          model: model.trim() || null,
          os_type: osType.trim() || null,
          os_version: osVersion.trim() || null,
        }),
      })
      setIsError(false)
      setMessage(`登録しました (管理コード: ${created.device_code})`)
      setName('')
    } catch (err) {
      setIsError(true)
      setMessage(err instanceof Error ? err.message : '登録に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  if (scanning) {
    return (
      <QrScanner
        expectedType="register"
        onScanned={() => {
          setScanning(false)
          setScanVerified(true)
        }}
        onCancel={() => setScanning(false)}
      />
    )
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>端末自己登録</Text>
      <Text style={[styles.mutedText, { marginBottom: 12 }]}>
        この端末の情報を自動取得しました。端末名を入力して登録してください。
      </Text>

      <TouchableOpacity
        style={[styles.button, styles.buttonSecondary, { marginBottom: 12 }]}
        onPress={() => setScanning(true)}
      >
        <Text style={styles.buttonSecondaryText}>
          {scanVerified ? '✓ 登録用QRを確認済み' : '登録用QRコードを読み取る (任意)'}
        </Text>
      </TouchableOpacity>

      <Text style={styles.label}>端末名 (必須)</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="例: 山田の検証用 iPhone"
      />

      <Text style={styles.label}>分類</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        {(Object.keys(CATEGORY_LABELS) as DeviceCategory[]).map((value) => (
          <TouchableOpacity
            key={value}
            style={[
              styles.card,
              { paddingVertical: 8, paddingHorizontal: 12, marginBottom: 0 },
              category === value && { borderColor: colors.accent, borderWidth: 2 },
            ]}
            onPress={() => setCategory(value)}
          >
            <Text style={styles.cardMeta}>{CATEGORY_LABELS[value]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>メーカー (自動取得)</Text>
      <TextInput style={styles.input} value={manufacturer} onChangeText={setManufacturer} />
      <Text style={styles.label}>機種名 (自動取得)</Text>
      <TextInput style={styles.input} value={model} onChangeText={setModel} />
      <Text style={styles.label}>OS種類 (自動取得)</Text>
      <TextInput style={styles.input} value={osType} onChangeText={setOsType} />
      <Text style={styles.label}>OSバージョン (自動取得)</Text>
      <TextInput style={styles.input} value={osVersion} onChangeText={setOsVersion} />

      {message && (
        <Text style={isError ? styles.errorText : [styles.mutedText, { marginBottom: 8 }]}>{message}</Text>
      )}
      <TouchableOpacity style={styles.button} onPress={() => void onSubmit()} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? '登録中…' : '登録する'}</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}
