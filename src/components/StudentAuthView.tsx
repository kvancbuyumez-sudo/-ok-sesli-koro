import React, { useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { GoogleAuthError, useChoir } from '../context/ChoirContext';
import { isFirebaseConfigured } from '../firebase';
import { ATTENDANCE_STATUS_META, type Gender, type VoiceGroup } from '../types';
import { SchoolLogo } from './SchoolLogo';

interface StudentAuthViewProps {
  onGuestBrowse?: () => void;
}

export const StudentAuthView: React.FC<StudentAuthViewProps> = ({ onGuestBrowse }) => {
  const { registerStudent, loginStudent } = useChoir();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register state
  const [fullName, setFullName] = useState('');
  const [schoolNumber, setSchoolNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [className, setClassName] = useState('');
  const [gender, setGender] = useState<Gender>('Kız');
  const [voiceGroup, setVoiceGroup] = useState<VoiceGroup>('1. Ses');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !loginPassword) {
      setError('Lütfen okul numaranızı (veya telefonunuzu) ve şifrenizi girin.');
      return;
    }
    setLoading(true);
    try {
      await loginStudent(identifier, loginPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 3) {
      setError('Lütfen adınızı ve soyadınızı eksiksiz girin.');
      return;
    }
    if (!schoolNumber.trim()) {
      setError('Okul numarası zorunludur.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Lütfen geçerli bir cep telefonu numarası girin (ör. 0532 123 45 67).');
      return;
    }
    if (!className.trim()) {
      setError('Lütfen sınıfınızı girin (ör. 6/A).');
      return;
    }
    if (regPassword.length < 6) {
      setError('Şifreniz en az 6 karakter olmalıdır.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setError('Girdiğiniz şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setLoading(true);
    try {
      await registerStudent({
        fullName,
        schoolNumber,
        phone,
        className,
        gender,
        voiceGroup,
        password: regPassword,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt işlemi başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Info Column (TED Kayseri Navy Identity) */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-[#0B2545] text-white p-6 sm:p-8 border border-[#002855]">
          <div>
            <div className="flex items-center gap-3.5 mb-5">
              <SchoolLogo size="lg" variant="inverted" />
              <div>
                <p className="text-xs font-semibold text-amber-300 tracking-wide">
                  TED KAYSERİ KOLEJİ
                </p>
                <p className="text-sm font-medium text-slate-200">
                  İki Sesli Koro Portalı
                </p>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold font-display leading-tight text-white">
              Evde Prova ve Repertuvar Merkezi
            </h1>
            <p className="mt-3 text-sm text-slate-200 leading-relaxed">
              Ses grubuna göre vurgulanan şarkı sözlerini takip et, 1. ve 2. ses melodilerini
              dinle ve ders notalarına telefonundan anında ulaş.
            </p>

            <div className="mt-6 space-y-3 text-sm text-slate-100 border-t border-white/15 pt-5">
              <div className="flex items-start gap-2.5">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-sky-300 shrink-0" />
                <span>
                  <strong className="text-white">1. Ses &amp; 2. Ses Ayrımı:</strong> Sadece kendi
                  partini anında gör ve çalış.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-[#C8102E] shrink-0" />
                <span>
                  <strong className="text-white">Eşlik ve Melodiler:</strong> Hem kendi ses kaydın
                  hem de karaoke altyapısı tek ekranda.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-amber-300 shrink-0" />
                <span>
                  <strong className="text-white">Gizlilik Koruması:</strong> Telefon numaran ve
                  şifren diğer öğrencilerle paylaşılmaz.
                </span>
              </div>
            </div>
          </div>

          {onGuestBrowse && (
            <div className="mt-6 pt-5 border-t border-white/15">
              <button
                type="button"
                onClick={onGuestBrowse}
                className="w-full min-h-[44px] rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15 transition"
              >
                Kayıt Olmadan Repertuvara Göz At
              </button>
            </div>
          )}
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
          {/* Segmented Mode Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#0B2545] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0B2545]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Öğrenci Girişi</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#0B2545] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0B2545]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Yeni Kayıt</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-[#C8102E]/30 bg-[#C8102E]/5 px-4 py-3 text-sm text-[#9B0D24]"
            >
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Okul Numarası veya Cep Telefonu
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Örn: 412 veya 0532 123 45 67"
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Şifre
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Şifrenizi girin"
                    className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] pl-4 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-[#0B2545]"
                    aria-label={showLoginPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] active:scale-[0.99] transition disabled:opacity-50"
              >
                {loading ? 'Giriş Yapılıyor...' : 'Giriş Yap'}
              </button>

              <p className="text-xs text-slate-500 text-center pt-1">
                Henüz hesabın yok mu?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="font-semibold text-[#C8102E] underline underline-offset-2"
                >
                  Yeni Kayıt Oluştur
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Ad Soyad
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Örn: Zeynep Demir"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-school-no"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Okul Numarası
                  </label>
                  <input
                    id="reg-school-no"
                    type="text"
                    inputMode="numeric"
                    required
                    value={schoolNumber}
                    onChange={(e) => setSchoolNumber(e.target.value)}
                    placeholder="Örn: 412"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm font-mono text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Cep Telefonu Numarası
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm font-mono text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-class"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Sınıf
                  </label>
                  <input
                    id="reg-class"
                    type="text"
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Örn: 6/A"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-sm font-medium text-slate-700 mb-1.5">Cinsiyet</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Kız', 'Erkek'] as Gender[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                          gender === g
                            ? 'border-[#0B2545] bg-[#0B2545] text-white'
                            : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-700 mb-1.5">Ses Grubu</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['1. Ses', '2. Ses'] as VoiceGroup[]).map((vg) => (
                      <button
                        key={vg}
                        type="button"
                        onClick={() => setVoiceGroup(vg)}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                          voiceGroup === vg
                            ? vg === '1. Ses'
                              ? 'border-[#0B2545] bg-[#0B2545] text-white'
                              : 'border-[#C8102E] bg-[#C8102E] text-white'
                            : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {vg}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-pass"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Şifre Oluştur (En az 6 karakter)
                  </label>
                  <div className="relative">
                    <input
                      id="reg-pass"
                      type={showRegPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] pl-3.5 pr-11 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPass((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500"
                      aria-label={showRegPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-pass-confirm"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Şifre Tekrar
                  </label>
                  <input
                    id="reg-pass-confirm"
                    type={showRegPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPasswordConfirm}
                    onChange={(e) => setRegPasswordConfirm(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] active:scale-[0.99] transition disabled:opacity-50"
              >
                {loading ? 'Hesap Oluşturuluyor...' : 'Kayıt Ol ve Giriş Yap'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export const StudentProfileView: React.FC = () => {
  const {
    studentSession,
    logoutStudent,
    updateStudentProfile,
    changeStudentPassword,
    linkStudentWithGoogle,
    getStudentAttendanceSummary,
    isCloudConnected,
  } = useChoir();

  const [fullName, setFullName] = useState(studentSession?.fullName || '');
  const [phone, setPhone] = useState(studentSession?.phone || '');
  const [className, setClassName] = useState(studentSession?.className || '');
  const [voiceGroup, setVoiceGroup] = useState<VoiceGroup>(studentSession?.voiceGroup || '1. Ses');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [googleErr, setGoogleErr] = useState('');
  const [googleNeedsNewTab, setGoogleNeedsNewTab] = useState(false);

  if (!studentSession) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr('');
    setProfileMsg('');
    if (fullName.trim().length < 2 || !className.trim() || phone.replace(/\D/g, '').length < 7) {
      setProfileErr('Lütfen ad soyad, sınıf ve geçerli bir telefon numarası girin.');
      return;
    }
    try {
      await updateStudentProfile({ fullName, phone, className, voiceGroup });
      setProfileMsg('Profil bilgileriniz güncellendi.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Güncelleme başarısız.');
    }
  };

  const handleChangePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassErr('');
    setPassMsg('');
    if (newPassword.length < 6) {
      setPassErr('Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    try {
      await changeStudentPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPassMsg('Şifreniz başarıyla değiştirildi.');
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : 'Şifre değiştirilemedi.');
    }
  };

  const handleGoogleSync = async () => {
    setProfileErr('');
    setGoogleErr('');
    setGoogleNeedsNewTab(false);
    setSyncingGoogle(true);
    try {
      await linkStudentWithGoogle();
      setProfileMsg('Profiliniz Google hesabınızla buluta senkronize edildi.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google bağlantısı başarısız.';
      setGoogleErr(msg);
      setProfileErr(msg);
      if (err instanceof GoogleAuthError && err.needsNewTab) {
        setGoogleNeedsNewTab(true);
      }
    } finally {
      setSyncingGoogle(false);
    }
  };

  const attendanceSummary = getStudentAttendanceSummary(studentSession.id);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-28 md:pb-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2545] font-display">{studentSession.fullName}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Okul No: <span className="font-mono font-medium">{studentSession.schoolNumber}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{studentSession.className}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span
              className={
                studentSession.voiceGroup === '1. Ses'
                  ? 'font-bold text-[#0B2545]'
                  : 'font-bold text-[#C8102E]'
              }
            >
              {studentSession.voiceGroup}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={logoutStudent}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>Çıkış Yap</span>
        </button>
      </div>

      {/* Cloud Sync Option */}
      {isFirebaseConfigured && !studentSession.syncedToCloud && (
        <div className="rounded-2xl border border-[#0B2545]/20 bg-[#0B2545]/5 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545]">Bulut Yedekleme (Opsiyonel)</h2>
              <p className="text-xs text-slate-700 mt-0.5">
                Farklı cihazlardan da profilinize erişmek için Google hesabınızı bağlayabilirsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoogleSync}
              disabled={syncingGoogle}
              className="min-h-[44px] shrink-0 rounded-xl bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white hover:bg-[#002855] transition disabled:opacity-50"
            >
              {syncingGoogle ? 'Bağlanıyor...' : 'Google Hesabı ile Eşitle'}
            </button>
          </div>

          {googleErr && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs sm:text-sm text-rose-900 space-y-2.5"
            >
              <p className="leading-relaxed">{googleErr}</p>
              {googleNeedsNewTab && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#002855] transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Uygulamayı Yeni Sekmede Aç</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {studentSession.syncedToCloud && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Profiliniz bulut hesabınızla senkronize durumda.</span>
        </div>
      )}

      {/* Read-Only Student Attendance Summary */}
      <section
        aria-label="Katılım ve Devamsızlık Özeti"
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-[#C8102E] shrink-0" />
            <h2 className="text-base font-bold text-[#0B2545]">
              Katılım / Devamsızlık Özeti
            </h2>
          </div>
          <span className="text-xs text-slate-500">Salt Okunur</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3">
            <p className="text-xs font-medium text-slate-500">Toplam Prova</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0B2545] mt-0.5">
              {attendanceSummary.total}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
            <p className="text-xs font-semibold text-emerald-800">Katıldığı</p>
            <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {attendanceSummary.present + attendanceSummary.late}
            </p>
          </div>
          <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3">
            <p className="text-xs font-semibold text-[#9B0D24]">Devamsızlık</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#C8102E] mt-0.5">
              {attendanceSummary.absent}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B2545]/5 border border-[#0B2545]/20 p-3">
            <p className="text-xs font-semibold text-[#0B2545]">Katılım Oranı</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0B2545] mt-0.5">
              %{attendanceSummary.attendanceRate}
            </p>
          </div>
        </div>

        {(attendanceSummary.excused > 0 || attendanceSummary.late > 0) && (
          <p className="text-xs text-slate-600 font-mono tabular-nums">
            Detay: {attendanceSummary.present} Geldi · {attendanceSummary.late} Geç ·{' '}
            {attendanceSummary.excused} İzinli · {attendanceSummary.absent} Gelmedi
          </p>
        )}

        <div className="border-t border-slate-100 pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Son 4 Haftalık Yoklama Durumu
          </h3>

          {attendanceSummary.recentRecords.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-3">
              Henüz size ait kayıtlı bir yoklama bulunmuyor.
            </p>
          ) : (
            <div className="space-y-2">
              {attendanceSummary.recentRecords.map((rec) => {
                const meta = ATTENDANCE_STATUS_META[rec.status];
                const parts = rec.date.split('-');
                const formattedDate =
                  parts.length === 3
                    ? new Date(
                        Number(parts[0]),
                        Number(parts[1]) - 1,
                        Number(parts[2])
                      ).toLocaleDateString('tr-TR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : rec.date;
                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{rec.title}</p>
                      <p className="text-xs text-slate-500 font-mono">{formattedDate}</p>
                      {rec.note && (
                        <p className="text-xs text-slate-600 mt-0.5 italic">{rec.note}</p>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold shrink-0 ${meta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0B2545]">Profil Bilgilerim</h2>
          {profileErr && (
            <p className="text-xs text-[#9B0D24] bg-[#C8102E]/5 border border-[#C8102E]/30 rounded-lg px-3 py-2">
              {profileErr}
            </p>
          )}
          {profileMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {profileMsg}
            </p>
          )}

          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-600 mb-1">
              Ad Soyad
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-class" className="block text-xs font-medium text-slate-600 mb-1">
                Sınıf
              </label>
              <input
                id="prof-class"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-600 mb-1">
                Cep Telefonu
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm font-mono text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 mb-1.5">Ses Grubu</span>
            <div className="grid grid-cols-2 gap-2">
              {(['1. Ses', '2. Ses'] as VoiceGroup[]).map((vg) => (
                <button
                  key={vg}
                  type="button"
                  onClick={() => setVoiceGroup(vg)}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                    voiceGroup === vg
                      ? vg === '1. Ses'
                        ? 'border-[#0B2545] bg-[#0B2545] text-white'
                        : 'border-[#C8102E] bg-[#C8102E] text-white'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
                  }`}
                >
                  {vg}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#002855] transition"
          >
            Bilgileri Güncelle
          </button>
        </form>

        {/* Password Change Form */}
        <form
          onSubmit={handleChangePass}
          className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0B2545]" />
            <h2 className="text-base font-bold text-[#0B2545]">Şifre Değiştir</h2>
          </div>

          {passErr && (
            <p className="text-xs text-[#9B0D24] bg-[#C8102E]/5 border border-[#C8102E]/30 rounded-lg px-3 py-2">
              {passErr}
            </p>
          )}
          {passMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {passMsg}
            </p>
          )}

          <div>
            <label htmlFor="cur-pass" className="block text-xs font-medium text-slate-600 mb-1">
              Mevcut Şifre
            </label>
            <input
              id="cur-pass"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-pass" className="block text-xs font-medium text-slate-600 mb-1">
              Yeni Şifre (En az 6 karakter)
            </label>
            <input
              id="new-pass"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl border border-[#0B2545] bg-white text-[#0B2545] text-sm font-semibold hover:bg-[#0B2545]/5 transition"
          >
            Şifreyi Güncelle
          </button>
        </form>
      </div>
    </div>
  );
};
