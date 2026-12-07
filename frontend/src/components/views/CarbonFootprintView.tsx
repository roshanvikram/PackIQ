import React, { useState, useEffect } from 'react';
import {
  Flame,
  Leaf,
  TrendingDown,
  TrendingUp,
  BarChart2,
  Info,
  ChevronRight,
  ArrowRight
} from 'lucide-react';
import { fetchCarbon } from '@/services/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

const COLORS = ['#059669', '#10b981', '#34d399', '#6ee7b7', '#a7f3d0', '#cbd5e1'];

export default function CarbonFootprintView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCarbon().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Calculating cradle-to-gate packaging material carbon emissions...
      </div>
    );
  }

  const { total_annual_tonnes_co2e, potential_annual_savings_tonnes, material_breakdown, products, disclaimer } = data || { products: [], material_breakdown: [] };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Carbon Footprint Intelligence
            </span>
            <span className="text-xs text-slate-500">Cradle-to-Gate Material LCA Factor Engine</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">Packaging Carbon Footprint</h1>
          <p className="text-sm text-slate-500 mt-1">
            Modeled emissions by material substrate, virgin vs recycled blend offsets, and simulated decarbonization pathways.
          </p>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs flex items-center gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Annual Emissions</span>
            <strong className="text-slate-900 text-base">{total_annual_tonnes_co2e} t CO₂e</strong>
          </div>
          <div className="h-8 w-[1px] bg-slate-200"></div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Potential Savings</span>
            <strong className="text-emerald-700 text-base">-{potential_annual_savings_tonnes} t CO₂e</strong>
          </div>
        </div>
      </div>

      {/* CHARTS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Carbon Breakdown by Material Substrate */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="font-bold text-sm text-slate-900 mb-1">Emissions Contribution by Packaging Substrate</h3>
          <p className="text-xs text-slate-500 mb-4">Total annual tonnes CO₂e across portfolio</p>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={material_breakdown.slice(0, 6)} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="material" tick={{ fontSize: 11, fill: '#64748b' }} angle={-15} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" t" />
                <Tooltip />
                <Bar dataKey="tonnes_co2e" fill="#047857" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Emission Factors Reference Table */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="font-bold text-sm text-slate-900 mb-1">Reference Emission Factors (kg CO₂e / kg)</h3>
          <p className="text-xs text-slate-500 mb-4">PlasticsEurope & ecoinvent 2024 database references</p>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
              <span>Virgin PET</span>
              <strong className="text-slate-800">2.35 kg CO₂e/kg</strong>
            </div>
            <div className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg text-emerald-900">
              <span className="font-medium">100% Recycled PET (rPET)</span>
              <strong className="text-emerald-700">0.72 kg CO₂e/kg (-69.4%)</strong>
            </div>
            <div className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
              <span>Virgin HDPE</span>
              <strong className="text-slate-800">2.10 kg CO₂e/kg</strong>
            </div>
            <div className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg text-emerald-900">
              <span className="font-medium">Recycled HDPE (rHDPE)</span>
              <strong className="text-emerald-700">0.85 kg CO₂e/kg (-59.5%)</strong>
            </div>
            <div className="flex items-center justify-between p-2 bg-slate-50 rounded-lg">
              <span>Primary Aluminum</span>
              <strong className="text-slate-800">8.20 kg CO₂e/kg</strong>
            </div>
            <div className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg text-emerald-900">
              <span className="font-medium">Recycled Aluminum</span>
              <strong className="text-emerald-700">1.20 kg CO₂e/kg (-85.3%)</strong>
            </div>
          </div>
        </div>
      </div>

      {/* PRODUCT CARBON AUDIT TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Packaging Emissions by Product SKU</h3>
          <span className="text-xs text-slate-500">Includes annual volume scaling</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-3">Carbon / Pack</th>
                <th className="py-3 px-3">Annual Sales</th>
                <th className="py-3 px-3">Annual Carbon</th>
                <th className="py-3 px-3">Potential Decarbonization</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p: any) => (
                <tr key={p.product_id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{p.sku}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{p.carbon_per_pack_gco2} g CO₂e</td>
                  <td className="py-3 px-3 text-slate-600">{p.annual_sales_units.toLocaleString()} units</td>
                  <td className="py-3 px-3 font-bold text-slate-900">{p.annual_carbon_tonnes} tonnes</td>
                  <td className="py-3 px-3">
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" />
                      -{p.potential_saving_tonnes} t / yr (-{p.potential_saving_pct}%)
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        onSelectProduct(p.product_id);
                        onNavigate('simulator');
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 font-semibold rounded transition-colors text-xs inline-flex items-center gap-1"
                    >
                      Simulate Reduction
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* LCA Scope Disclaimer */}
      <div className="p-4 bg-slate-100 rounded-2xl text-xs text-slate-500">
        <strong>LCA Scope Disclaimer:</strong> {disclaimer}
      </div>
    </div>
  );
}

