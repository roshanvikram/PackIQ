import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import {
  Recycle, ArrowRight, Eye, EyeOff, Loader2, AlertCircle, ShieldCheck, ScanEye, Sliders, FileCheck2,
  ShieldAlert, Flame, Truck, CheckCircle2, Lock, Sparkles, UploadCloud, Wand2, BadgeCheck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { fetchDemoUsers, fetchPublicStats } from '@/services/api';

type Mode = 'signin' | 'signup';

const ROLES = ['Packaging Engineer', 'Packaging Lead', 'Compliance Officer', 'Sustainability Lead', 'Procurement', 'Executive'];

const FEATURES = [
  { icon: FileCheck2, title: 'PPWR rule engine', text: 'Every product checked against Regulation (EU) 2025/40 — recyclability grade, recycled content, empty space and documentation — with the calculation shown.' },
  { icon: ShieldAlert, title: 'Data quality engine', text: 'Finds ERP vs supplier weight conflicts, unverified recycled-content claims, sorting disruptors and expired certificates. Findings close themselves when data is fixed.' },
  { icon: Wand2, title: 'Eco-design optimiser', text: 'Applies the fixes one at a time and measures each: disruptor removal, PCR to target, right-sized packs — circularity, carbon and cost.' },
  { icon: ScanEye, title: 'Vision AI', text: 'Upload packaging photos: colours, shape and dark-pigment share are measured from the pixels and combined with your digital twin.' },
  { icon: Flame, title: 'Carbon & cost', text: 'Cradle-to-gate packaging carbon and material cost per component, scaled by annual volume.' },
  { icon: Truck, title: 'Supplier evidence', text: 'Certificates judged by their real expiry date, with alerts before they lapse and a technical dossier export per product.' },
];

const STEPS = [
  { icon: UploadCloud, title: 'Import', text: 'Upload BOM spreadsheets and supplier declarations. Rows with missing weights are rejected, never guessed.' },
  { icon: ShieldCheck, title: 'Assess', text: 'Every product is scored live from its components — no stored, stale numbers.' },
  { icon: Sliders, title: 'Optimise', text: 'Test design changes in the simulator or let the optimiser propose them.' },
  { icon: BadgeCheck, title: 'Document', text: 'Review findings with an audit trail and export the technical dossier.' },
];

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s; // 0..4
}

