import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRef, useState } from 'react'
import { Text, TouchableOpacity, View } from 'react-native'

import { parseQrPayload, type QrPayload } from '../types'
import { styles } from '../ui'

/**
 * QRスキャナ (7-1)。expectedType と一致するペイロードのみ受け付け、
 * 端末用ではないQRコードを読んだ場合はエラーを表示して処理を中断する。
 */
export function QrScanner({
  expectedType,
  onScanned,
  onCancel,
}: {
  expectedType: QrPayload['type']
  onScanned: (payload: QrPayload) => void
  onCancel: () => void
}) {
  const [permission, requestPermission] = useCameraPermissions()
  const [error, setError] = useState<string | null>(null)
  // 同一コードの連続読み取りを防ぐ
  const handledRef = useRef(false)

  if (!permission) {
    return (
      <View style={[styles.screen, styles.container]}>
        <Text style={styles.mutedText}>カメラの権限を確認しています…</Text>
      </View>
    )
  }

  if (!permission.granted) {
    return (
      <View style={[styles.screen, styles.container]}>
        <Text style={styles.title}>カメラの許可が必要です</Text>
        <Text style={[styles.mutedText, { marginBottom: 16 }]}>
          QRコードを読み取るためにカメラへのアクセスを許可してください。
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => void requestPermission()}>
          <Text style={styles.buttonText}>カメラを許可する</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.buttonSecondary, { marginTop: 8 }]}
          onPress={onCancel}
        >
          <Text style={styles.buttonSecondaryText}>キャンセル</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (handledRef.current) return
          const payload = parseQrPayload(data)
          if (!payload || payload.type !== expectedType) {
            // 対象外のQRコード: エラー表示のみで処理は中断 (7-1)
            setError('対象外のQRコードです。端末のQRコードを読み取ってください。')
            return
          }
          handledRef.current = true
          onScanned(payload)
        }}
      />
      <View style={styles.container}>
        {error && <Text style={styles.errorText}>{error}</Text>}
        <TouchableOpacity style={[styles.button, styles.buttonSecondary]} onPress={onCancel}>
          <Text style={styles.buttonSecondaryText}>キャンセル</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}
