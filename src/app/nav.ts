export interface NavItem {
  to: string;
  label: string;
  /** Label is a Latin abbreviation and must render left to right. */
  latin?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'الرئيسية' },
  { to: '/designer', label: 'المصمّم' },
  { to: '/reactor', label: 'المفاعل' },
  { to: '/uvvis', label: 'UV-Vis', latin: true },
  { to: '/tem', label: 'TEM', latin: true },
  { to: '/compare', label: 'المقارنة' },
  { to: '/references', label: 'المراجع' },
];
