/** Icônes SVG professionnelles, portées à l'identique du fichier unique. Aucun emoji. */

const PATHS: Record<string, string> = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  check: '<path d="M4 12.5 9.5 18 20 6.5"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  layers: '<path d="m12 3 9.5 5L12 13 2.5 8z"/><path d="m2.5 13 9.5 5 9.5-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  play: '<path d="M7 4.8v14.4L19 12z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  x: '<path d="M5 5l14 14M19 5L5 19"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
  pause: '<path d="M7 4.8h3.6v14.4H7zM13.4 4.8H17v14.4h-3.6z"/>',
  headphones: '<path d="M4 15v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="7" rx="1.6"/><rect x="17" y="14" width="4" height="7" rx="1.6"/><path d="M19 21h-4"/>',
  download: '<path d="M12 3v11"/><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/><path d="M4 20h16"/>',
  share: '<path d="M12 3v12"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5 12v8h14v-8"/>',
  'plus-square': '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.5v2.5"/>',
  newspaper: '<path d="M4 5h13v14H6.5A2.5 2.5 0 0 1 4 16.5z"/><path d="M17 8h2.5a1.5 1.5 0 0 1 1.5 1.5V17a2 2 0 0 1-2 2h-2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bookmark: '<path d="M6 3.5h12V21l-6-4.2L6 21z"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 13.5V20a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20V8A1.5 1.5 0 0 1 5.5 6.5H11"/>',
  zap: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12z"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};

export function Icon({ name }: { name: string }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS[name] || '' }} />
  );
}

export function Chev() {
  return (
    <span className="chev">
      <svg viewBox="0 0 24 24" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: PATHS.chev }} />
    </span>
  );
}

/* Icône + teinte sobre par matière (fonds désaturés, pas d'arc-en-ciel). */
const SUBJ_STYLE = [
  { ic: '<path d="M12 6c-1.8-1.6-4.4-2.4-8-2.4v14.8c3.6 0 6.2.8 8 2.4 1.8-1.6 4.4-2.4 8-2.4V3.6c-3.6 0-6.2.8-8 2.4z"/><path d="M12 6v14.8"/>', bg: '#e9e4d8', fg: '#7a6234' },
  { ic: '<path d="M18 4H7l6 8-6 8h11"/>', bg: '#e2e8e4', fg: '#3f5a4c' },
  { ic: '<path d="M3 21h18"/><path d="M5 21v-8M9.7 21v-8M14.3 21v-8M19 21v-8"/><path d="m2.5 10 9.5-6 9.5 6z"/>', bg: '#eadfd2', fg: '#8a5f3a' },
  { ic: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.7 2.6 4 5.6 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.6-4-9s1.3-6.4 4-9z"/>', bg: '#dde8e2', fg: '#2e6650' },
  { ic: '<path d="M4 5h13v14H6.5A2.5 2.5 0 0 1 4 16.5z"/><path d="M17 8h2.5a1.5 1.5 0 0 1 1.5 1.5V17a2 2 0 0 1-2 2h-2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>', bg: '#e6e2d6', fg: '#6d6242' },
  { ic: '<path d="M3.5 17.5 9 11l3.5 3L20 6.5"/><path d="M14.5 6.5H20V12"/>', bg: '#e0e9df', fg: '#3c6b45' },
  { ic: '<path d="M12 3v18"/><path d="M5 21h14"/><path d="M12 6H5m7 0h7"/><path d="m5 6-2.5 6a3.6 3.6 0 0 0 5 0zM19 6l-2.5 6a3.6 3.6 0 0 0 5 0z"/>', bg: '#e8e0d9', fg: '#75584a' },
  { ic: '<path d="M12 21c-4.5-3.2-7-6.8-7-10.5A7 7 0 0 1 12 4a7 7 0 0 1 7 6.5C19 14.2 16.5 17.8 12 21z"/><path d="M12 21V9"/><path d="M12 13c-1.8 0-3.2-1-4-2.6M12 10.5c1.8 0 3.2-1 4-2.6"/>', bg: '#e2ecdd', fg: '#4a7038' },
  { ic: '<path d="M10 3h4"/><path d="M11 3v5.2L5.6 18a2.2 2.2 0 0 0 2 3.2h8.8a2.2 2.2 0 0 0 2-3.2L13 8.2V3"/><path d="M8 15h8"/>', bg: '#dde6e8', fg: '#3d5f6b' },
  { ic: '<circle cx="12" cy="12" r="9"/><path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" fill="currentColor" stroke="none" opacity=".28"/><circle cx="8.6" cy="9" r="1.1"/><circle cx="15.4" cy="9" r="1.1"/><path d="M8.8 15.2a4.6 4.6 0 0 0 6.4 0"/>', bg: '#ece1da', fg: '#8a5540' },
  { ic: '<rect x="7" y="7" width="10" height="10" rx="2"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx="1"/><path d="M10 7V3.5M14 7V3.5M10 20.5V17M14 20.5V17M7 10H3.5M7 14H3.5M20.5 10H17M20.5 14H17"/>', bg: '#e0e4e6', fg: '#45565e' },
  { ic: '<path d="M9.5 4a2.5 2.5 0 1 1 5 0v.5H20v5h-.5a2.5 2.5 0 1 0 0 5h.5V20h-5.5v-.5a2.5 2.5 0 1 1-5 0v.5H4v-5.5h.5a2.5 2.5 0 1 0 0-5H4v-5h5.5z"/>', bg: '#e4e2dc', fg: '#5c5a4e' },
];

export function SubjectIcon({ subject }: { subject: number }) {
  const s = SUBJ_STYLE[subject % SUBJ_STYLE.length];
  return (
    <span className="subj-ic" style={{ background: s.bg, color: s.fg }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: s.ic }} />
    </span>
  );
}

/** L'assistant formateur, avatar illustré validé par Albert. */
export function Avatar() {
  return (
    <div className="avatar" role="img" aria-label="Ton formateur">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="48" fill="#0a3d34" />
        <circle cx="50" cy="42" r="17" fill="#8a5a3b" />
        <path d="M33 40a17 17 0 0 1 34 0l-2-9a19 19 0 0 0-30 0z" fill="#1c1c1c" />
        <path d="M38 52a13 10 0 0 0 24 0l-3 8a12 9 0 0 1-18 0z" fill="#1c1c1c" />
        <circle cx="44" cy="42" r="2" fill="#1c1c1c" />
        <circle cx="56" cy="42" r="2" fill="#1c1c1c" />
        <path d="M45 49q5 3 10 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M18 92c4-16 16-24 32-24s28 8 32 24z" fill="#144a5e" />
        <path d="M44 70h12l-6 10z" fill="#f7f5ef" />
      </svg>
    </div>
  );
}
