import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sliders, RotateCcw, Save, CheckCircle2, Wand2, ArrowRight, Leaf, Scale, Coins, Recycle, History, Loader2,
} from 'lucide-react';
import {
  fetchProducts, fetchProductDetail, runSimulation, saveSimulationScenario, optimizeProduct, fetchScenarios,
} from '@/services/api';
import { useAuth } from '@/context/AuthContext';

const MATERIALS = [
  { value: '', label: 'Keep current material' },
  { value: 'PET', label: 'PET' }, { value: 'HDPE', label: 'HDPE' }, { value: 'PP', label: 'PP' },
  { value: 'Glass', label: 'Glass' }, { value: 'Aluminium', label: 'Aluminium' }, { value: 'Paperboard', label: 'Paperboard' },
];

function Delta({ v, unit = '', good = 'down' }: { v: number; unit?: string; good?: 'up' | 'down' }) {
  if (!v) return <span className="text-slate-400">no change</span>;
  const better = good === 'down' ? v < 0 : v > 0;
  return <span className={better ? 'text-teal-700 font-semibold' : 'text-rose-600 font-semibold'}>{v > 0 ? '+' : ''}{v}{unit}</span>;
}

export default function WhatIfSimulatorView({ defaultProductId }: { defaultProductId?: number }) {
  const { user } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [pid, setPid] = useState<number>(defaultProductId || 1);
  const [twin, setTwin] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [opt, setOpt] = useState<any>(null);
  const [optBusy, setOptBusy] = useState(false);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [saved, setSaved] = useState<string | null>(null);

  // Levers
  const [material, setMaterial] = useState('');
  const [weightDelta, setWeightDelta] = useState(0);
  const [pcr, setPcr] = useState(0);
  const [removeDisruptors, setRemoveDisruptors] = useState(false);
  const [emptySpace, setEmptySpace] = useState(20);
  const [refill, setRefill] = useState(false);
  const [name, setName] = useState('Design review scenario');
  const timer = useRef<any>(null);

  // The material / weight / PCR levers act on the main container only (heaviest primary component)
  const container = useMemo(() => {
    if (!twin) return null;
    const prim = twin.components.filter((c: any) => (c.role || 'Primary') === 'Primary');
    return (prim.length ? prim : twin.components).reduce((a: any, b: any) => (b.weight_g > a.weight_g ? b : a), (prim.length ? prim : twin.components)[0]);
  }, [twin]);
  const hasDisruptor = twin?.components.some((c: any) => c.contains_metal_or_disruptor);

  const resetLevers = useCallback((t: any) => {
    const prim = t.components.filter((c: any) => (c.role || 'Primary') === 'Primary');
    const main = (prim.length ? prim : t.components).reduce((a: any, b: any) => (b.weight_g > a.weight_g ? b : a), (prim.length ? prim : t.components)[0]);
    setMaterial(''); setWeightDelta(0); setPcr(main?.evidence_pcr_percent || 0); setRemoveDisruptors(false);
    setEmptySpace(t.product.empty_space.empty_space_pct || 0); setRefill(!!t.product.is_refill_system);
  }, []);

  const load = useCallback((id: number) => {
    setTwin(null); setResult(null); setOpt(null);
    fetchProductDetail(id).then((t) => { setTwin(t); resetLevers(t); });
    fetchScenarios(id).then(setScenarios).catch(() => setScenarios([]));
  }, [resetLevers]);

  useEffect(() => {
    fetchProducts().then((ps) => { setProducts(ps); const id = defaultProductId || ps[0]?.id; if (id) { setPid(id); load(id); } });
  }, [defaultProductId, load]);

  const changes = useMemo(() => {
    if (!twin || !container) return null;
    const overrides: Record<string, any> = {};
    twin.components.forEach((c: any) => {
      const o: any = {};
      if (c.id === container.id) {
        if (material) o.material_type = material;
        if (weightDelta) o.weight_g = Math.round(c.weight_g * (1 + weightDelta / 100) * 100) / 100;
        if (pcr !== c.evidence_pcr_percent) o.evidence_pcr_percent = pcr;
      }
      if (removeDisruptors && c.contains_metal_or_disruptor) { o.contains_metal_or_disruptor = false; o.recyclability_designation = 'Compatible'; }
      if (Object.keys(o).length) overrides[String(c.id)] = o;
    });
    return { component_overrides: overrides, empty_space_pct: emptySpace, is_refill: refill };
  }, [twin, container, material, weightDelta, pcr, removeDisruptors, emptySpace, refill]);

  // Debounced live simulation whenever a lever changes
  useEffect(() => {
    if (!changes) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setBusy(true);
      runSimulation(pid, changes).then(setResult).catch(console.error).finally(() => setBusy(false));
    }, 180);
    return () => clearTimeout(timer.current);
  }, [changes, pid]);

  const runOptimizer = async () => {
    setOptBusy(true);
    try { setOpt(await optimizeProduct(pid)); } finally { setOptBusy(false); }
  };

  const applyOptimizer = () => {
    if (!opt || !twin || !container) return;
    const o = opt.optimized_overrides[String(container.id)];
    if (o) setPcr(o.evidence_pcr_percent);
    setRemoveDisruptors(true);
    setEmptySpace(opt.optimized_empty_space_pct);
    setMaterial(''); setWeightDelta(0);
  };

  const save = async () => {
    if (!result) return;
    await saveSimulationScenario({
      product_id: pid, scenario_name: name, created_by: user?.name || 'PACKIQ user',
      baseline: result.baseline, modified: result.modified, deltas: result.deltas,
      notes: `Container ${container?.name}: material ${material || 'unchanged'}, weight ${weightDelta}%, PCR ${pcr}%; ` +
        `disruptors ${removeDisruptors ? 'removed' : 'kept'}; empty space ${emptySpace}%; refill ${refill ? 'yes' : 'no'}`,
    });
    setSaved(name);
    fetchScenarios(pid).then(setScenarios);
    setTimeout(() => setSaved(null), 3000);
  };

  if (!twin || !container) {
    return <div className="flex items-center justify-center h-96 text-slate-500 text-xs"><Loader2 className="w-4 h-4 animate-spin mr-2" />Loading simulation workspace…</div>;
  }

  const b = result?.baseline, m = result?.modified, d = result?.deltas;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">Engineering workspace</span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">What-If Simulator & Optimiser</h1>
          <p className="text-sm text-slate-500 mt-1">Every number is recalculated by the backend engine as you move a lever.</p>
        </div>
        <select value={pid} onChange={(e) => { const id = Number(e.target.value); setPid(id); load(id); }}
          className="px-3 py-2 text-xs border rounded-xl text-slate-800 font-medium max-w-sm">
          {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
        </select>
      </div>

      {saved && (
        <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />Scenario “{saved}” saved.
        </div>
      )}

      {/* OPTIMISER */}
      <div className="relative overflow-clip rounded-3xl bg-slate-900 p-6 text-white">
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row gap-6 lg:items-center justify-between">
          <div className="max-w-xl">
            <h3 className="font-display font-bold text-lg flex items-center gap-2"><Wand2 className="w-5 h-5 text-teal-300" />Auto-optimiser</h3>
            <p className="text-xs text-slate-300 mt-1">
              Applies the PPWR levers one at a time — remove sorting disruptors, raise verified PCR to the Art. 7 target, right-size the outer pack —
              and measures each lever&apos;s effect on this product.
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={runOptimizer} disabled={optBusy} className="btn-aurora px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-60">
              {optBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}Optimise {twin.product.sku}
            </button>
            {opt && opt.steps.length > 0 && (
              <button onClick={applyOptimizer} title="The PCR lever covers the container only, so the loaded result can be slightly below the optimiser total" className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 border border-white/15 hover:bg-white/15">Load into levers</button>
            )}
          </div>
        </div>
        {opt && (
          <div className="relative mt-5 space-y-2">
            {opt.steps.length === 0 && <div className="text-xs text-slate-300">No design lever improves this product — it already meets the modelled targets.</div>}
            {opt.steps.map((s: any, i: number) => (
              <div key={i} className="flex flex-col md:flex-row md:items-center gap-2 md:gap-6 p-3 rounded-2xl bg-white/[0.06] border border-white/10 text-xs">
                <div className="flex items-center gap-3 md:w-1/2">
                  <span className="w-6 h-6 rounded-full bg-teal-400/20 text-teal-200 flex items-center justify-center font-bold">{i + 1}</span>
                  <div><div className="font-semibold text-white">{s.label}</div><div className="text-slate-400">{s.detail}</div></div>
                </div>
                <div className="flex flex-wrap gap-4 text-slate-300">
                  <span>Circularity <strong className="text-teal-200">{s.delta_circularity > 0 ? '+' : ''}{s.delta_circularity}</strong></span>
                  <span>CO₂e <strong className="text-teal-200">{s.delta_carbon_g > 0 ? '+' : ''}{s.delta_carbon_g} g</strong></span>
                  <span>Cost <strong className="text-white">{s.delta_cost_eur > 0 ? '+' : ''}€{s.delta_cost_eur}</strong></span>
                  <span>Recyclable <strong className="text-white">{s.recyclability_after_pct}%</strong></span>
                </div>
              </div>
            ))}
            <div className="text-xs text-slate-300 pt-1">
              Result: circularity {opt.baseline.circularity_score} → <strong className="text-white">{opt.modified.circularity_score}</strong> ·
              PPWR grade {opt.baseline.ppwr_recyclability_grade} → <strong className="text-white">{opt.modified.ppwr_recyclability_grade}</strong> ·
              2030-ready: <strong className={opt.ppwr_2030_ready_after ? 'text-teal-200' : 'text-amber-200'}>{opt.ppwr_2030_ready_after ? 'yes' : 'not yet'}</strong>
              {!opt.ppwr_2030_ready_after && ' (remaining gaps are supplier evidence, not design)'}
              <span className="block text-[10.5px] text-slate-400 mt-1">“Load into levers” applies PCR to the container only, so the lever result can be slightly lower than the optimiser total.</span>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEVERS */}
        <div className="xl:col-span-5 glass rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2"><Sliders className="w-4 h-4 text-teal-600" />Levers</h3>
            <button onClick={() => resetLevers(twin)} className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />Reset</button>
          </div>
          <div className="text-[11px] text-slate-500 neu-inset rounded-xl px-3 py-2">
            Container levers act on <strong className="text-slate-700">{container.name}</strong> ({container.material_family}, {container.weight_g} g).
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Container material</label>
            <select value={material} onChange={(e) => setMaterial(e.target.value)} className="w-full px-3 py-2 text-xs border rounded-xl text-slate-800">
              {MATERIALS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <span className="text-[10px] text-slate-400">Weight is kept; a real material switch usually changes weight too — adjust below.</span>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1"><span className="font-semibold text-slate-700">Container weight</span><span className="font-mono font-bold text-teal-700">{weightDelta > 0 ? '+' : ''}{weightDelta}%</span></div>
            <input type="range" min="-40" max="200" step="5" value={weightDelta} onChange={(e) => setWeightDelta(Number(e.target.value))} className="w-full accent-teal-600" />
            <div className="flex justify-between text-[10px] text-slate-400"><span>-40%</span><span>baseline</span><span>+200% (e.g. to glass)</span></div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1"><span className="font-semibold text-slate-700">Verified recycled content (container)</span><span className="font-mono font-bold text-teal-700">{pcr}%</span></div>
            <input type="range" min="0" max="100" step="5" value={pcr} onChange={(e) => setPcr(Number(e.target.value))} className="w-full accent-teal-600" />
            <div className="flex justify-between text-[10px] text-slate-400"><span>0%</span><span>35% Art. 7 target (2030)</span><span>100%</span></div>
          </div>

          <label className={`flex items-center justify-between p-3 rounded-2xl bg-white/50 border border-white text-xs ${!hasDisruptor ? 'opacity-50' : 'cursor-pointer'}`}>
            <span><span className="font-semibold text-slate-800 block">Replace sorting disruptors</span>
              <span className="text-[11px] text-slate-500">{hasDisruptor ? 'Metal springs, carbon black, laminates → mono-material' : 'No disruptors in this BOM'}</span></span>
            <input type="checkbox" disabled={!hasDisruptor} checked={removeDisruptors} onChange={(e) => setRemoveDisruptors(e.target.checked)} className="w-4 h-4 accent-teal-600" />
          </label>

          <div>
            <div className="flex justify-between text-xs mb-1"><span className="font-semibold text-slate-700">Outer pack empty space</span>
              <span className={`font-mono font-bold ${emptySpace > 50 ? 'text-rose-600' : emptySpace > 40 ? 'text-amber-600' : 'text-teal-700'}`}>{emptySpace}%</span></div>
            <input type="range" min="0" max="90" step="1" value={emptySpace} onChange={(e) => setEmptySpace(Number(e.target.value))} className="w-full accent-teal-600" />
            <div className="flex justify-between text-[10px] text-slate-400"><span>0%</span><span>40% target · 50% Art. 24 max</span><span>90%</span></div>
          </div>

          <label className="flex items-center justify-between p-3 rounded-2xl bg-white/50 border border-white text-xs cursor-pointer">
            <span><span className="font-semibold text-slate-800 block">Refillable / reusable format</span><span className="text-[11px] text-slate-500">Adds the reuse component of the circularity score</span></span>
            <input type="checkbox" checked={refill} onChange={(e) => setRefill(e.target.checked)} className="w-4 h-4 accent-teal-600" />
          </label>

          <div className="pt-2 space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Scenario name" className="w-full px-3 py-2 text-xs border rounded-xl text-slate-800" />
            <button onClick={save} disabled={!result} className="w-full py-2.5 btn-aurora rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50">
              <Save className="w-4 h-4" />Save scenario
            </button>
          </div>
        </div>

        {/* RESULTS */}
        <div className="xl:col-span-7 space-y-6">
          <div className="glass rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-sm text-slate-900">Before → after</h3>
              {busy && <span className="text-[11px] text-slate-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />recalculating</span>}
            </div>
            {result ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { icon: Recycle, label: 'Circularity', a: b.circularity_score, z: m.circularity_score, delta: <Delta v={d.delta_circularity} good="up" />, sub: `Grade ${b.indicative_grade} → ${m.indicative_grade}` },
                  { icon: Leaf, label: 'Recyclability (PPWR)', a: `${b.recyclability_performance_pct}%`, z: `${m.recyclability_performance_pct}%`, delta: null, sub: `Grade ${b.ppwr_recyclability_grade} → ${m.ppwr_recyclability_grade}` },
                  { icon: Scale, label: 'Packaging weight', a: `${b.total_weight_g} g`, z: `${m.total_weight_g} g`, delta: <Delta v={d.delta_weight_g} unit=" g" />, sub: `${d.delta_weight_pct}%` },
                  { icon: Leaf, label: 'Carbon per pack', a: `${Math.round(b.carbon_kgco2 * 1000)} g`, z: `${Math.round(m.carbon_kgco2 * 1000)} g`, delta: <Delta v={d.delta_carbon_pct} unit="%" />, sub: 'CO₂e cradle-to-gate' },
                  { icon: Coins, label: 'Material cost', a: `€${b.material_cost_eur.toFixed(3)}`, z: `€${m.material_cost_eur.toFixed(3)}`, delta: <Delta v={d.delta_cost_pct} unit="%" />, sub: 'Indicative €/kg × weight' },
                  { icon: Sliders, label: 'Empty space', a: `${b.empty_space_pct}%`, z: `${m.empty_space_pct}%`, delta: null, sub: m.empty_space_pct > 50 ? 'Above Art. 24 maximum' : m.empty_space_pct > 40 ? 'Above 40% target' : 'Within target' },
                ].map((c, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-white/55 border border-white">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><c.icon className="w-3.5 h-3.5 text-teal-600" />{c.label}</div>
                    <div className="flex items-center gap-2 mt-2 font-display">
                      <span className="text-lg text-slate-400">{c.a}</span><ArrowRight className="w-4 h-4 text-slate-300" />
                      <span className="text-2xl font-bold text-slate-900">{c.z}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex gap-2">{c.delta}<span>{c.sub}</span></div>
                  </div>
                ))}
              </div>
            ) : <div className="text-xs text-slate-500">Calculating baseline…</div>}
            {result?.method && <p className="text-[10.5px] text-slate-400 mt-4 font-mono">{result.method}</p>}
          </div>

          <div className="glass rounded-3xl p-6">
            <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2 mb-3"><History className="w-4 h-4 text-teal-600" />Saved scenarios for {twin.product.sku}</h3>
            {scenarios.length === 0 ? <div className="text-xs text-slate-500">No scenarios saved yet.</div> : (
              <table className="w-full text-xs">
                <thead className="text-slate-500"><tr><th className="text-left py-2 px-2">Scenario</th><th className="text-right px-2">Circularity</th><th className="text-right px-2">Carbon</th><th className="text-right px-2">Weight</th><th className="text-right px-2">Cost</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {scenarios.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 px-2"><div className="font-semibold text-slate-800">{s.scenario_name}</div><div className="text-[10px] text-slate-400">{s.created_at} · {s.created_by}</div></td>
                      <td className="text-right px-2"><Delta v={s.delta_circularity} good="up" /></td>
                      <td className="text-right px-2"><Delta v={s.delta_carbon_pct} unit="%" /></td>
                      <td className="text-right px-2"><Delta v={s.delta_weight_g} unit=" g" /></td>
                      <td className="text-right px-2"><Delta v={s.delta_cost_pct} unit="%" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
