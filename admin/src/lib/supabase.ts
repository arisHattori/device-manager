import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321'
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

// 認証 (Supabase Auth) のみに使用する。データアクセスは全て FastAPI 経由。
export const supabase = createClient(url, anonKey)
