import { StatusBar } from 'expo-status-bar'
import { useState, type ComponentType } from 'react'
import { SafeAreaView, Text, TouchableOpacity, View } from 'react-native'

import { AuthProvider, useAuth } from './src/auth/AuthContext'
import { LoginScreen } from './src/screens/LoginScreen'
import { ActiveLoansScreen } from './src/screens/operator/ActiveLoansScreen'
import { DeviceListScreen } from './src/screens/operator/DeviceListScreen'
import { SelfRegisterScreen } from './src/screens/operator/SelfRegisterScreen'
import { MyDevicesScreen } from './src/screens/user/MyDevicesScreen'
import { QrBorrowScreen } from './src/screens/user/QrBorrowScreen'
import { styles } from './src/ui'

interface TabDef {
  key: string
  label: string
  screen: ComponentType
}

// 運用担当者向け画面 (6-2): 端末一覧(貸出) / 返却 / 端末自己登録 / マイ端末
const OPERATOR_TABS: TabDef[] = [
  { key: 'devices', label: '端末一覧', screen: DeviceListScreen },
  { key: 'loans', label: '返却', screen: ActiveLoansScreen },
  { key: 'register', label: '端末登録', screen: SelfRegisterScreen },
  { key: 'mine', label: 'マイ端末', screen: MyDevicesScreen },
]

// 利用者向け画面 (6-3): QRで貸出 / マイ端末(返却)
const USER_TABS: TabDef[] = [
  { key: 'qr', label: 'QRで借りる', screen: QrBorrowScreen },
  { key: 'mine', label: 'マイ端末', screen: MyDevicesScreen },
]

function Root() {
  const { session, profile, loading, isOperator, signOut } = useAuth()
  const [activeKey, setActiveKey] = useState<string | null>(null)

  if (loading) {
    return (
      <View style={[styles.screen, styles.container, { justifyContent: 'center' }]}>
        <Text style={styles.emptyState}>読み込み中…</Text>
      </View>
    )
  }

  if (!session || !profile) {
    return <LoginScreen />
  }

  // ロールによる画面分岐はUI表示の制御のみ。実際の権限チェックは
  // バックエンドAPI + RLS が行う (6-1, 7-6)
  const tabs = isOperator ? OPERATOR_TABS : USER_TABS
  const active = tabs.find((t) => t.key === activeKey) ?? tabs[0]
  const Screen = active.screen

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>📦 Device Ledger</Text>
        <Text style={styles.mutedText}>{profile.name} </Text>
        <TouchableOpacity onPress={() => void signOut()}>
          <Text style={[styles.mutedText, { textDecorationLine: 'underline' }]}>ログアウト</Text>
        </TouchableOpacity>
      </View>
      <View style={{ flex: 1 }}>
        <Screen />
      </View>
      <View style={styles.tabBar}>
        {tabs.map((tab) => (
          <TouchableOpacity key={tab.key} style={styles.tabItem} onPress={() => setActiveKey(tab.key)}>
            <Text style={[styles.tabLabel, active.key === tab.key && styles.tabLabelActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Root />
    </AuthProvider>
  )
}
