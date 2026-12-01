/** Small hand-made line icons, 24×24, stroke = currentColor. Unknown names fall back to "dot". */
const P: Record<string, string> = {
  home: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
  rooms: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  music: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  pup: 'M6 9c-2 0-3 3-2 6M18 9c2 0 3 3 2 6M6 9a6 6 0 0 1 12 0v4a6 6 0 0 1-12 0zM10 12h.01M14 12h.01M11 15.5h2',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .2-1.3-1.3L17 5l-3-1-1 2h-2L10 4 7 5l.2 2L6 8.3 4 8 3 11l2 1v0l-2 1 1 3 2-.2 1.3 1.3L7 19l3 1 1-2h2l1 2 3-1-.2-2 1.3-1.3 2 .3 1-3z',
  sofa: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2',
  cooking: 'M4 11h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM2 11h20M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3',
  bed: 'M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-8v5M7 12a1.5 1.5 0 1 0 0-.01',
  tree: 'M12 22v-6M12 3 6 11h3l-4 5h14l-4-5h3z',
  moon: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  auto: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4',
  power: 'M12 3v8M6.3 7a8 8 0 1 0 11.4 0',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
  fan: 'M12 12m-1.5 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M12 10.5C10 6 12 3 15 4s1 5-3 6.5M13.5 12c4.5-2 7.5 0 6.5 3s-5 1-6.5-3M12 13.5c2 4.5 0 7.5-3 6.5s-1-5 3-6.5M10.5 12C6 14 3 12 4 9s5-1 6.5 3',
  thermo: 'M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z',
  tv: 'M3 6h18v12H3zM8 21h8M12 18v3',
  speaker: 'M6 3h12v18H6zM12 15m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 7h.01',
  robot: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M8 5.5h8',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
  gauge: 'M4 18a8 8 0 1 1 16 0M12 18l4-6',
  door: 'M6 3h10v18H6zM16 21h3M13 12h.01',
  oven: 'M4 4h16v16H4zM4 9h16M8 6.5h.01M12 6.5h.01M16 6.5h.01M8 13h8v4H8z',
  table: 'M3 9h18M5 9v11M19 9v11M7 9l2-4h6l2 4',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  stairs: 'M3 20h5v-5h5v-5h5V5h3',
  desk: 'M3 10h18M5 10v10M19 10v10M14 10v5h5M7 4h6v6H7z',
  pc: 'M3 4h18v12H3zM8 20h8M12 16v4',
  gamepad: 'M7 8h10a4 4 0 0 1 4 4l.5 4a2.5 2.5 0 0 1-4.5 1.6L15.5 16h-7L7 17.6A2.5 2.5 0 0 1 2.5 16L3 12a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01',
  alarm: 'M12 13m-7 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 9v4l2.5 2M4 5l3-2M20 5l-3-2',
  dishwasher: 'M5 3h14v18H5zM5 7h14M8 5h.01M11 5h.01M12 14m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  printer: 'M4 3h16v4H4zM6 7v12M18 7v12M4 21h16M10 7v4l2 2 2-2V7M9 18h6',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 13.5m-3.5 0a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  playpause: 'M4 5l9 7-9 7zM15 5h2v14h-2zM19 5h2v14h-2z',
  next: 'M5 5l10 7-10 7zM18 5v14',
  prev: 'M19 5 9 12l10 7zM6 5v14',
  volume: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  remote: 'M8 2h8v20H8zM12 7m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M11 13h2M11 16h2',
  dock: 'M3 12 12 4l9 8M6 10v9h12v-9',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12l5 5L20 7',
  send: 'M4 12 20 4l-6 16-3-7z',
  search: 'M11 11m-7 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0M21 21l-5-5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  globe: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  shuffle: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3',
  repeat: 'M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3',
  dot: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
};

export const ICON_NAMES = ['home', 'sofa', 'cooking', 'bed', 'tree', 'moon', 'sun', 'film', 'power', 'star', 'bulb', 'plug', 'fan', 'thermo', 'tv', 'speaker', 'robot', 'sparkle', 'door', 'table', 'drop', 'stairs', 'oven', 'dishwasher', 'printer', 'alarm', 'desk', 'pc', 'gamepad', 'music', 'gauge'];

export function Icon({ name, size = 22, label }: { name: string; size?: number; label?: string }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden={label ? undefined : 'true'} role={label ? 'img' : undefined} aria-label={label}>
      <path d={P[name] ?? P.dot} />
    </svg>
  );
}

export const TYPE_ICON: Record<string, string> = {
  light: 'bulb', switch: 'plug', fan: 'fan', climate: 'thermo', tv: 'tv', media: 'speaker', vacuum: 'robot', oven: 'oven', dishwasher: 'dishwasher', printer: 'printer', alarm: 'alarm', pc: 'pc', console: 'gamepad',
  scene: 'sparkle', script: 'sparkle', sensor: 'gauge', binary_sensor: 'door',
};
