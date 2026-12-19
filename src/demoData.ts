import type { Announcement, AttendanceMap, AttendanceRecord, Song, StudentRecord } from './types';

// Generate a clean sample sheet music SVG data URI for immediate preview & printing
const SAMPLE_SHEET_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" fill="none">
  <rect width="800" height="560" fill="#FFFFFF"/>
  <text x="400" y="54" text-anchor="middle" font-family="Georgia, serif" font-size="26" font-weight="bold" fill="#0F172A">Memleketim — İki Sesli Koro Düzenlemesi</text>
  <text x="400" y="80" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#475569">Andante · 4/4 · La Minör (Örnek Nota Sayfası)</text>
  
  <!-- System 1: 1. Ses & 2. Ses -->
  <text x="36" y="148" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1D4ED8">1. Ses</text>
  <text x="36" y="238" font-family="sans-serif" font-size="12" font-weight="bold" fill="#B45309">2. Ses</text>
  <line x1="88" y1="120" x2="88" y2="255" stroke="#0F172A" stroke-width="2.5"/>

  <!-- Top Staff -->
  <g stroke="#334155" stroke-width="1.2">
    <line x1="88" y1="120" x2="750" y2="120"/>
    <line x1="88" y1="132" x2="750" y2="132"/>
    <line x1="88" y1="144" x2="750" y2="144"/>
    <line x1="88" y1="156" x2="750" y2="156"/>
    <line x1="88" y1="168" x2="750" y2="168"/>
  </g>
  <!-- Bottom Staff -->
  <g stroke="#334155" stroke-width="1.2">
    <line x1="88" y1="207" x2="750" y2="207"/>
    <line x1="88" y1="219" x2="750" y2="219"/>
    <line x1="88" y1="231" x2="750" y2="231"/>
    <line x1="88" y1="243" x2="750" y2="243"/>
    <line x1="88" y1="255" x2="750" y2="255"/>
  </g>
  <!-- Barlines -->
  <line x1="305" y1="120" x2="305" y2="255" stroke="#475569" stroke-width="1.2"/>
  <line x1="525" y1="120" x2="525" y2="255" stroke="#475569" stroke-width="1.2"/>
  <line x1="750" y1="120" x2="750" y2="255" stroke="#0F172A" stroke-width="2"/>

  <!-- Notes Voice 1 -->
  <g fill="#1E3A8A" stroke="#1E3A8A" stroke-width="2">
    <ellipse cx="145" cy="150" rx="7" ry="5"/><line x1="152" y1="150" x2="152" y2="112"/>
    <ellipse cx="195" cy="144" rx="7" ry="5"/><line x1="202" y1="144" x2="202" y2="106"/>
    <ellipse cx="245" cy="138" rx="7" ry="5"/><line x1="252" y1="138" x2="252" y2="100"/>
    <ellipse cx="345" cy="132" rx="7" ry="5"/><line x1="352" y1="132" x2="352" y2="96"/>
    <ellipse cx="405" cy="138" rx="7" ry="5"/><line x1="412" y1="138" x2="412" y2="102"/>
    <ellipse cx="465" cy="144" rx="7" ry="5"/><line x1="472" y1="144" x2="472" y2="108"/>
    <ellipse cx="575" cy="150" rx="8" ry="5.5" fill="none"/><line x1="583" y1="150" x2="583" y2="112"/>
    <ellipse cx="655" cy="156" rx="8" ry="5.5" fill="none"/><line x1="663" y1="156" x2="663" y2="118"/>
  </g>
  <!-- Notes Voice 2 -->
  <g fill="#92400E" stroke="#92400E" stroke-width="2">
    <ellipse cx="145" cy="249" rx="7" ry="5"/><line x1="152" y1="249" x2="152" y2="213"/>
    <ellipse cx="195" cy="243" rx="7" ry="5"/><line x1="202" y1="243" x2="202" y2="207"/>
    <ellipse cx="245" cy="237" rx="7" ry="5"/><line x1="252" y1="237" x2="252" y2="201"/>
    <ellipse cx="345" cy="231" rx="7" ry="5"/><line x1="352" y1="231" x2="352" y2="195"/>
    <ellipse cx="405" cy="237" rx="7" ry="5"/><line x1="412" y1="237" x2="412" y2="201"/>
    <ellipse cx="465" cy="243" rx="7" ry="5"/><line x1="472" y1="243" x2="472" y2="207"/>
    <ellipse cx="575" cy="249" rx="8" ry="5.5" fill="none"/><line x1="583" y1="249" x2="583" y2="213"/>
    <ellipse cx="655" cy="255" rx="8" ry="5.5" fill="none"/><line x1="663" y1="255" x2="663" y2="219"/>
  </g>

  <text x="145" y="190" font-family="sans-serif" font-size="12" fill="#1E293B">Bir baş - ka - dır be - nim mem - le - ke - tim...</text>

  <!-- System 2 -->
  <text x="36" y="348" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1D4ED8">1. Ses</text>
  <text x="36" y="438" font-family="sans-serif" font-size="12" font-weight="bold" fill="#B45309">2. Ses</text>
  <line x1="88" y1="320" x2="88" y2="455" stroke="#0F172A" stroke-width="2.5"/>
  <g stroke="#334155" stroke-width="1.2">
    <line x1="88" y1="320" x2="750" y2="320"/>
    <line x1="88" y1="332" x2="750" y2="332"/>
    <line x1="88" y1="344" x2="750" y2="344"/>
    <line x1="88" y1="356" x2="750" y2="356"/>
    <line x1="88" y1="368" x2="750" y2="368"/>
    <line x1="88" y1="407" x2="750" y2="407"/>
    <line x1="88" y1="419" x2="750" y2="419"/>
    <line x1="88" y1="431" x2="750" y2="431"/>
    <line x1="88" y1="443" x2="750" y2="443"/>
    <line x1="88" y1="455" x2="750" y2="455"/>
  </g>
  <line x1="415" y1="320" x2="415" y2="455" stroke="#475569" stroke-width="1.2"/>
  <line x1="744" y1="320" x2="744" y2="455" stroke="#0F172A" stroke-width="1.5"/>
  <line x1="750" y1="320" x2="750" y2="455" stroke="#0F172A" stroke-width="3.5"/>
  <text x="145" y="390" font-family="sans-serif" font-size="12" fill="#1E293B">Lay la la lay la la lay la la lay...</text>
  <text x="400" y="515" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#64748B">İki Sesli Koro Portalı · Ders ve Evde Prova Materyali</text>
