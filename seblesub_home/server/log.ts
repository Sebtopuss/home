/** "2026-12-20 23:41:05" in the add-on's time zone (Supervisor passes TZ), so log lines can be matched to events at home. */
export function stamp(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Prefix every console line with the time. Only for the real add-on; tests and the demo stay plain. */
export function timestampConsole(now: () => Date = () => new Date()) {
  for (const level of ['log', 'warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => original(stamp(now()), ...args);
  }
}
