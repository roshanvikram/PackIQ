import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  DollarSign,
  ChevronRight,
  Info
} from 'lucide-react';
import { fetchRecyclability } from '@/services/api';

export default function RecyclabilityView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRecyclability().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Evaluating component recyclability compatibility & stream disruptors...
      </div>
    );
  }

  const { total_disruptors_detected, cases, disclaimer } = data || { cases: [] };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Design for Recycling (D4R)
            </span>
            <span className="text-xs text-slate-500">RecyClass Protocol Alignment</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Recyclability & Material Optimization
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Identifies sorting disruptors, multi-material contamination, and feasible mono-material substitutions.
          </p>
        </div>

        <div className="px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-rose-600" />
          <span>{total_disruptors_detected} Recycling Disruptors Detected</span>
        </div>
      </div>

      {/* RECYCLING DISRUPTOR & MATERIAL SUBSTITUTION CASES */}
      <div className="space-y-4">
        {cases.map((c: any, idx: number) => (
          <div
            key={idx}
            className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4 hover:border-slate-300 transition-all"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  {c.sku}
                </span>
                <span className="font-bold text-slate-900 text-sm ml-2">{c.product_name}</span>
              </div>
              <span className="text-xs font-bold text-rose-800 bg-rose-100 px-2.5 py-0.5 rounded-full">
                {c.current_grade}
              </span>
            </div>

            {/* Current vs Proposed Design Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Current Design */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/70 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Current Packaging Element
                </span>
                <div className="font-bold text-slate-900 text-sm">{c.component_name}</div>
                <div className="text-slate-600">Material: <strong className="text-slate-800">{c.current_material}</strong> ({c.sub_material})</div>
                <div className="p-2 bg-rose-50 border border-rose-100 rounded text-rose-800 text-[11px] font-medium">
                  Challenge: Metal spring / incompatible barrier disrupts optical NIR sortation and shredder blades.
                </div>
              </div>

              {/* Proposed Design */}
              <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                  Proposed Material Alternative
                </span>
                <div className="font-bold text-emerald-950 text-sm">{c.proposed_alternative}</div>
                <div className="text-emerald-900 font-semibold">{c.expected_grade_improvement}</div>
                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-emerald-200/60 text-emerald-800">
                  <span>Feasibility: <strong>{c.supplier_feasibility}</strong></span>
                  <span>Cost Delta: <strong>{c.estimated_cost_delta}</strong></span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500 italic">
                Metal-free mono-material polyolefin pumps are available from several suppliers; qualify dosage and leak performance before switching.
              </span>
              <button
                onClick={() => {
                  onSelectProduct(c.product_id);
                  onNavigate('simulator');
                }}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs flex items-center gap-1.5"
              >
                Simulate in What-If Workspace
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Disclaimer */}
      <div className="p-4 bg-slate-100 rounded-2xl text-xs text-slate-500">
        <strong>Disclaimer:</strong> {disclaimer}
      </div>
    </div>
  );
}