</svg>
`)}`;

export const DEMO_SONGS: Song[] = [
  {
    id: 'demo-memleketim',
    title: 'Memleketim (İki Sesli Düzenleme)',
    composer: 'Fikret Şeneş · Koro Uyarlaması',
    tempoOrKey: 'La Minör · 4/4 · Andante',
    voice1Url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    voice2Url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    karaokeUrl: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
    sheetMusicUrl: SAMPLE_SHEET_SVG,
    sheetMusicType: 'image',
    sheetMusicName: 'Memleketim_2Sesli_Nota.svg',
    published: true,
    createdBy: 'demo-admin',
    lyricsBlocks: [
      {
        id: 'm1',
        voicePart: 'Ortak',
        text: 'Havasına suyuna taşına toprağına\nBin can feda bir tek dostuma',
      },
      {
        id: 'm2',
        voicePart: '1. Ses',
        text: 'Her köşesi cennetim ezilir yanar içim\nBir başkadır benim memleketim (ince oktavda)',
      },
      {
        id: 'm3',
        voicePart: '2. Ses',
        text: 'Ah memleketim, güzel yurdum benim\nBir başkadır benim memleketim (alt armoni)',
      },
      {
        id: 'm4',
        voicePart: 'Ortak',
        text: 'Lay la la lay la la lay la la lay\nBir başkadır benim memleketim',
      },
    ],
  },
  {
    id: 'demo-genclik-marsi',
    title: 'Gençlik Marşı (Dağ Başını Duman Almış)',
    composer: 'Selim Sırrı Tarcan · Ali Ulvi Elöve',
    tempoOrKey: 'Fa Majör · 2/4 · Marş Temposu',
    voice1Url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    voice2Url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    karaokeUrl: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
    sheetMusicUrl: '',
    sheetMusicType: 'none',
    sheetMusicName: '',
    published: true,
    createdBy: 'demo-admin',
    lyricsBlocks: [
      {
        id: 'g1',
        voicePart: '1. Ses',
        text: 'Dağ başını duman almış\nGümüş dere durmaz akar',
      },
      {
        id: 'g2',
        voicePart: '2. Ses',
        text: 'Güneş ufuktan şimdi doğar\nYürüyelim arkadaşlar (üçlü armoni eşliği)',
      },
      {
        id: 'g3',
        voicePart: 'Ortak',
        text: 'Sesimizi yer, gök, su dinlesin\nSert adımlarla her yer inlesin!',
      },
    ],
  },
  {
    id: 'demo-neseli-gunler',
    title: 'Neşeli Günler (Koro Kanonu)',
    composer: 'Türk Okul Müziği Repertuvarı',
    tempoOrKey: 'Do Majör · 4/4 · Allegro',
    voice1Url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    voice2Url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    karaokeUrl: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
    sheetMusicUrl: '',
    sheetMusicType: 'none',
    sheetMusicName: '',
    published: true,
    createdBy: 'demo-admin',
    lyricsBlocks: [
      {
        id: 'n1',
        voicePart: '1. Ses',
        text: 'Sabah güneşi doğarken okul bahçesine\nŞarkımız yükselir neşeyle gökyüzüne',
      },
      {
        id: 'n2',
        voicePart: '2. Ses',
        text: '(2 ölçü sonra kanon girişi)\nSabah güneşi doğarken okul bahçesine\nUyumla katılır ikinci ses ezgiye',
      },
      {
        id: 'n3',
        voicePart: 'Ortak',
        text: 'Birlikte söyleriz hep bir ağızdan\nMüzik eksik olmaz koromuzdan',
      },
    ],
  },
];

