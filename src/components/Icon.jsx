// Duotone icon library — professional, premium, business-grade
// Each icon has 2 layers: bg (filled, low opacity) + fg (outlined, full opacity)
// Sized 24x24 viewBox, scalable

const I = {
  // === Navigation ===
  inbox: {
    bg: <path d="M2 13h7l1 2h4l1-2h7v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z" />,
    fg: <path d="M22 13h-6l-2 3h-4l-2-3H2M5.45 5.11L2 13v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5l-3.45-7.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />,
  },
  calendar: {
    bg: <rect x="3" y="10" width="18" height="11" rx="2" />,
    fg: <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
  },
  list: {
    bg: <><circle cx="4" cy="6" r="1.5" /><circle cx="4" cy="12" r="1.5" /><circle cx="4" cy="18" r="1.5" /></>,
    fg: <><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/></>,
  },
  trending: {
    bg: <polygon points="1 18 8.5 10.5 13.5 15.5 23 6 23 12 13.5 21.5 8.5 16.5 1 24" opacity="0.2" />,
    fg: <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
  },
  zap: {
    bg: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />,
    fg: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />,
  },
  ticket: {
    bg: <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />,
    fg: <><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><line x1="13" y1="5" x2="13" y2="19" strokeDasharray="2 3"/></>,
  },
  target: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
  },
  bar: {
    bg: <><rect x="4" y="14" width="3" height="6" /><rect x="10.5" y="8" width="3" height="12" /><rect x="17" y="2" width="3" height="18" /></>,
    fg: <><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></>,
  },
  users: {
    bg: <><circle cx="9" cy="7" r="4" /><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2H3z" /></>,
    fg: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>,
  },
  user: {
    bg: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2H4z" /></>,
    fg: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
  },

  // === Actions ===
  plus: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
  },
  x: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
  },
  edit: {
    bg: <path d="M12 4 L20 12 L12 20 L4 12 Z" />,
    fg: <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
  },
  trash: {
    bg: <path d="M5 7v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7H5z" />,
    fg: <><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></>,
  },
  check: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <polyline points="20 6 9 17 4 12"/>,
  },
  alert: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
  },
  search: {
    bg: <circle cx="11" cy="11" r="8" />,
    fg: <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
  },
  flag: {
    bg: <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />,
    fg: <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></>,
  },
  clock: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
  },
  filter: {
    bg: <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />,
    fg: <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>,
  },
  arrowRight: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
  },
  send: {
    bg: <polygon points="22 2 15 22 11 13 2 9 22 2" />,
    fg: <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
  },
  star: {
    bg: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
    fg: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>,
  },
  shield: {
    bg: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
    fg: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>,
  },
  settings: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
  },
  log: {
    bg: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />,
    fg: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/></>,
  },
  'eye-off': {
    bg: <path d="M12 5C7 5 3 9 1 12c2 3 6 7 11 7s9-4 11-7c-2-3-6-7-11-7z" />,
    fg: <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>,
  },

  // === V10: Campaign-specific icons ===
  rocket: {
    bg: <path d="M4.5 16.5c-1.5 1.5-2 5.5-2 5.5s4-.5 5.5-2c.85-.85.85-2.15 0-3-.85-.85-2.15-.85-3 0z M14 6l4 4M14 14l4 4" />,
    fg: <><path d="M4.5 16.5c-1.5 1.5-2 5.5-2 5.5s4-.5 5.5-2c.85-.85.85-2.15 0-3-.85-.85-2.15-.85-3 0z"/><path d="M12 15c-3-1-3-1-5-3s-2-2-3-5c8-8 14-6 14-6s2 6-6 14z"/><path d="M9 12l2-2"/><circle cx="14" cy="10" r="1"/></>,
  },
  chart: {
    bg: <path d="M3 3v18h18 M7 14l3-3 4 4 5-5" />,
    fg: <><path d="M3 3v18h18"/><path d="M7 14l3-3 4 4 5-5"/><circle cx="7" cy="14" r="1.5"/><circle cx="14" cy="15" r="1.5"/><circle cx="19" cy="10" r="1.5"/></>,
  },
  timer: {
    bg: <circle cx="12" cy="14" r="8" />,
    fg: <><circle cx="12" cy="14" r="8"/><line x1="12" y1="9" x2="12" y2="14"/><line x1="9" y1="2" x2="15" y2="2"/><line x1="12" y1="2" x2="12" y2="4"/></>,
  },
  'flag-checkered': {
    bg: <path d="M4 21V4h7l1 2h8v9h-8l-1-2H4z" />,
    fg: <><line x1="4" y1="22" x2="4" y2="3"/><path d="M4 4h7l1 2h8v9h-8l-1-2H4"/><rect x="6" y="6" width="2" height="2" fill="currentColor" stroke="none"/><rect x="10" y="9" width="2" height="2" fill="currentColor" stroke="none"/><rect x="14" y="11" width="2" height="2" fill="currentColor" stroke="none"/></>,
  },
  gauge: {
    bg: <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z M12 12l4-4" />,
    fg: <><path d="M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0z"/><line x1="12" y1="12" x2="16" y2="8"/><circle cx="12" cy="12" r="2" fill="currentColor"/></>,
  },
  'shield-alert': {
    bg: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
    fg: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
  },
  layers: {
    bg: <polygon points="12 2 22 8.5 12 15 2 8.5 12 2" />,
    fg: <><polygon points="12 2 22 8.5 12 15 2 8.5 12 2"/><polyline points="2 15.5 12 22 22 15.5"/><polyline points="2 12 12 18.5 22 12"/></>,
  },
  fire: {
    bg: <path d="M8 14s-2-3 0-7c1 2 3 3 3 5 0-3 2-5 2-5s4 4 4 8a6 6 0 0 1-12 0 5 5 0 0 1 1-4z" />,
    fg: <><path d="M8.5 14.5C8.5 12 10 11 11 8.5c1 2 3 3 3 5.5"/><path d="M5 14a7 7 0 0 0 14 0c0-3-2-7-5-9 0 2-1 3-2 4-1-1-1-3-3-4-2 4-4 6-4 9z"/></>,
  },
  hourglass: {
    bg: <path d="M6 2h12v4l-4 6 4 6v4H6v-4l4-6-4-6V2z" />,
    fg: <><line x1="5" y1="2" x2="19" y2="2"/><line x1="5" y1="22" x2="19" y2="22"/><path d="M7 2v4l5 6 5-6V2"/><path d="M7 22v-4l5-6 5 6v4"/></>,
  },
  pulse: {
    bg: <path d="M2 12h4l3-9 4 18 3-9h6" />,
    fg: <path d="M2 12h4l3-9 4 18 3-9h6"/>,
  },
  'shopping-bag': {
    bg: <path d="M6 2 L3 6 L3 20 a2 2 0 0 0 2 2 h14 a2 2 0 0 0 2-2 V6 L18 2 z" />,
    fg: <><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></>,
  },
  video: {
    bg: <rect x="2" y="6" width="14" height="12" rx="2" />,
    fg: <><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></>,
  },
  store: {
    bg: <path d="M3 9l1-5h16l1 5v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9z M3 11v9h18v-9" />,
    fg: <><path d="M3 9l1-5h16l1 5v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9z"/><path d="M3 11v9h18v-9"/><rect x="9" y="14" width="6" height="6"/></>,
  },
  globe: {
    bg: <circle cx="12" cy="12" r="10" />,
    fg: <><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
  },
  'chevron-down': {
    bg: <polyline points="6 9 12 15 18 9" />,
    fg: <polyline points="6 9 12 15 18 9"/>,
  },
};

export default function Icon({ name, size = 18, duotone = true, ...props }) {
  const item = I[name];
  if (!item) return null;

  // Backward compat: if shape is JSX (old format), render as outline only
  if (!item.bg) {
    return (
      <svg
        width={size} height={size} viewBox="0 0 24 24"
        fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        {...props}
      >
        {item}
      </svg>
    );
  }

  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
      {...props}
    >
      {duotone && (
        <g fill="currentColor" fillOpacity="0.18" stroke="none">
          {item.bg}
        </g>
      )}
      {item.fg}
    </svg>
  );
}
