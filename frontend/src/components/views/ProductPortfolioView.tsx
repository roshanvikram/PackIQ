import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  Layers,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Package,
  Sparkles,
  Recycle,
  Flame,
  ChevronRight
} from 'lucide-react';
import { fetchProducts } from '@/services/api';

interface PortfolioProps {
  onSelectProduct: (id: number) => void;
  onNavigate: (tab: any) => void;
}

export default function ProductPortfolioView({ onSelectProduct, onNavigate }: PortfolioProps) {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchProducts()
      .then((data) => {
        setProducts(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const categories = ['All', 'Haircare', 'Skincare', 'Bodycare', 'Fragrance', 'Suncare'];

  const filtered = products.filter((p) => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Packaging Product Portfolio</h1>
          <p className="text-sm text-slate-500 mt-1">
            20 Consumer goods packaging specifications with live circularity scores and compliance readiness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('diagnostics')}
            className="px-3.5 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold rounded-lg hover:bg-amber-100 transition-colors flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            View Active Findings
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by SKU or product name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 text-slate-800"
          />
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading products...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">SKU / Product Name</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">BOM Items</th>
                  <th className="py-3 px-3">Circularity Score</th>
                  <th className="py-3 px-3">RecyClass</th>
                  <th className="py-3 px-3">PPWR Status</th>
                  <th className="py-3 px-3">Carbon (g CO₂e)</th>
                  <th className="py-3 px-3">Empty Space</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">{p.sku}</div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="text-[11px] font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                        {p.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-slate-700">
                      {p.components_count} parts
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{p.circularity_score}</span>
                        <div className="w-12 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full ${
                              p.circularity_score >= 80
                                ? 'bg-emerald-600'
                                : p.circularity_score >= 60
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${p.circularity_score}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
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
                    <td className="py-3.5 px-3">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          p.compliance_status === 'Compliant'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : p.compliance_status === 'At Risk'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {p.compliance_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 font-medium">
                      {p.carbon_gco2} g
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`font-semibold ${
                          p.empty_space_pct > 40.0 ? 'text-rose-600' : 'text-slate-700'
                        }`}
                      >
                        {p.empty_space_pct}%
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => {
                          onSelectProduct(p.id);
                          onNavigate('digital-twin');
                        }}
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded-lg text-xs transition-colors inline-flex items-center gap-1"
                      >
                        Digital Twin
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