// Pre-hashed demo students (password hashes are non-reversible PBKDF2 placeholders for demo viewing)
export const DEMO_STUDENTS: StudentRecord[] = [
  {
    id: 'stu-101',
    ownerUid: 'demo-stu-101',
    fullName: 'Zeynep Demir',
    schoolNumber: '412',
    phone: '0532 410 12 34',
    className: '6/A',
    gender: 'Kız',
    voiceGroup: '1. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_101',
    passwordSalt: 'demosalt101',
  },
  {
    id: 'stu-102',
    ownerUid: 'demo-stu-102',
    fullName: 'Elif Kaya',
    schoolNumber: '518',
    phone: '0533 215 44 89',
    className: '6/B',
    gender: 'Kız',
    voiceGroup: '1. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_102',
    passwordSalt: 'demosalt102',
  },
  {
    id: 'stu-103',
    ownerUid: 'demo-stu-103',
    fullName: 'Kerem Yılmaz',
    schoolNumber: '309',
    phone: '0542 680 91 02',
    className: '7/A',
    gender: 'Erkek',
    voiceGroup: '2. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_103',
    passwordSalt: 'demosalt103',
  },
  {
    id: 'stu-104',
    ownerUid: 'demo-stu-104',
    fullName: 'Mert Arslan',
    schoolNumber: '624',
    phone: '0505 712 33 50',
    className: '7/C',
    gender: 'Erkek',
    voiceGroup: '2. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_104',
    passwordSalt: 'demosalt104',
  },
  {
    id: 'stu-105',
    ownerUid: 'demo-stu-105',
    fullName: 'Defne Çelik',
    schoolNumber: '205',
    phone: '0535 901 66 17',
    className: '5/A',
    gender: 'Kız',
    voiceGroup: '1. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_105',
    passwordSalt: 'demosalt105',
  },
  {
    id: 'stu-106',
    ownerUid: 'demo-stu-106',
    fullName: 'Emir Şahin',
    schoolNumber: '741',
    phone: '0544 330 78 21',
    className: '8/B',
    gender: 'Erkek',
    voiceGroup: '2. Ses',
    passwordHash: 'demo_placeholder_hash_not_for_login_106',
    passwordSalt: 'demosalt106',
  },
];

