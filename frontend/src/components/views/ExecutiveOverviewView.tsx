import React, { useEffect, useState } from 'react';
import {
  Package, CheckCircle, AlertTriangle, ShieldCheck, Recycle, Percent, Flame, PiggyBank, FileQuestion, Clock,
  ArrowUpRight, ChevronRight, Sparkles, TrendingUp, UploadCloud,
} from 'lucide-react';
import { fetchOverview, fetchComplianceTimeline } from '@/services/api';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  AreaChart, Area, ReferenceLine, Legend,
} from 'recharts';

interface OverviewProps {
  onNavigate: (tab: any) => void;
  onSelectProduct?: (id: number) => void;
}

const STATUS_COLORS: Record<string, string> = { Compliant: '#10b981', 'At Risk': '#f59e0b', 'Non-Compliant': '#f43f5e' };
const BAR_COLORS = ['#0d9488', '#14b8a6', '#22d3ee', '#818cf8', '#a78bfa', '#34d399', '#60a5fa', '#94a3b8'];
const tooltipStyle = { backgroundColor: 'rgba(255,255,255,0.92)', border: '1px solid rgba(255,255,255,1)', borderRadius: 12, fontSize: 12, boxShadow: '0 10px 30px -12px rgba(15,40,60,.25)' };

function Gauge({ value }: { value: number }) {
  const r = 52, c = 2 * Math.PI * r, pct = Math.max(0, Math.min(100, value)) / 100;
  return (
    <svg viewBox="0 0 132 132" className="w-32 h-32">
      <defs>
        <linearGradient id="gauge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34d399" /><stop offset="55%" stopColor="#22d3ee" /><stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="11" />
      <circle cx="66" cy="66" r={r} fill="none" stroke="url(#gauge)" strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 66 66)" />
      <text x="66" y="64" textAnchor="middle" className="fill-white" style={{ font: '700 26px Sora, Inter' }}>{value}</text>
      <text x="66" y="84" textAnchor="middle" style={{ font: '500 10px Inter', fill: 'rgba(204,251,241,.75)' }}>of 100</text>
    </svg>
  );
}

function Kpi({ label, value, sub, icon: Icon, tone = 'slate', onClick }: any) {
  const toneCls: Record<string, string> = {
    slate: 'text-slate-900', rose: 'text-rose-600', amber: 'text-amber-600', teal: 'text-teal-700',
  };
  return (
    <button onClick={onClick} className="glass rounded-2xl p-4 text-left hover:-translate-y-0.5 transition-transform group">
      <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase tracking-wide">
        <span>{label}</span>
        <span className="neu w-7 h-7 rounded-lg flex items-center justify-center">
          <Icon className="w-3.5 h-3.5 text-teal-600 group-hover:scale-110 transition-transform" />
        </span>
      </div>
      <div className={`mt-2 text-2xl font-display font-bold ${toneCls[tone]}`}>{value}</div>
      <p className="text-[11px] text-slate-500 mt-1 leading-snug">{sub}</p>
    </button>
  );
}