export default function HomePage({ initialMode = 'signin' }: { initialMode?: Mode }) {
  const router = useRouter();
  const { login, signup, loginAsDemoUser, sessionNotice } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [form, setForm] = useState({ name: '', email: '', company: '', role: ROLES[0], password: '' });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [demoUsers, setDemoUsers] = useState<any[]>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setMode(initialMode); }, [initialMode]);
  useEffect(() => {
    fetchPublicStats().then(setStats).catch(() => setStats(null));
    fetchDemoUsers().then(setDemoUsers).catch(() => setDemoUsers([]));
  }, []);

  const pwScore = strength(form.password);
  const pwOk = form.password.length >= 8 && /[A-Za-z]/.test(form.password) && /\d/.test(form.password);
  const canSubmit = useMemo(() => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()) || !form.password) return false;
    if (mode === 'signup') return form.name.trim().length > 1 && pwOk;
    return true;
  }, [form, mode, pwOk]);

  const goTo = (m: Mode) => {
    setMode(m); setError('');
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => emailRef.current?.focus(), 350);
  };

  const done = () => router.replace('/');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy('form'); setError('');
    try {
      if (mode === 'signin') await login(form.email.trim(), form.password);
      else await signup({ name: form.name.trim(), email: form.email.trim(), company: form.company.trim(), role: form.role, password: form.password });
      done();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
      setForm((f) => ({ ...f, password: '' }));
    } finally { setBusy(null); }
  };

  const demo = async (email: string) => {
    setBusy(email); setError('');
    try { await loginAsDemoUser(email); done(); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(null); }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  const v = (x: any, suffix = '') => (stats && x !== undefined && x !== null ? `${x}${suffix}` : '—');
  const readiness = stats?.status_distribution as number[] | undefined;
  const total = readiness ? readiness.reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="relative min-h-screen bg-slate-950 text-white font-sans overflow-x-hidden">
      <div className="aurora-dark"><span /></div>

      {/* NAV */}
      <nav className="fixed top-0 inset-x-0 z-50 border-b border-white/[0.06] bg-slate-950/60 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl btn-aurora flex items-center justify-center"><Recycle className="w-5 h-5" /></span>
            <span className="font-display font-extrabold text-lg tracking-tight">PACKIQ <span className="text-teal-300">AI</span></span>
          </a>
          <div className="hidden md:flex items-center gap-8 text-sm text-slate-400">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#trust" className="hover:text-white">Security</a>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => goTo('signin')} className="text-sm text-slate-300 hover:text-white px-3 py-2">Sign in</button>
            <button onClick={() => goTo('signup')} className="text-sm btn-aurora px-4 py-2 rounded-xl font-semibold">Get started</button>
          </div>
        </div>
      </nav>

      {/* HERO + AUTH */}
      <section id="top" className="pt-28 lg:pt-32 pb-16 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-14 items-center">
          <div>
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-200 bg-white/[0.05] border border-white/10 rounded-full px-3 py-1.5">
              <Sparkles className="w-3.5 h-3.5" />PPWR (EU) 2025/40 readiness
            </span>
            <h1 className="font-display mt-5 text-4xl sm:text-5xl xl:text-6xl font-extrabold leading-[1.05] tracking-tight">
              Packaging compliance,<br /><span className="text-aurora">calculated — not guessed.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              PACKIQ turns BOM spreadsheets and supplier evidence into a live digital twin of every pack — recyclability grade,
              recycled content, carbon and PPWR status, with every number traceable to its source.
            </p>

            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl">
              {[
                { k: 'Products', val: v(stats?.products_assessed) },
                { k: 'Avg circularity', val: v(stats?.average_circularity) },
                { k: 'Carbon / yr', val: v(stats?.annual_carbon_tonnes, ' t') },
                { k: 'Detection recall', val: v(stats?.benchmark?.detection_recall_pct, '%') },
              ].map((s) => (
                <div key={s.k} className="rounded-2xl bg-white/[0.04] border border-white/[0.08] px-3 py-3 backdrop-blur">
                  <div className="font-display text-xl font-bold">{s.val}</div>
                  <div className="text-[11px] text-slate-400">{s.k}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Live figures from the demo workspace on this server.</p>

            {readiness && total > 0 && (
              <div className="mt-6 max-w-xl">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1.5">
                  <span>2030 readiness across the demo portfolio</span><span>{readiness[0]} of {total} ready</span>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden flex bg-white/5">
                  {readiness.map((n, i) => (
                    <div key={i} style={{ width: `${(n / total) * 100}%`, background: ['#10b981', '#f59e0b', '#f43f5e'][i] }} />
                  ))}
                </div>
                <div className="flex gap-4 mt-1.5 text-[10.5px] text-slate-500">
                  <span><i className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" />Compliant</span>
                  <span><i className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1" />At risk</span>
                  <span><i className="inline-block w-2 h-2 rounded-full bg-rose-500 mr-1" />Non-compliant</span>
                </div>
              </div>
            )}
          </div>

          {/* AUTH CARD */}
          <div ref={cardRef} id="auth" className="relative">
            <div className="absolute -inset-px rounded-[28px] bg-gradient-to-br from-emerald-400/50 via-cyan-400/20 to-violet-400/50 blur-[1px]" />
            <div className="relative rounded-[28px] bg-slate-900/70 backdrop-blur-2xl border border-white/10 p-6 sm:p-8 shadow-2xl shadow-teal-950/40">
              <div className="flex p-1 rounded-2xl bg-white/[0.05] border border-white/[0.06] mb-6" role="tablist">
                {(['signin', 'signup'] as Mode[]).map((m) => (
                  <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); }}
                    className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all ${mode === m ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-white'}`}>
                    {m === 'signin' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>

              <h2 className="font-display text-xl font-bold">{mode === 'signin' ? 'Welcome back' : 'Create your workspace account'}</h2>
              <p className="text-sm text-slate-400 mt-1 mb-5">
                {mode === 'signin' ? 'Sign in to your packaging intelligence workspace.' : 'Takes under a minute. Your password is stored hashed.'}
              </p>

              {sessionNotice && !error && (
                <div className="mb-4 flex items-center gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3 py-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />{sessionNotice}
                </div>
              )}
              {error && (
                <div role="alert" className="mb-4 flex items-start gap-2 text-xs text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3 py-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-px" />{error}
                </div>
              )}

              <form onSubmit={submit} className="space-y-3.5" noValidate>
                {mode === 'signup' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="Full name"><input value={form.name} onChange={set('name')} autoComplete="name" placeholder="Jane Doe" className="auth-input" /></Field>
                    <Field label="Company"><input value={form.company} onChange={set('company')} autoComplete="organization" placeholder="Acme Beauty" className="auth-input" /></Field>
                  </div>
                )}
                <Field label="Work email">
                  <input ref={emailRef} type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@company.com" className="auth-input" />
                </Field>
                {mode === 'signup' && (
                  <Field label="Role">
                    <select value={form.role} onChange={set('role')} className="auth-input">{ROLES.map((r) => <option key={r} className="bg-slate-900">{r}</option>)}</select>
                  </Field>
                )}
                <Field label="Password">
                  <div className="relative">
                    <input type={showPw ? 'text' : 'password'} value={form.password} onChange={set('password')}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters, letters and numbers'}
                      className="auth-input pr-10" />
                    <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {mode === 'signup' && form.password && (
                    <div className="mt-2">
                      <div className="flex gap-1">
                        {[0, 1, 2, 3].map((i) => (
                          <span key={i} className={`h-1 flex-1 rounded-full ${i < pwScore ? ['bg-rose-400', 'bg-amber-400', 'bg-teal-400', 'bg-emerald-400'][pwScore - 1] : 'bg-white/10'}`} />
                        ))}
                      </div>
                      <div className={`text-[11px] mt-1 ${pwOk ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {pwOk ? <><CheckCircle2 className="w-3 h-3 inline mr-1" />Meets requirements</> : 'Needs 8+ characters with at least one letter and one number'}
                      </div>
                    </div>
                  )}
                </Field>

                <button type="submit" disabled={!canSubmit || !!busy}
                  className="w-full mt-1 btn-aurora py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
                  {busy === 'form' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              </form>

              <p className="text-xs text-slate-400 text-center mt-4">
                {mode === 'signin' ? <>New to PACKIQ? <button onClick={() => { setMode('signup'); setError(''); }} className="text-teal-300 hover:underline font-semibold">Create an account</button></>
                  : <>Already have an account? <button onClick={() => { setMode('signin'); setError(''); }} className="text-teal-300 hover:underline font-semibold">Sign in</button></>}
              </p>

              {demoUsers.length > 0 && (
                <div className="mt-6 pt-5 border-t border-white/[0.07]">
                  <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500 mb-2.5 text-center">Or explore the demo workspace as</div>
                  <div className="grid grid-cols-3 gap-2">
                    {demoUsers.map((u) => (
                      <button key={u.email} onClick={() => demo(u.email)} disabled={!!busy} aria-label={`Explore the demo as ${u.name}, ${u.role}`}
                        className="group rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] px-2 py-3 text-center disabled:opacity-50">
                        <span className="mx-auto w-8 h-8 rounded-full bg-gradient-to-br from-emerald-300 to-violet-400 text-slate-950 text-[11px] font-bold flex items-center justify-center">
                          {busy === u.email ? <Loader2 className="w-4 h-4 animate-spin" /> : u.name.split(' ').map((n: string) => n[0]).join('')}
                        </span>
                        <span className="block text-[11px] font-semibold mt-1.5 truncate">{u.name.split(' ')[0]}</span>
                        <span className="block text-[10px] text-slate-500 truncate">{u.role}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-20 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-teal-300">Platform</span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold mt-2">Everything a packaging team needs for 2030</h2>
          </div>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-3xl bg-white/[0.035] border border-white/[0.07] p-6 backdrop-blur hover:bg-white/[0.06] transition-colors">
                <span className="w-10 h-10 rounded-2xl bg-teal-400/10 border border-teal-300/20 flex items-center justify-center"><f.icon className="w-5 h-5 text-teal-300" /></span>
                <h3 className="font-display font-semibold mt-4">{f.title}</h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="py-20 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-3xl sm:text-4xl font-bold">From spreadsheet to dossier</h2>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STEPS.map((s, i) => (
              <div key={s.title} className="relative rounded-3xl p-6 bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/[0.07]">
                <span className="font-mono text-xs text-teal-300/70">0{i + 1}</span>
                <s.icon className="w-6 h-6 text-white mt-3" />
                <h3 className="font-display font-semibold mt-3">{s.title}</h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUST */}
      <section id="trust" className="py-20 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto rounded-[32px] bg-white/[0.035] border border-white/[0.08] p-8 sm:p-12 grid lg:grid-cols-2 gap-10 items-center backdrop-blur">
          <div>
            <h2 className="font-display text-3xl font-bold">Built for an audit trail</h2>
            <p className="text-slate-400 mt-3 leading-relaxed">Every review decision, spec change and threshold edit is logged with the signed-in user, the before/after value and a reason.</p>
            <button onClick={() => goTo('signup')} className="mt-6 btn-aurora px-5 py-3 rounded-xl text-sm font-bold inline-flex items-center gap-2">
              Create your account <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <ul className="space-y-3 text-sm">
            {[
              'Passwords hashed with PBKDF2-SHA256 and a unique salt per user',
              'Signed session tokens that expire after 12 hours',
              'Every API call requires a valid session',
              'Repeated failed sign-ins are temporarily locked',
              'Assessments are internal engineering estimates, not legal certification',
            ].map((t) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] px-4 py-3">
                <Lock className="w-4 h-4 text-teal-300 mt-0.5 flex-shrink-0" /><span className="text-slate-300">{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="py-10 px-4 sm:px-6 border-t border-white/[0.06]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row gap-4 justify-between text-xs text-slate-500">
          <span>© {new Date().getFullYear()} PACKIQ AI · Packaging compliance & circularity intelligence</span>
          <span>Indicative engineering assessments — not legal advice or accredited certification.</span>
        </div>
      </footer>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-300 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
