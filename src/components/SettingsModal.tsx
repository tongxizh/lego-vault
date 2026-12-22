import { useRef, useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { LegoSet } from '../types';
import { getRebrickableApiKey, setRebrickableApiKey } from '../lib/rebrickable';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { exportSetsToCsv, exportSetsToJson } from '../lib/storage';
import { t, type Lang } from '../lib/i18n';

interface SettingsModalProps {
  sets: LegoSet[];
  lang: Lang;
  storageMode: 'local' | 'supabase';
  userEmail: string | null;
  onClose: () => void;
  onImportJson: (jsonText: string) => Promise<void>;
  onClearLocal: () => Promise<void>;
  onRestoreDemo: () => Promise<void>;
  onAuthChanged: () => Promise<void>;
}

export function SettingsModal({
  sets,
  lang,
  storageMode,
  userEmail,
  onClose,
  onImportJson,
  onClearLocal,
  onRestoreDemo,
  onAuthChanged,
}: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(getRebrickableApiKey());
  const [savedKeyToast, setSavedKeyToast] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const allowPublicSignup = import.meta.env.VITE_ALLOW_SIGNUP === 'true';

  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleSaveApiKey(e: React.FormEvent) {
    e.preventDefault();
    setRebrickableApiKey(apiKey);
    setSavedKeyToast(true);
    setTimeout(() => setSavedKeyToast(false), 2500);
  }

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await onImportJson(text);
      setImportMsg(`Successfully imported collection from ${file.name}`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Import failed');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSupabaseAuth(mode: 'signin' | 'signup') {
    if (!supabase || !email.trim() || !password.trim()) return;
    setAuthLoading(true);
    setAuthStatus(null);
    try {
      const res =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (res.error) {
        setAuthStatus(res.error.message);
      } else {
        setAuthStatus(
          mode === 'signup'
            ? 'Account created! Check your inbox if email confirmation is enabled.'
            : 'Signed in! Syncing with Supabase PostgreSQL.'
        );
        await onAuthChanged();
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    await onAuthChanged();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">{t('settingsTitle', lang)}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {/* Storage Mode & Cloud Sync */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                {storageMode === 'supabase' ? (
                  <Cloud className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Database className="w-4 h-4 text-amber-600" />
                )}
                {t('dbSyncTitle', lang)}
              </h3>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                  storageMode === 'supabase'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {storageMode === 'supabase' ? 'Supabase Cloud (PostgreSQL)' : 'Local Browser Storage'}
              </span>
            </div>

            {isSupabaseConfigured ? (
              userEmail ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <p className="font-semibold text-emerald-900">Signed in as {userEmail}</p>
                    <p className="text-emerald-700 mt-0.5">
                      Changes sync live across phone & desktop via PostgreSQL.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('signOut', lang)}
                  </button>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                  <p className="text-xs text-slate-600">
                    Supabase is connected! Sign in to sync your PostgreSQL collection:
                  </p>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => handleSupabaseAuth('signin')}
                      className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                    >
                      {authLoading ? t('signingIn', lang) : t('signIn', lang)}
                    </button>
                    {allowPublicSignup && (
                      <button
                        type="button"
                        disabled={authLoading}
                        onClick={() => handleSupabaseAuth('signup')}
                        className="flex-1 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100"
                      >
                        Create Account
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">{t('privateVaultHint', lang)}</p>
                  {authStatus && <p className="text-xs text-slate-600">{authStatus}</p>}
                </div>
              )
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">Running in Phase 1 (Local MVP)</p>
                <p>
                  Data is saved in this browser. Ready for phone + desktop cloud sync? Run{' '}
                  <code className="px-1 py-0.5 rounded bg-slate-200 text-slate-800">
                    supabase/schema.sql
                  </code>{' '}
                  in your free Supabase project and add your keys to{' '}
                  <code className="px-1 py-0.5 rounded bg-slate-200 text-slate-800">.env.local</code>.
                </p>
              </div>
            )}
          </section>

          {/* Rebrickable API Key */}
          <section className="space-y-2.5 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#D01012]" />
                {t('rebrickableTitle', lang)}
              </h3>
              <a
                href="https://rebrickable.com/api/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#D01012] hover:underline inline-flex items-center gap-1 font-medium"
              >
                {t('getFreeKey', lang)} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-xs text-slate-500">
              Enables 1-click Auto-Fill of official set name, pieces, theme, year, and box art.
              <span className="block mt-1 text-slate-400">
                Tip: Add <code className="px-1 bg-slate-100 rounded text-slate-600">REBRICKABLE_API_KEY</code> in
                Vercel Environment Variables so it works permanently on phone & desktop without
                re-entering.
              </span>
            </p>
            <form onSubmit={handleSaveApiKey} className="flex gap-2">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste Rebrickable API key..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Save
              </button>
            </form>
            {savedKeyToast && (
              <p className="text-xs text-emerald-600 font-medium">Rebrickable key saved locally.</p>
            )}
          </section>

          {/* Export / Import Data (Data Scientist Friendly) */}
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t('exportBackupTitle', lang)}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => exportSetsToCsv(sets)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-semibold"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {t('exportCsv', lang)}
              </button>
              <button
                type="button"
                onClick={() => exportSetsToJson(sets)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
              >
                <Download className="w-4 h-4" />
                {t('downloadJson', lang)}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON Backup
              </button>

              {storageMode === 'local' && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await onRestoreDemo();
                      setImportMsg('Restored 4 sample LEGO sets.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Load Sample Sets
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearLocal();
                      setImportMsg('Cleared all local sets.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Local Data
                  </button>
                </>
              )}
            </div>
            {importMsg && <p className="text-xs text-slate-600">{importMsg}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
