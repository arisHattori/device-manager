import { X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'

import type { Device } from '../types'

// QRペイロード仕様 (7-1): type識別子で貸出用/登録用を区別する。
// mobile/src/types.ts の parseQrPayload と対で管理すること。
export function borrowQrPayload(device: Device): string {
  return JSON.stringify({ v: 1, type: 'borrow', device_id: device.id })
}

export function registerQrPayload(): string {
  return JSON.stringify({ v: 1, type: 'register' })
}

export function QrDisplay({ value, caption }: { value: string; caption: string }) {
  return (
    <div style={{ textAlign: 'center', padding: 16 }}>
      <QRCodeSVG value={value} size={200} marginSize={2} />
      <p className="muted" style={{ marginTop: 12 }}>
        {caption}
      </p>
    </div>
  )
}

export function RegisterQrModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="閉じる">
          <X size={18} />
        </button>
        <h2>新規端末登録用QRコード</h2>
        <QrDisplay
          value={registerQrPayload()}
          caption="モバイルアプリ(運用担当者向け画面)の「端末登録」からこのQRコードを読み取ると、端末自己登録フォームが開きます"
        />
        <div className="modal-actions">
          <button onClick={onClose}>閉じる</button>
        </div>
      </div>
    </div>
  )
}
