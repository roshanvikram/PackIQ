import React, { useState, useEffect } from 'react';
import {
  Minimize2,
  AlertTriangle,
  CheckCircle2,
  Box,
  Truck,
  ArrowRight,
  TrendingDown,
  Info,
  ChevronRight
} from 'lucide-react';
import { fetchMinimization } from '@/services/api';

export default function PackagingMinimizationView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMinimization().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Calculating volumetric empty-space ratios & cardboard optimization potential...
      </div>
    );
  }

  const { ceiling_threshold_pct, non_compliant_count, items } = data || { items: [] };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              PPWR Art. 10 / 24
            </span>
            <span className="text-xs text-slate-500">Packaging Minimization & Freight Efficiency</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">Packaging Minimization Engine</h1>
          <p className="text-sm text-slate-500 mt-1">
            Detects excess headspace, void volume, and oversized secondary cartons exceeding the 40% ceiling threshold.
          </p>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs flex items-center gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">PPWR Ceiling</span>
            <strong className="text-slate-900 text-base">{ceiling_threshold_pct}% Max</strong>
          </div>
          <div className="h-8 w-[1px] bg-slate-200"></div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Non-Compliant SKUs</span>
            <strong className="text-rose-600 text-base">{non_compliant_count} SKUs</strong>
          </div>
        </div>
      </div>

      {/* MATHEMATICAL FORMULA EXPLAINER */}
      <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
            Standard Minimization Formula
          </span>
          <div className="font-mono text-sm font-bold text-slate-900 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 inline-block">
            Empty Space Ratio = ((Outer Pack Volume - Product Volume) / Outer Pack Volume) &times; 100%
          </div>
        </div>
        <p className="text-xs text-slate-500 max-w-md">
          Secondary boxes must be engineered to the minimum necessary dimensions. Unnecessary internal collars,
          oversized foam blocks, and aesthetic headspace are subject to redesign mandates under PPWR Art. 10 / 24.
        </p>
      </div>

      {/* MINIMIZATION RANKING TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Portfolio Empty-Space Ratio Audit</h3>
          <span className="text-xs text-slate-500">Sorted by highest empty space percentage</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Product Dimensions (mm)</th>
                <th className="py-3 px-3">Outer Pack Dimensions (mm)</th>
                <th className="py-3 px-3">Product Vol</th>
                <th className="py-3 px-3">Pack Vol</th>
                <th className="py-3 px-3">Empty Space %</th>
                <th className="py-3 px-3">Right-Sizing Potential</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((i: any) => (
                <tr key={i.product_id} className={`hover:bg-slate-50 ${i.exceeds_ppwr_ceiling ? 'bg-rose-50/20' : ''}`}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{i.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{i.sku}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-600">{i.category}</td>
                  <td className="py-3 px-3 text-slate-700 font-mono">{i.product_dimensions_mm}</td>
                  <td className="py-3 px-3 text-slate-700 font-mono">{i.pack_dimensions_mm}</td>
                  <td className="py-3 px-3 text-slate-600">{i.product_vol_cm3} cm³</td>
                  <td className="py-3 px-3 text-slate-600">{i.pack_vol_cm3} cm³</td>
                  <td className="py-3 px-3">
                    <span
                      className={`font-bold px-2 py-0.5 rounded ${
                        i.empty_space_pct > 40
                          ? 'bg-rose-100 text-rose-800'
                          : i.empty_space_pct > 25
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {i.empty_space_pct}%
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    {i.potential_vol_reduction_pct > 0 ? (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <TrendingDown className="w-3.5 h-3.5" />
                        -{i.potential_vol_reduction_pct}% volume
                      </span>
                    ) : (
                      <span className="text-slate-400">Optimized</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        onSelectProduct(i.product_id);
                        onNavigate('simulator');
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 font-semibold rounded transition-colors"
                    >
                      Right-Size &rarr;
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

