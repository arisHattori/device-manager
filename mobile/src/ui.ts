import { Platform, StyleSheet } from 'react-native'

// admin (Web) と揃えたインディゴ系デザイントークン
export const colors = {
  bg: '#f5f6fa',
  card: '#ffffff',
  border: '#e7e9f0',
  borderStrong: '#d7dae4',
  text: '#14161f',
  muted: '#6b7080',
  faint: '#9599a8',
  accent: '#5b5bf0',
  accentDark: '#4a4ae0',
  accentLight: '#eeeeff',
  danger: '#e5484d',
  dangerBg: '#fef1f1',
  successBg: '#e9f9f2',
  successText: '#1a9c6b',
  lendingBg: '#eaf1ff',
  lendingText: '#2563eb',
  retiredBg: '#eceef2',
  retiredText: '#6b7080',
  sidebarBg: '#15161f',
}

const shadow = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(20,22,31,0.06)' },
  default: {
    shadowColor: '#14161f',
    shadowOpacity: 0.06,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
}) as object

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 15,
    marginBottom: 10,
    ...shadow,
  },
  cardOverdue: {
    backgroundColor: colors.dangerBg,
    borderColor: '#f3c6c7',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  cardMeta: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 3,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 3,
    fontSize: 11.5,
    fontWeight: '700',
    overflow: 'hidden',
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
    marginBottom: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 5,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { boxShadow: '0 4px 14px -3px rgba(91,91,240,0.5)' } : {}),
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonSecondary: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    ...(Platform.OS === 'web' ? { boxShadow: 'none' } : {}),
  },
  buttonSecondaryText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  buttonDanger: {
    backgroundColor: colors.danger,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    marginBottom: 8,
    fontWeight: '500',
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
  },
  emptyState: {
    textAlign: 'center',
    color: colors.faint,
    paddingVertical: 48,
    fontSize: 13.5,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    gap: 3,
  },
  tabLabel: {
    fontSize: 11.5,
    color: colors.faint,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: '800',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.sidebarBg,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#fff',
    flex: 1,
    letterSpacing: -0.2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 16, 26, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 22,
  },
})
