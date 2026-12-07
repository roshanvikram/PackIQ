import React, { useState, useEffect } from 'react';
import {
  Repeat,
  CheckCircle2,
  TrendingDown,
  Scale,
  Sparkles,
  Package,
  Layers,
  ChevronRight,
  Info
} from 'lucide-react';
import { fetchRefillReuse } from '@/services/api';

export default function RefillReuseView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRefillReuse().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Simulating 10-cycle reuse systems vs single-use packaging footprints...
      </div>
    );
  }

  const { active_refill_products_count, systems } = data || { systems: [] };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              PPWR Article 26
            </span>
            <span className="text-xs text-slate-500">Circular Packaging Architecture</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Refill & Reuse Feasibility Engine
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Life-cycle comparisons between single-use packaging and refillable formats across 5, 10, and 20 reuse cycles.
          </p>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs flex items-center gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Refill Systems</span>
            <strong className="text-emerald-700 text-base">{active_refill_products_count} of {systems.length} SKUs</strong>
          </div>
        </div>
      </div>

      {/* 10-CYCLE SYSTEM COMPARISON MODEL */}
      <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-bold text-sm text-slate-900">10-Cycle Life-Cycle Comparison: Single-Use vs Refill System</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] block">
              10 Single-Use Purchases
            </span>
            <div className="text-xl font-bold text-slate-800">10 Bottles Discarded</div>
            <p className="text-slate-600">Total virgin packaging material mass: ~280g plastic / units.</p>
          </div>

          <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-2">
            <span className="font-bold text-emerald-800 uppercase tracking-wider text-[10px] block">
              1 Durable Bottle + 9 Refill Pouches
            </span>
            <div className="text-xl font-bold text-emerald-800">1 Bottle + 9 Lightweight Pouches</div>
            <p className="text-emerald-900">Total packaging mass: ~95g plastic (-66% material reduction).</p>
          </div>

          <div className="p-4 bg-emerald-700 text-white rounded-xl space-y-2 shadow-xs">
            <span className="font-bold text-emerald-200 uppercase tracking-wider text-[10px] block">
              Environmental & Financial ROI
            </span>
            <div className="text-xl font-bold text-white">Break-Even: Cycle 3</div>
            <p className="text-emerald-100">-58% net carbon footprint per 1,000 product doses delivered.</p>
          </div>
        </div>
      </div>

      {/* REFILL FEASIBILITY AUDIT BY PRODUCT */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Portfolio Refill Qualification</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-3">Current Architecture</th>
                <th className="py-3 px-3">Proposed Refill Format</th>
                <th className="py-3 px-3">Break-Even</th>
                <th className="py-3 px-3">10-Cycle Mass Reduction</th>
                <th className="py-3 px-3">Estimated CO₂e Delta</th>
                <th className="py-3 px-3">Consumer Convenience</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {systems.map((s: any) => (
                <tr key={s.product_id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{s.sku}</div>
                  </td>
                  <td className="py-3 px-3">
                    {s.is_current_refill ? (
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                        Active Refill System
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        Single-Use Format
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{s.refill_type}</td>
                  <td className="py-3 px-3 text-slate-700">{s.break_even_cycles} cycles</td>
                  <td className="py-3 px-3 text-emerald-700 font-bold">-{s.material_reduction_10_cycles_pct}% mass</td>
                  <td className="py-3 px-3 text-emerald-700 font-bold">-{s.estimated_co2e_reduction_pct}% CO₂e</td>
                  <td className="py-3 px-3 text-slate-600">{s.consumer_convenience_rating}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        onSelectProduct(s.product_id);
                        onNavigate('simulator');
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 font-semibold rounded text-xs transition-colors"
                    >
                      Simulate System &rarr;
                    </button>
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

