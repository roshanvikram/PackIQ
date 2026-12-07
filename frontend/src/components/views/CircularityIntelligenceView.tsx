import React, { useState, useEffect } from 'react';
import {
  Recycle,
  Sparkles,
  AlertTriangle,
  Award,
  ChevronRight,
  TrendingUp,
  Info
} from 'lucide-react';
import { fetchCircularity } from '@/services/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';

export default function CircularityIntelligenceView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCircularity().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Calculating Material Circularity Index (MCI) contributions...
      </div>
    );
  }

  const { average_circularity, grade_distribution, products, methodology } = data || {};

  const gradeChartData = [
    { grade: 'Class A (>=88%)', count: grade_distribution.A || 0 },
    { grade: 'Class B (75-87%)', count: grade_distribution.B || 0 },
    { grade: 'Class C (60-74%)', count: grade_distribution.C || 0 },
    { grade: 'Class D (45-59%)', count: grade_distribution.D || 0 },
    { grade: 'Class E (30-44%)', count: grade_distribution.E || 0 },
    { grade: 'Class F (<30%)', count: grade_distribution.F || 0 }
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Circularity Intelligence
            </span>
            <span className="text-xs text-slate-500">MCI-Inspired Explainable Methodology</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">Packaging Circularity Engine</h1>
          <p className="text-sm text-slate-500 mt-1">
            Component-level scoring, material contribution breakdown, weakest element alerts, and recyclability pathways.
          </p>
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div>
            <span className="text-[10px] text-slate-400 font-bold block uppercase">Portfolio Average</span>
            <div className="text-2xl font-bold text-emerald-700">{average_circularity} <span className="text-xs text-slate-400 font-normal">/ 100</span></div>
          </div>
          <Award className="w-8 h-8 text-emerald-600" />
        </div>
      </div>

      {/* METHODOLOGY CARD */}
      <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex items-start gap-3 text-xs text-emerald-950">
        <Info className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
        <div>
          <strong>Documented Methodology:</strong> {methodology}
          <div className="text-[11px] text-emerald-800 mt-1">
            Scoring evaluates 4 transparent dimensions: Verified Recycled Content (max 30 pts), Design for Recycling Stream Compatibility (max 40 pts), Packaging Material Efficiency & Minimization (max 20 pts), and Reuse/Refill System Architecture (10 bonus pts).
          </div>
        </div>
      </div>

      {/* CHARTS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* RecyClass Grade Distribution */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="font-bold text-sm text-slate-900 mb-1">Indicative RecyClass Grade Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Number of packaging designs by internal indicative recyclability class</p>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeChartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="grade" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Dimension Radar Model */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="font-bold text-sm text-slate-900 mb-1">Circularity Dimension Breakdown</h3>
          <p className="text-xs text-slate-500 mb-4">Weighting factors across 4 core circularity pillars</p>

          <div className="h-64 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={[
                { subject: 'Recycled Content (30%)', A: 65, fullMark: 100 },
                { subject: 'Recyclability D4R (40%)', A: 78, fullMark: 100 },
                { subject: 'Material Efficiency (20%)', A: 82, fullMark: 100 },
                { subject: 'Reuse & Refill (10%)', A: 35, fullMark: 100 },
                { subject: 'Traceability CoC', A: 70, fullMark: 100 }
              ]}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fill: '#475569' }} />
                <PolarRadiusAxis />
                <Radar name="Portfolio" dataKey="A" stroke="#047857" fill="#10b981" fillOpacity={0.4} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* PRODUCT CIRCULARITY RANKINGS TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Circularity Scores by Product (Ascending Risk Order)</h3>
          <span className="text-xs text-slate-500">Products with lowest scores prioritized for redesign</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">SKU / Product</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Circularity Score</th>
                <th className="py-3 px-3">Indicative Grade</th>
                <th className="py-3 px-3">Weakest Packaging Component</th>
                <th className="py-3 px-3">Refillable?</th>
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
                  <td className="py-3 px-3 text-slate-600">{p.category}</td>
                  <td className="py-3 px-3">
                    <span className="font-bold text-slate-900 text-sm">{p.circularity_score}</span>
                    <span className="text-slate-400 text-[10px]"> / 100</span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        ['A', 'B'].includes(p.indicative_grade)
                          ? 'bg-emerald-100 text-emerald-800'
                          : ['C', 'D'].includes(p.indicative_grade)
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      Class {p.indicative_grade}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-semibold text-rose-700">
                    {p.weakest_component}
                  </td>
                  <td className="py-3 px-3">
                    {p.is_refill ? (
                      <span className="text-emerald-700 font-bold">Yes (Refill System)</span>
                    ) : (
                      <span className="text-slate-400">Single-use</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        onSelectProduct(p.product_id);
                        onNavigate('digital-twin');
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 font-semibold rounded transition-colors text-xs inline-flex items-center gap-1"
                    >
                      Optimize Spec
                      <ChevronRight className="w-3.5 h-3.5" />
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

