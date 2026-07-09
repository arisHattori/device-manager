import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import { ROLE_LABELS, type Group, type Role, type User } from '../types'

export function UsersPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api<User[]>('/users'),
  })

  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: () => api<Group[]>('/groups'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { role?: Role; group_id?: string | null } }) =>
      api(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['users'] }),
    onError: (err) => window.alert(err instanceof Error ? err.message : '更新に失敗しました'),
  })

  const onRoleChange = (user: User, role: Role) => {
    if (user.id === profile?.id && role !== 'admin') {
      if (!window.confirm('自分自身の管理者権限を外すと管理システムにアクセスできなくなります。続行しますか?')) {
        return
      }
    }
    updateMutation.mutate({ id: user.id, patch: { role } })
  }

  return (
    <div>
      <h1 className="page-title">利用者管理</h1>
      <p className="muted">利用者の権限(ロール)と所属グループを変更できます。利用者の追加はサインアップ経由で行われ、初期ロールは「社外利用者」です。</p>

      {usersQuery.isLoading ? (
        <div className="empty-state">読み込み中…</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>名前</th>
                <th>メールアドレス</th>
                <th>権限</th>
                <th>所属グループ</th>
                <th>登録日</th>
              </tr>
            </thead>
            <tbody>
              {(usersQuery.data ?? []).map((u) => (
                <tr key={u.id} style={{ cursor: 'default' }}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      value={u.role}
                      onChange={(e) => onRoleChange(u, e.target.value as Role)}
                      disabled={updateMutation.isPending}
                    >
                      {Object.entries(ROLE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={u.group_id ?? ''}
                      onChange={(e) =>
                        updateMutation.mutate({
                          id: u.id,
                          patch: { group_id: e.target.value || null },
                        })
                      }
                      disabled={updateMutation.isPending}
                    >
                      <option value="">未所属</option>
                      {(groupsQuery.data ?? []).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{u.created_at.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
