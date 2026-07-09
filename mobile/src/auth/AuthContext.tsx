import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { User } from '../types'

interface AuthState {
  session: Session | null
  profile: User | null
  loading: boolean
  /** ロールに応じた画面分岐 (UI表示の制御のみ。実権限はAPI+RLS側で担保) */
  isOperator: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      if (!newSession) {
        setProfile(null)
        setLoading(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    let cancelled = false
    setLoading(true)
    api<User>('/users/me')
      .then((me) => {
        if (!cancelled) setProfile(me)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [session])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        throw new Error('メールアドレスまたはパスワードが正しくありません')
      }
      throw new Error(`認証サーバーに接続できません: ${error.message}`)
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  // 内部メンバー(member)は全員 運用担当者向け画面 を利用できる (CLAUDE.md ロール区分の運用)
  const isOperator = profile?.role === 'admin' || profile?.role === 'member'

  return (
    <AuthContext.Provider value={{ session, profile, loading, isOperator, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