export function getIsoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayIsoDate(): string {
  return getIsoDateDaysAgo(0);
}

export const DEMO_ATTENDANCE_RECORDS: AttendanceRecord[] = [
  {
    id: getIsoDateDaysAgo(0),
    date: getIsoDateDaysAgo(0),
    title: 'Haftalık Koro Provası',
    records: {
      'stu-101': 'present',
      'stu-102': 'present',
      'stu-103': 'late',
      'stu-104': 'absent',
      'stu-105': 'present',
      'stu-106': 'excused',
    },
    notes: {
      'stu-103': '10 dk geç katıldı',
      'stu-106': 'Sınav mazereti (veli bilgisi var)',
    },
    createdBy: 'demo-admin',
    updatedAt: new Date().toISOString(),
  },
  {
    id: getIsoDateDaysAgo(7),
    date: getIsoDateDaysAgo(7),
    title: 'Bahar Konseri Ek Çalışma',
    records: {
      'stu-101': 'present',
      'stu-102': 'present',
      'stu-103': 'present',
      'stu-104': 'present',
      'stu-105': 'excused',
      'stu-106': 'present',
    },
    notes: {
      'stu-105': 'Sağlık raporu',
    },
    createdBy: 'demo-admin',
    updatedAt: new Date().toISOString(),
  },
  {
    id: getIsoDateDaysAgo(14),
    date: getIsoDateDaysAgo(14),
    title: 'Haftalık Koro Provası',
    records: {
      'stu-101': 'present',
      'stu-102': 'late',
      'stu-103': 'present',
      'stu-104': 'absent',
      'stu-105': 'present',
      'stu-106': 'present',
    },
    notes: {
      'stu-102': 'Spor antrenmanı sonrası geldi',
    },
    createdBy: 'demo-admin',
    updatedAt: new Date().toISOString(),
  },
  {
    id: getIsoDateDaysAgo(21),
    date: getIsoDateDaysAgo(21),
    title: 'İki Sesli Armoni Okuması',
    records: {
      'stu-101': 'present',
      'stu-102': 'present',
      'stu-103': 'present',
      'stu-104': 'present',
      'stu-105': 'present',
      'stu-106': 'absent',
    },
    notes: {},
    createdBy: 'demo-admin',
    updatedAt: new Date().toISOString(),
  },
];

export const DEMO_ATTENDANCE: AttendanceMap = Object.fromEntries(
  DEMO_ATTENDANCE_RECORDS.map((r) => [r.date, r.records])
);

export const DEMO_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'demo-ann-1',
    title: 'Ek Koro Provası — Perşembe 15:30',
    body: 'Bahar konseri öncesi tüm 1. Ses ve 2. Ses öğrencilerimizin Perşembe günü saat 15:30’da müzik sınıfında hazır bulunması rica olunur.',
    pinned: true,
    published: true,
    createdBy: 'demo-admin',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'demo-ann-2',
    title: 'Konser Kıyafet Hatırlatması',
    body: 'Konser günü beyaz gömlek/bluz ve siyah pantolon/etek giyilecektir. Notalarınızı siyah dosya içinde getiriniz.',
    pinned: false,
    published: true,
    createdBy: 'demo-admin',
    createdAt: new Date().toISOString(),
  },
];

