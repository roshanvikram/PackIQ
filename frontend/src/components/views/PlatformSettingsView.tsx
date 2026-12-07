import React, { useEffect, useState } from 'react';
import { Shield, Save, CheckCircle2, RotateCcw, AlertTriangle, Loader2 } from 'lucide-react';
import { authFetch } from '@/services/api';

const API = '/api';

export default function PlatformSettingsView() {
  const [settings, setSettings] = useState<any>(null);
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    authFetch(`${API}/settings/rules`).then((r) => r.json()).then((s) => { setSettings(s); setDraft(s.values); });
  useEffect(() => { load(); }, []);

  const save = async () => {
    setBusy(true); setStatus(null);
    try {
      const editable = Object.fromEntries(Object.keys(settings.fields).map((k) => [k, draft[k]]));
      const res = await authFetch(`${API}/settings/rules`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: editable, reason: reason || 'Threshold update' }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || 'Save failed');
      setSettings(body); setDraft(body.values);
      setStatus({ kind: 'ok', msg: `Saved. ${body.products_recalculated} products recalculated with the new thresholds.` });
    } catch (e: any) {
      setStatus({ kind: 'err', msg: e.message });
    } finally { setBusy(false); }
  };

  const reset = async () => {
    setBusy(true);
    const res = await authFetch(`${API}/settings/rules/reset`, { method: 'POST' });
    const body = await res.json();
    setSettings(body); setDraft(body.values); setBusy(false);
    setStatus({ kind: 'ok', msg: 'Thresholds reset to the PPWR defaults and the portfolio was recalculated.' });
  };

  if (!settings) {
    return <div className="flex items-center justify-center h-96 text-slate-500 text-xs"><Loader2 className="w-4 h-4 animate-spin mr-2" />Loading ruleset…</div>;
  }

  const fields = Object.entries(settings.fields) as [string, any][];
  const dirty = JSON.stringify(Object.fromEntries(fields.map(([k]) => [k, draft[k]]))) !==
    JSON.stringify(Object.fromEntries(fields.map(([k]) => [k, settings.values[k]])));

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider bg-white/70 text-slate-700 px-2 py-0.5 rounded">Ruleset administration</span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">Regulatory thresholds</h1>
        <p className="text-sm text-slate-500 mt-1">
          {settings.ruleset}. Changes apply to every module immediately, are saved on the server and logged in the audit trail.
        </p>
      </div>

      {status && (
        <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-2 ${status.kind === 'ok' ? 'bg-emerald-50/80 text-emerald-900 border border-emerald-200' : 'bg-rose-50/80 text-rose-900 border border-rose-200'}`}>
          {status.kind === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}{status.msg}
        </div>
      )}

      <div className="glass rounded-3xl p-6 space-y-6">
        <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2"><Shield className="w-4 h-4 text-teal-600" />Thresholds</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          {fields.map(([key, f]) => {
            const val = draft[key];
            const def = settings.defaults[key];
            const isPair = Array.isArray(val);
            const changed = JSON.stringify(val) !== JSON.stringify(def);
            return (
              <div key={key} className="p-4 rounded-2xl bg-white/50 border border-white">
                <label className="font-semibold text-slate-700 block mb-2">{f.label}</label>
                {isPair ? (
                  <div className="flex gap-2">
                    {['2030', '2040'].map((yr, i) => (
                      <div key={yr} className="flex-1">
                        <span className="text-[10px] text-slate-400 block mb-0.5">{yr}</span>
                        <input type="number" min={f.min} max={f.max} step="1" value={val[i]}
                          onChange={(e) => { const next = [...val]; next[i] = parseFloat(e.target.value); setDraft({ ...draft, [key]: next }); }}
                          className="w-full px-3 py-2 border rounded-xl text-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <input type="number" min={f.min} max={f.max} step="1" value={val}
                    onChange={(e) => setDraft({ ...draft, [key]: parseFloat(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-xl text-slate-800" />
                )}
                <span className={`text-[10px] mt-1.5 block ${changed ? 'text-amber-700 font-semibold' : 'text-slate-400'}`}>
                  PPWR default: {isPair ? `${def[0]}% / ${def[1]}%` : `${def}%`}{changed ? ' · customised' : ''}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col md:flex-row gap-3 md:items-end">
          <div className="flex-1">
            <label className="font-semibold text-slate-700 block mb-1 text-xs">Reason for change (audit trail)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Align with legal team interpretation"
              className="w-full px-3 py-2 border rounded-xl text-xs text-slate-800" />
          </div>
          <button onClick={reset} disabled={busy} className="neu px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-2 disabled:opacity-50">
            <RotateCcw className="w-3.5 h-3.5" />Reset to defaults
          </button>
          <button onClick={save} disabled={busy || !dirty} className="btn-aurora px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save & recalculate
          </button>
        </div>
      </div>

      <div className="glass rounded-2xl p-4 text-xs text-slate-500 leading-relaxed">
        Defaults follow Regulation (EU) 2025/40 as modelled by PACKIQ. Cosmetics and personal care are treated as
        non-contact-sensitive packaging (35% recycled-content target). Confirm interpretations with your legal team.
      </div>
    </div>
  );
}
