import { Boxes } from 'lucide-react-native'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native'

import { useAuth } from '../auth/AuthContext'
import { colors, styles } from '../ui'

export function LoginScreen() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ログインに失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { justifyContent: 'center' }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
            alignSelf: 'center',
            marginBottom: 16,
          }}
        >
          <Boxes size={28} color="#fff" />
        </View>
        <Text style={[styles.title, { textAlign: 'center', fontSize: 21 }]}>Device Ledger</Text>
        <Text style={[styles.mutedText, { textAlign: 'center', marginTop: -8, marginBottom: 18 }]}>
          モバイルアプリにログイン
        </Text>
        <Text style={styles.label}>メールアドレス</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <Text style={styles.label}>パスワード</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
        />
        {error && <Text style={styles.errorText}>{error}</Text>}
        <TouchableOpacity style={styles.button} onPress={() => void onSubmit()} disabled={submitting}>
          <Text style={styles.buttonText}>{submitting ? 'ログイン中…' : 'ログイン'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  )
}