export default function ExecutiveOverviewView({ onNavigate }: OverviewProps) {
  const [data, setData] = useState<any>(null);
  const [timeline, setTimeline] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchOverview(), fetchComplianceTimeline().catch(() => null)])
      .then(([o, t]) => { setData(o); setTimeline(t); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-sm">
        <div className="w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mr-3" />
        Calculating portfolio metrics from live data…
      </div>
    );
  }
  if (!data || !data.kpi_cards || !data.kpi_cards.total_products) {
    return (
      <div className="glass rounded-3xl p-10 text-center">
        <h2 className="font-display text-lg font-bold text-slate-900">No products yet</h2>
        <p className="text-sm text-slate-500 mt-1">Import a packaging BOM to start the assessment.</p>
        <button onClick={() => onNavigate('ingestion')} className="mt-4 btn-aurora px-4 py-2 rounded-xl text-xs font-semibold">Import BOM</button>
      </div>
    );
  }

  const { kpi_cards: k, risk_distribution, material_distribution, supplier_rankings, priority_actions } = data;
  const pieData = Object.entries(risk_distribution).map(([name, value]) => ({ name, value: value as number }));
  const y2030 = timeline?.years?.find((r: any) => r.year === 2030);

  return (
    <div className="space-y-6">
      {/* HERO */}
      <div className="relative overflow-clip rounded-3xl bg-slate-900 p-6 lg:p-8 text-white">
        <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="absolute right-40 -bottom-32 w-72 h-72 rounded-full bg-violet-400/20 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-teal-300">Executive packaging intelligence</span>
            <h1 className="text-3xl font-bold mt-2 leading-tight">
              {k.compliant_products} of {k.total_products} products are ready for PPWR 2030
            </h1>
            <p className="text-sm text-slate-300 mt-2">
              Live assessment of {k.total_products} SKUs against Regulation (EU) 2025/40 — recyclability grade, recycled content,
              minimisation and supplier evidence. {y2030 && <>The optimiser can lift this to <strong className="text-teal-200">{y2030.optimized_design}</strong> by design changes alone.</>}
            </p>
            <div className="flex flex-wrap gap-2 mt-5">
              <button onClick={() => onNavigate('simulator')} className="btn-aurora px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />Run optimiser
              </button>
              <button onClick={() => onNavigate('data-quality')} className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 border border-white/15 hover:bg-white/15">
                Review {k.pending_human_reviews} pending findings
              </button>
              <button onClick={() => onNavigate('ingestion')} className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 hover:bg-white/10 flex items-center gap-1.5">
                <UploadCloud className="w-3.5 h-3.5" />Import BOM
              </button>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Gauge value={k.average_circularity_score} />
            <div className="text-xs text-slate-300 space-y-1">
              <div className="font-display text-sm font-semibold text-white">Avg circularity</div>
              <div>Verified PCR <strong className="text-white">{k.verified_pcr_pct}%</strong> of plastic</div>
              <div>Carbon <strong className="text-white">{k.annual_carbon_tonnes} t</strong> CO₂e/yr</div>
              <div>Data completeness <strong className="text-white">{k.completeness_pct}%</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI GRID */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <Kpi label="Products" value={k.total_products} icon={Package} sub="Assessed from live records" onClick={() => onNavigate('portfolio')} />
        <Kpi label="Completeness" value={`${k.completeness_pct}%`} icon={CheckCircle} sub="Required data fields present" onClick={() => onNavigate('portfolio')} />
        <Kpi label="Critical gaps" value={k.critical_compliance_gaps} tone="rose" icon={AlertTriangle} sub="High / critical findings open" onClick={() => onNavigate('data-quality')} />
        <Kpi label="Suppliers verified" value={`${k.supplier_verification_pct}%`} icon={ShieldCheck} sub={`${k.verified_suppliers} of ${k.total_suppliers} suppliers`} onClick={() => onNavigate('suppliers')} />
        <Kpi label="Circularity" value={<>{k.average_circularity_score}<span className="text-xs font-normal text-slate-400"> /100</span></>} icon={Recycle} sub="Indicative MCI-style score" onClick={() => onNavigate('circularity')} />
        <Kpi label="Recycled content" value={<>{k.verified_pcr_pct}%<span className="text-xs font-normal text-slate-400"> ({k.declared_pcr_pct}% decl.)</span></>} tone="teal" icon={Percent} sub="Verified, mass-weighted · 2030 target 35%" onClick={() => onNavigate('recycled-content')} />
        <Kpi label="Packaging carbon" value={<>{k.annual_carbon_tonnes}<span className="text-xs font-normal text-slate-400"> t/yr</span></>} icon={Flame} sub="Cradle-to-gate materials" onClick={() => onNavigate('carbon')} />
        <Kpi label="Board savings" value={`€${Number(k.potential_savings_eur).toLocaleString()}`} tone="teal" icon={PiggyBank} sub="From right-sizing outer packs / yr" onClick={() => onNavigate('minimization')} />
        <Kpi label="Data conflicts" value={k.total_detected_conflicts} icon={FileQuestion} sub="ERP vs supplier weights open" onClick={() => onNavigate('data-quality')} />
        <Kpi label="Pending reviews" value={k.pending_human_reviews} tone="amber" icon={Clock} sub="Awaiting human decision" onClick={() => onNavigate('data-quality')} />
      </div>

      {/* TIMELINE + STATUS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass rounded-3xl p-6 lg:col-span-2">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-teal-600" />PPWR readiness timeline</h3>
              <p className="text-xs text-slate-500">Products meeting every modelled rule in force each year — current design vs optimised design</p>
            </div>
            <button onClick={() => onNavigate('ppwr')} className="text-xs text-teal-700 font-semibold hover:underline flex items-center gap-1">PPWR detail <ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
          <div className="h-64">
            {timeline ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline.years} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gCur" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f43f5e" stopOpacity={0.35} /><stop offset="100%" stopColor="#f43f5e" stopOpacity={0} /></linearGradient>
                    <linearGradient id="gOpt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#14b8a6" stopOpacity={0.45} /><stop offset="100%" stopColor="#14b8a6" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(15,23,42,.06)" />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} domain={[0, k.total_products]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                  {timeline.milestones.map((m: any) => (
                    <ReferenceLine key={m.year} x={m.year} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: String(m.year), fontSize: 10, fill: '#64748b', position: 'top' }} />
                  ))}
                  <Area type="stepAfter" dataKey="optimized_design" name="Optimised design" stroke="#0d9488" strokeWidth={2} fill="url(#gOpt)" />
                  <Area type="stepAfter" dataKey="current_design" name="Current design" stroke="#f43f5e" strokeWidth={2} fill="url(#gCur)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="text-xs text-slate-500">Timeline unavailable.</div>}
          </div>
          {timeline && <p className="text-[11px] text-slate-500 mt-2">{timeline.note}</p>}
        </div>

        <div className="glass rounded-3xl p-6 flex flex-col">
          <h3 className="font-display font-bold text-sm text-slate-900">2030 readiness status</h3>
          <p className="text-xs text-slate-500">{k.total_products} products · worst result across PPWR rules</p>
          <div className="h-52 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value" stroke="rgba(255,255,255,.8)">
                  {pieData.map((e) => <Cell key={e.name} fill={STATUS_COLORS[e.name] || '#94a3b8'} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
            {pieData.map((e) => (
              <div key={e.name} className="neu rounded-xl py-2">
                <div className="font-display font-bold text-base" style={{ color: STATUS_COLORS[e.name] }}>{e.value}</div>
                <div className="text-slate-500">{e.name}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MATERIALS */}
      <div className="glass rounded-3xl p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display font-bold text-sm text-slate-900">Packaging material placed on market</h3>
            <p className="text-xs text-slate-500">{data.material_distribution_basis} · kg per year</p>
          </div>
          <button onClick={() => onNavigate('circularity')} className="text-xs text-teal-700 font-semibold hover:underline flex items-center gap-1">Circularity <ChevronRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={material_distribution} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(15,23,42,.06)" />
              <XAxis dataKey="material" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${Number(v).toLocaleString()} kg/yr`, 'Mass']} />
              <Bar dataKey="weight_kg" radius={[8, 8, 0, 0]}>
                {material_distribution.map((_: any, i: number) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ACTIONS + SUPPLIERS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">Priority actions</h3>
              <p className="text-xs text-slate-500">Built from open findings, ranked by urgency and annual volume</p>
            </div>
            <button onClick={() => onNavigate('roadmap')} className="text-xs text-teal-700 font-semibold hover:underline flex items-center gap-1">Roadmap <ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
          <div className="space-y-3">
            {priority_actions.length === 0 && <div className="text-xs text-slate-500">No open actions — all findings are resolved.</div>}
            {priority_actions.map((act: any, idx: number) => (
              <div key={idx} className="p-4 rounded-2xl bg-white/60 border border-white flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${act.urgency === 'High' ? 'bg-rose-500' : 'bg-amber-500'}`} />
                    <span className="text-xs font-bold text-slate-800">{act.title}</span>
                  </div>
                  <p className="text-xs text-slate-600">{act.impact}</p>
                  <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500 pt-1">
                    <span>SKUs: <strong className="text-slate-700 font-mono">{act.affected_skus}</strong></span>
                    <span className="text-teal-700 font-semibold">{act.potential_gain}</span>
                  </div>
                </div>
                <button onClick={() => onNavigate('data-quality')} className="neu p-1.5 rounded-lg text-slate-500 hover:text-teal-700">
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">Supplier evidence</h3>
              <p className="text-xs text-slate-500">{supplier_rankings.length} suppliers · certificates judged by expiry date</p>
            </div>
            <button onClick={() => onNavigate('suppliers')} className="text-xs text-teal-700 font-semibold hover:underline flex items-center gap-1">Suppliers <ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 font-semibold">
              <tr><th className="py-2 px-3 rounded-l-lg">Supplier</th><th className="py-2 px-2">Score</th><th className="py-2 px-2">Valid certs</th><th className="py-2 px-2 rounded-r-lg">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {supplier_rankings.map((s: any) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-800">{s.name}</div>
                    <div className="text-[10px] text-slate-400">{s.code} · {s.country}</div>
                  </td>
                  <td className="py-2.5 px-2 font-bold text-slate-700">{s.score}</td>
                  <td className="py-2.5 px-2">
                    <span className={s.active_certs ? 'text-teal-700 font-semibold' : 'text-rose-600 font-semibold'}>{s.active_certs}</span>
                    {s.expired_certs > 0 && <span className="text-rose-600 ml-1">({s.expired_certs} expired)</span>}
                  </td>
                  <td className="py-2.5 px-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      s.status === 'Verified' ? 'bg-emerald-100 text-emerald-800' : s.status === 'Action Required' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
                      {s.status}
                    </span>
                    {s.verification_conflict && <span title="Marked Verified but no valid certificate" className="ml-1 text-[10px] text-amber-700 font-bold">⚠ no evidence</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
