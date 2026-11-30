export function PupFace({ size = 92, sleepy = false }: { size?: number; sleepy?: boolean }) {
  return (
    <svg class="pupface" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <ellipse cx="22" cy="42" rx="13" ry="24" fill="#8a5a2b" transform="rotate(18 22 42)" />
      <ellipse cx="78" cy="42" rx="13" ry="24" fill="#8a5a2b" transform="rotate(-18 78 42)" />
      <circle cx="50" cy="52" r="34" fill="#d99a55" />
      <ellipse cx="50" cy="66" rx="17" ry="13" fill="#fff3e3" />
      {sleepy ? (
        <g stroke="#1b130b" stroke-width="2.5" stroke-linecap="round" fill="none"><path d="M33 48q5 4 10 0" /><path d="M57 48q5 4 10 0" /></g>
      ) : (
        <g><circle cx="38" cy="48" r="4.5" fill="#1b130b" /><circle cx="62" cy="48" r="4.5" fill="#1b130b" /><circle cx="39.5" cy="46.5" r="1.4" fill="#fff" /><circle cx="63.5" cy="46.5" r="1.4" fill="#fff" /></g>
      )}
      <ellipse cx="50" cy="60" rx="6" ry="4.5" fill="#1b130b" />
      <path d="M44 69 Q50 74 56 69" stroke="#1b130b" stroke-width="2.5" fill="none" stroke-linecap="round" />
    </svg>
  );
}
