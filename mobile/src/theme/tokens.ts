/**
 * Design tokens: same values as web (docs/conventions/ui.md, decisions T21),
 * implemented separately because mobile shares no code with web (Q1).
 * Screens use role tokens (colors.action, colors.price...), never raw hex values.
 */
export const palette = {
  primary50: '#E6F0FF',
  primary75: '#96C0FF',
  primary300: '#0065FF',
  primary400: '#0047B3',
  primary500: '#003E9C',
  secondary100: '#F7F9FC',
  secondary300: '#F2F5FA',
  secondary400: '#A9ACAF',
  ink50: '#E7E7E8',
  ink100: '#747577',
  ink200: '#38393C',
  ink300: '#0F1114',
  red50: '#F7EAE9',
  red300: '#AD2E24',
  yellow50: '#FFFBF0',
  yellow300: '#FED766',
  yellow400: '#B29747',
  white: '#FFFFFF',
} as const;

export const colors = {
  brand: palette.primary500,
  action: palette.primary300,
  actionHover: palette.primary400,
  actionSoft: palette.primary50,
  actionBorder: palette.primary75,
  bg: palette.secondary100,
  surface: palette.white,
  surfaceMuted: palette.secondary300,
  border: palette.ink50,
  borderInput: palette.secondary400,
  text: palette.ink300,
  textSecondary: palette.ink200,
  textMuted: palette.ink100,
  price: palette.red300,
  danger: palette.red300,
  dangerSoft: palette.red50,
  highlight: palette.yellow300,
  highlightSoft: palette.yellow50,
  vipDiamond: palette.red300,
  vipGold: palette.yellow400,
  vipGoldText: '#6E5A20',
  vipSilver: palette.primary300,
  vipNormal: palette.secondary400,
} as const;

export const radius = { sm: 8, md: 12, full: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Minimum touch target (docs/conventions/ui.md). */
export const touchTarget = 44;
