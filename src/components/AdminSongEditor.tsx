import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  FileText,
  Plus,
  Save,
  Split,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useChoir, type SongInput } from '../context/ChoirContext';
import type { LyricBlock, SheetMusicType, Song, VoicePart } from '../types';
import { sanitizeMediaUrl } from '../utils/security';

interface AdminSongEditorProps {
  initialSong?: Song | null;
  onClose: () => void;
}

type EditorItem =
  | {
      kind: 'duet';
      id: string;
      pairKey: string;
      voice1Text: string;
      voice2Text: string;
    }
  | {
      kind: 'single';
      id: string;
      voicePart: VoicePart;
      text: string;
    };

function makeShortKey(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function buildInitialEditorItems(blocks?: LyricBlock[]): EditorItem[] {
  if (!blocks || blocks.length === 0) {
    const pairKey = makeShortKey();
    return [
      {
        kind: 'duet',
        id: `duet-row-${pairKey}`,
        pairKey,
        voice1Text: '',
        voice2Text: '',
      },
    ];
  }

  const items: EditorItem[] = [];
  let i = 0;
  while (i < blocks.length) {
    const curr = blocks[i];
    const next = blocks[i + 1];

    if (curr.voicePart === '1. Ses' && next && next.voicePart === '2. Ses') {
      const match = /^duet-([a-zA-Z0-9]+)-1$/.exec(curr.id);
      const pairKey = match ? match[1] : makeShortKey();
      items.push({
        kind: 'duet',
        id: `duet-row-${pairKey}-${i}`,
        pairKey,
        voice1Text: curr.text,
        voice2Text: next.text,
      });
      i += 2;
    } else {
      items.push({
        kind: 'single',
        id: curr.id || `blk-${makeShortKey()}`,
        voicePart: curr.voicePart,
        text: curr.text,
      });
      i += 1;
    }
  }

  return items;
}

export const AdminSongEditor: React.FC<AdminSongEditorProps> = ({ initialSong, onClose }) => {
  const { saveSong, uploadSheetMusicFile } = useChoir();

  const [title, setTitle] = useState(initialSong?.title || '');
  const [composer, setComposer] = useState(initialSong?.composer || '');
  const [tempoOrKey, setTempoOrKey] = useState(initialSong?.tempoOrKey || '');
  const [voice1Url, setVoice1Url] = useState(initialSong?.voice1Url || '');
  const [voice2Url, setVoice2Url] = useState(initialSong?.voice2Url || '');
  const [karaokeUrl, setKaraokeUrl] = useState(initialSong?.karaokeUrl || '');
  const [sheetMusicUrl, setSheetMusicUrl] = useState(initialSong?.sheetMusicUrl || '');
  const [sheetMusicType, setSheetMusicType] = useState<SheetMusicType>(
    initialSong?.sheetMusicType || 'none'
  );
  const [sheetMusicName, setSheetMusicName] = useState(initialSong?.sheetMusicName || '');
  const [published, setPublished] = useState(initialSong ? initialSong.published : true);

  const [editorItems, setEditorItems] = useState<EditorItem[]>(() =>
    buildInitialEditorItems(initialSong?.lyricsBlocks)
  );

  const [saving, setSaving] = useState(false);
  const [uploadingSheet, setUploadingSheet] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');

  const addDuetBlock = () => {
    const pairKey = makeShortKey();
    setEditorItems((prev) => [
      ...prev,
      {
        kind: 'duet',
        id: `duet-row-${pairKey}`,
        pairKey,
        voice1Text: '',
        voice2Text: '',
      },
    ]);
  };

  const addSingleBlock = (voicePart: VoicePart) => {
    setEditorItems((prev) => [
      ...prev,
      {
        kind: 'single',
        id: `blk-${makeShortKey()}`,
        voicePart,
        text: '',
      },
    ]);
  };

  const updateDuetText = (id: string, field: 'voice1Text' | 'voice2Text', value: string) => {
    setEditorItems((prev) =>
      prev.map((item) =>
        item.kind === 'duet' && item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  const updateSingleBlock = (id: string, patch: { voicePart?: VoicePart; text?: string }) => {
    setEditorItems((prev) =>
      prev.map((item) =>
        item.kind === 'single' && item.id === id ? { ...item, ...patch } : item
      )
    );
  };

  const splitDuetBlock = (index: number) => {
    setEditorItems((prev) => {
      const target = prev[index];
      if (!target || target.kind !== 'duet') return prev;
      const replacement: EditorItem[] = [
        {
          kind: 'single',
          id: `blk-${makeShortKey()}`,
          voicePart: '1. Ses',
          text: target.voice1Text,
        },
        {
          kind: 'single',
          id: `blk-${makeShortKey()}`,
          voicePart: '2. Ses',
          text: target.voice2Text,
        },
      ];
      const copy = [...prev];
      copy.splice(index, 1, ...replacement);
      return copy;
    });
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= editorItems.length) return;
    setEditorItems((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeItem = (id: string) => {
    setEditorItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setWarning('');
    setUploadingSheet(true);
    try {
      const res = await uploadSheetMusicFile(initialSong?.id || `temp-${Date.now()}`, file);
      setSheetMusicUrl(res.url);
      setSheetMusicType(res.type);
      setSheetMusicName(res.name);
      if (res.storageWarning) {
        setWarning(res.storageWarning);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nota yüklenemedi.');
    } finally {
      setUploadingSheet(false);
      e.target.value = '';
    }
  };

  const handleSheetLinkChange = (val: string) => {
    setSheetMusicUrl(val);
    if (!val.trim()) {
      setSheetMusicType('none');
      setSheetMusicName('');
    } else if (/\.(png|jpg|jpeg|webp)(\?|$)/i.test(val)) {
      setSheetMusicType('image');
      setSheetMusicName('Harici Nota Görseli');
    } else {
      setSheetMusicType('pdf');
      setSheetMusicName('Bağlı PDF / Drive Notası');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Eser adı zorunludur.');
      return;
    }

    for (const [label, url] of [
      ['1. Ses Melodisi URL', voice1Url],
      ['2. Ses Melodisi URL', voice2Url],
      ['Karaoke / Eşlik Linki URL', karaokeUrl],
      ['Nota URL', sheetMusicUrl],
    ] as const) {
      if (url.trim() && !sanitizeMediaUrl(url)) {
        setError(`${label} geçerli bir https:// bağlantısı olmalıdır.`);
        return;
      }
    }

    const cleanedBlocks: LyricBlock[] = [];
    for (const item of editorItems) {
      if (item.kind === 'duet') {
        const v1 = item.voice1Text.trimEnd();
        const v2 = item.voice2Text.trimEnd();
        if (v1.trim().length > 0) {
          cleanedBlocks.push({
            id: `duet-${item.pairKey}-1`.slice(0, 64),
            voicePart: '1. Ses',
            text: v1,
          });
        }
        if (v2.trim().length > 0) {
          cleanedBlocks.push({
            id: `duet-${item.pairKey}-2`.slice(0, 64),
            voicePart: '2. Ses',
            text: v2,
          });
        }
      } else {
        const txt = item.text.trimEnd();
        if (txt.trim().length > 0) {
          cleanedBlocks.push({
            id: item.id.slice(0, 64),
            voicePart: item.voicePart,
            text: txt,
          });
        }
      }
    }

    if (cleanedBlocks.length > 120) {
      setError('Bir eserde en fazla 120 söz bloğu bulunabilir.');
      return;
    }

    const payload: SongInput = {
      title,
      composer,
      tempoOrKey,
      lyricsBlocks: cleanedBlocks,
      voice1Url,
      voice2Url,
      karaokeUrl,
      sheetMusicUrl,
      sheetMusicType: sheetMusicUrl.trim() ? sheetMusicType : 'none',
      sheetMusicName,
      published,
    };

    setSaving(true);
    try {
      await saveSong(payload, initialSong?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Eser kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-6 shadow-sm">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#0B2545] font-display">
            {initialSong ? 'Eseri Düzenle' : 'Yeni Koro Eseri Ekle'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kaydettiğiniz anda tüm öğrencilerin telefonunda güncellenir.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
          aria-label="Kapat"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {warning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {warning}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label htmlFor="song-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Eser Adı *
            </label>
            <input
              id="song-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Memleketim (İki Sesli)"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="song-composer" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Besteci / Düzenleme
            </label>
            <input
              id="song-composer"
              type="text"
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              placeholder="Örn: Fikret Şeneş · Koro"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="song-tempo" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ton / Ölçü / Tempo
            </label>
            <input
              id="song-tempo"
              type="text"
              value={tempoOrKey}
              onChange={(e) => setTempoOrKey(e.target.value)}
              placeholder="Örn: La Minör · 4/4 · Andante"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Structured Voice-Part Lyrics Editor */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B2545]">
                Koro Sözleri (Alt Alta Çift Ses veya Tekli Blok)
              </h3>
              <p className="text-xs text-slate-500">
                Aynı bölümde iki ses birden varsa “Çift Ses (Alt Alta)” ekleyin; öğrenciler her iki
                partiyi alt alta aynı sayfada görür.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addDuetBlock}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#002855] transition"
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Çift Ses (Alt Alta / Aynı Anda)</span>
              </button>
              <button
                type="button"
                onClick={() => addSingleBlock('1. Ses')}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#0B2545]/25 bg-[#0B2545]/5 px-3 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#0B2545]/10 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>1. Ses</span>
              </button>
              <button
                type="button"
                onClick={() => addSingleBlock('2. Ses')}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#C8102E]/25 bg-[#C8102E]/5 px-3 py-1.5 text-xs font-semibold text-[#9B0D24] hover:bg-[#C8102E]/10 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>2. Ses</span>
              </button>
              <button
                type="button"
                onClick={() => addSingleBlock('Ortak')}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ortak</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {editorItems.map((item, index) => {
              if (item.kind === 'duet') {
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#0B2545] px-2.5 py-1 text-[11px] font-bold text-white">
                          <Columns2 className="w-3 h-3" />
                          <span>Çift Ses (Alt Alta / Hizalı)</span>
                        </span>
                        <span className="text-xs text-slate-500">
                          Boşluk ve tire (----) hizalamasını doğrudan alt alta görün
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => splitDuetBlock(index)}
                          title="Tekli 1. Ses ve 2. Ses bloklarına ayır"
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <Split className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Ayır</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(index, -1)}
                          disabled={index === 0}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          aria-label="Yukarı taşı"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(index, 1)}
                          disabled={index === editorItems.length - 1}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          aria-label="Aşağı taşı"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                          aria-label="Bloğu sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="rounded-xl border border-slate-200 border-l-4 border-l-[#0B2545] bg-white p-3 space-y-1.5">
                        <label
                          htmlFor={`${item.id}-v1`}
                          className="inline-flex items-center rounded-md bg-[#0B2545] px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                        >
                          1. Ses Satırı
                        </label>
                        <textarea
                          id={`${item.id}-v1`}
                          rows={2}
                          wrap="off"
                          spellCheck={false}
                          value={item.voice1Text}
                          onChange={(e) => updateDuetText(item.id, 'voice1Text', e.target.value)}
                          placeholder="Örn: I ---------- need to  whis-------- per---,"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm leading-relaxed whitespace-pre overflow-x-auto text-[#0B2545] focus:border-[#0B2545] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="rounded-xl border border-slate-200 border-l-4 border-l-[#C8102E] bg-white p-3 space-y-1.5">
                        <label
                          htmlFor={`${item.id}-v2`}
                          className="inline-flex items-center rounded-md bg-[#C8102E] px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                        >
                          2. Ses Satırı
                        </label>
                        <textarea
                          id={`${item.id}-v2`}
                          rows={2}
                          wrap="off"
                          spellCheck={false}
                          value={item.voice2Text}
                          onChange={(e) => updateDuetText(item.id, 'voice2Text', e.target.value)}
                          placeholder="Örn: I need to whisper something to you."
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm leading-relaxed whitespace-pre overflow-x-auto text-[#B00E28] focus:border-[#C8102E] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border border-slate-200 p-3.5 space-y-2.5 ${
                    item.voicePart === '1. Ses'
                      ? 'border-l-4 border-l-[#0B2545] bg-[#0B2545]/[0.03]'
                      : item.voicePart === '2. Ses'
                        ? 'border-l-4 border-l-[#C8102E] bg-[#C8102E]/[0.03]'
                        : 'border-l-4 border-l-amber-500 bg-amber-50/45'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 bg-white rounded-lg border border-slate-200">
                      {(['1. Ses', '2. Ses', 'Ortak'] as VoicePart[]).map((vp) => (
                        <button
                          key={vp}
                          type="button"
                          onClick={() => updateSingleBlock(item.id, { voicePart: vp })}
                          className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold transition ${
                            item.voicePart === vp
                              ? vp === '1. Ses'
                                ? 'bg-[#0B2545] text-white'
                                : vp === '2. Ses'
                                  ? 'bg-[#C8102E] text-white'
                                  : 'bg-amber-600 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {vp}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveItem(index, -1)}
                        disabled={index === 0}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        aria-label="Yukarı taşı"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(index, 1)}
                        disabled={index === editorItems.length - 1}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        aria-label="Aşağı taşı"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        aria-label="Bloğu sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={item.text}
                    onChange={(e) => updateSingleBlock(item.id, { text: e.target.value })}
                    placeholder={`${item.voicePart} sözlerini buraya yazın...`}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-[#0B2545] focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Audio & Karaoke Links */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="v1-url" className="block text-xs font-semibold text-[#0B2545] mb-1.5">
              1. Ses Melodisi URL
            </label>
            <input
              id="v1-url"
              type="url"
              value={voice1Url}
              onChange={(e) => setVoice1Url(e.target.value)}
              placeholder="YouTube, Google Drive veya .mp3"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="v2-url" className="block text-xs font-semibold text-[#9B0D24] mb-1.5">
              2. Ses Melodisi URL
            </label>
            <input
              id="v2-url"
              type="url"
              value={voice2Url}
              onChange={(e) => setVoice2Url(e.target.value)}
              placeholder="YouTube, Google Drive veya .mp3"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="kar-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Karaoke / Eşlik Linki URL
            </label>
            <input
              id="kar-url"
              type="url"
              value={karaokeUrl}
              onChange={(e) => setKaraokeUrl(e.target.value)}
              placeholder="YouTube veya Google Drive"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Sheet Music (Nota) Section */}
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0B2545]" />
              <h3 className="text-sm font-bold text-[#0B2545]">Nota (Sheet Music) Ekleme</h3>
            </div>
            {sheetMusicUrl && (
              <button
                type="button"
                onClick={() => {
                  setSheetMusicUrl('');
                  setSheetMusicType('none');
                  setSheetMusicName('');
                }}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Notayı Kaldır
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Dosya Yükle (PNG, JPG, PDF — Firebase Storage)
              </label>
              <label className="min-h-[44px] inline-flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition">
                <Upload className="w-4 h-4" />
                <span>{uploadingSheet ? 'Yükleniyor...' : 'Bilgisayardan / Telefondan Nota Seç'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={handleSheetUpload}
                  disabled={uploadingSheet}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label htmlFor="sheet-url" className="block text-xs font-medium text-slate-600 mb-1.5">
                veya PDF / Google Drive Nota Bağlantısı Yapıştır
              </label>
              <input
                id="sheet-url"
                type="text"
                value={sheetMusicUrl}
                onChange={(e) => handleSheetLinkChange(e.target.value)}
                placeholder="https://drive.google.com/file/d/... veya PDF linki"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:outline-none"
              />
            </div>
          </div>

          {sheetMusicName && (
            <p className="text-xs text-emerald-700 font-medium">
              Eklenen nota: {sheetMusicName} ({sheetMusicType.toUpperCase()})
            </p>
          )}
        </div>

        {/* Publish Switch + Submit */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#0B2545] focus:ring-[#0B2545]"
            />
            <span>Öğrencilere Yayınla (Repertuvarda Göster)</span>
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingSheet}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] px-6 py-2 text-sm font-semibold text-white hover:bg-[#002855] transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Kaydediliyor...' : initialSong ? 'Değişiklikleri Kaydet' : 'Eseri Kaydet'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
