import React, { useState, useEffect } from 'react';
import {
  Percent,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  ShieldAlert,
  ChevronRight,
  TrendingDown,
  Info
} from 'lucide-react';
import { fetchRecycledContent } from '@/services/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

export default function RecycledContentReadinessView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRecycledContent().then((res) => {
      setData(res);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Evaluating verified vs declared recycled plastic content (PCR)...
      </div>
    );
  }

  const { portfolio_declared_pcr_pct, portfolio_verified_pcr_pct, unverified_claim_gap_pct, products } = data || { products: [] };

  const chartData = products.slice(0, 10).map((p: any) => ({
    sku: p.sku,
    Declared: p.declared_pcr_pct,
    Verified: p.verified_pcr_pct,
    Target: p.target_2030_pct
  }));

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              PPWR Article 7 Compliance
            </span>
            <span className="text-xs text-slate-500">Green Claims Directive Verification</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Recycled Content (PCR) Readiness
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Detects unverified supplier claims, chain-of-custody gaps, and measures readiness against the 2030 30-35% PCR targets.
          </p>
        </div>
      </div>

      {/* METRIC CARDS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500">Portfolio Declared PCR Claim</span>
          <div className="mt-2 text-3xl font-bold text-slate-900">{portfolio_declared_pcr_pct}%</div>
          <p className="text-xs text-slate-400 mt-1">Supplier invoice declarations</p>
        </div>

        <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500">Evidence-Backed Verified PCR</span>
          <div className="mt-2 text-3xl font-bold text-emerald-700">{portfolio_verified_pcr_pct}%</div>
          <p className="text-xs text-emerald-600 font-medium mt-1">Backed by active ISCC PLUS / EuCertPlast</p>
        </div>

        <div className="p-6 bg-white rounded-2xl border border-amber-200 bg-amber-50/30 shadow-xs">
          <span className="text-xs font-medium text-amber-800">Unverified Green Claims Exposure</span>
          <div className="mt-2 text-3xl font-bold text-amber-700">-{unverified_claim_gap_pct}% Gap</div>
          <p className="text-xs text-amber-700 mt-1">Claims lacking third-party audit trail</p>
        </div>
      </div>

      {/* COMPARISON CHART */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <h3 className="font-bold text-sm text-slate-900 mb-1">Declared vs Evidence-Backed PCR by SKU</h3>
        <p className="text-xs text-slate-500 mb-4">Comparison with PPWR 2030 mandatory threshold line</p>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="sku" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
              <Tooltip />
              <Legend verticalAlign="top" height={36} />
              <Bar dataKey="Declared" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Verified" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Target" fill="#d97706" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* DETAILED TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Product Plastic Recycled Content Audit</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-3">Plastic Weight</th>
                <th className="py-3 px-3">Declared PCR</th>
                <th className="py-3 px-3">Verified PCR</th>
                <th className="py-3 px-3">Audit Gap</th>
                <th className="py-3 px-3">Target 2030</th>
                <th className="py-3 px-3">Chain of Custody</th>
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
                  <td className="py-3 px-3 font-medium text-slate-700">{p.plastic_weight_g} g</td>
                  <td className="py-3 px-3 text-slate-600">{p.declared_pcr_pct}%</td>
                  <td className="py-3 px-3 font-bold text-emerald-700">{p.verified_pcr_pct}%</td>
                  <td className="py-3 px-3">
                    {p.verification_gap_pct > 0 ? (
                      <span className="text-rose-600 font-bold">-{p.verification_gap_pct}% gap</span>
                    ) : (
                      <span className="text-emerald-700 font-medium">Verified</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-700 font-semibold">{p.target_2030_pct}%</td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        p.chain_of_custody_status === 'Verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.chain_of_custody_status === 'Unverified Claim'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {p.chain_of_custody_status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        onSelectProduct(p.product_id);
                        onNavigate('digital-twin');
                      }}
                      className="text-emerald-700 font-semibold hover:underline"
                    >
                      Audit &rarr;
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

