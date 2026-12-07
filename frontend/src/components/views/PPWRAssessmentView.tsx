import React, { useState, useEffect } from 'react';
import {
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Scale,
  Calendar,
  Layers,
  ChevronDown,
  Info,
  ArrowRight
} from 'lucide-react';
import { fetchPPWRAssessment, fetchProducts, fetchDossier } from '@/services/api';

export default function PPWRAssessmentView({ onSelectProduct, onNavigate }: { onSelectProduct: (id: number) => void; onNavigate: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedProdId, setSelectedProdId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProducts().then((prods) => {
      setProducts(prods);
      if (prods.length > 0) {
        setSelectedProdId(prods[0].id);
        loadAssessment(prods[0].id);
      }
    });
  }, []);

  const loadAssessment = (pId: number) => {
    setLoading(true);
    fetchPPWRAssessment(pId)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  const handleProductChange = (id: number) => {
    setSelectedProdId(id);
    loadAssessment(id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Evaluating packaging specifications against EU PPWR regulatory articles...
      </div>
    );
  }

  const { product, assessment_cards, overall_status } = data || { assessment_cards: [] };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              EU Regulation Readiness
            </span>
            <span className="text-xs text-slate-500">Regulation (EU) 2025/40 gap assessment</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">PPWR Regulatory Assessment</h1>
          <p className="text-sm text-slate-500 mt-1">
            Rule-by-rule evaluation against Articles 5, 6, 7, 10, 12, 24 and 38 — each card shows the calculation, threshold and missing evidence.
          </p>
        </div>

        {/* Product Picker */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-600">Product:</label>
          <select
            value={selectedProdId || ''}
            onChange={(e) => handleProductChange(Number(e.target.value))}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 font-medium max-w-xs focus:ring-1 focus:ring-emerald-600"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Product Summary Header Banner */}
      {product && (
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm">{product.name}</div>
              <div className="text-xs text-slate-500 font-mono">{product.sku}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button onClick={async () => { const d = await fetchDossier(product.id); const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `PACKIQ_dossier_${product.sku}.json`; a.click(); URL.revokeObjectURL(a.href); }} className="btn-aurora px-3 py-1.5 rounded-xl text-[11px] font-semibold">Export technical dossier</button>
            <div>
              <span className="text-[10px] text-slate-400 font-bold block uppercase">Overall Status</span>
              <span
                className={`font-bold px-2 py-0.5 rounded-full ${
                  overall_status === 'Compliant'
                    ? 'bg-emerald-100 text-emerald-800'
                    : overall_status === 'At Risk'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {overall_status}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PPWR REQUIREMENT CARDS */}
      <div className="space-y-4">
        {assessment_cards.map((req: any, idx: number) => {
          const isCompliant = req.status === 'Compliant';
          const isEvidence = req.status === 'Evidence Required';
          const isCritical = req.risk_severity === 'Critical';
          return (
            <div
              key={idx}
              className={`p-6 bg-white rounded-2xl border shadow-xs transition-all space-y-4 ${
                isCompliant || isEvidence
                  ? 'border-slate-200'
                  : isCritical
                  ? 'border-rose-300 bg-rose-50/10'
                  : 'border-amber-300 bg-amber-50/10'
              }`}
            >
              {/* Top Row: Article Name, Status & Severity */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                    {req.rule_id}
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">{req.title}</h3>
                  <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                    {req.category}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Effective: {req.effective_year}</span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      isCompliant
                        ? 'bg-emerald-100 text-emerald-800'
                        : isEvidence
                        ? 'bg-sky-100 text-sky-800'
                        : isCritical
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {req.status}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      req.risk_severity === 'Critical'
                        ? 'bg-rose-200 text-rose-900'
                        : req.risk_severity === 'High'
                        ? 'bg-amber-200 text-amber-900'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    Risk: {req.risk_severity}
                  </span>
                </div>
              </div>

              {/* Requirement vs Available Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Required Criterion
                  </span>
                  <p className="text-slate-800 font-medium">{req.required_info}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Available Digital Twin Data
                  </span>
                  <p className="text-slate-800 font-medium">{req.available_info}</p>
                </div>
              </div>

              {/* Missing Evidence */}
              <div className="text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                  Missing Documentation / Evidence
                </span>
                <p className={`font-medium ${isCompliant ? 'text-emerald-700' : isEvidence ? 'text-sky-700' : 'text-rose-700'}`}>
                  {req.missing_evidence}
                </p>
              </div>

              {req.calculation && (
                <div className="text-[11px] text-slate-500 font-mono bg-white/50 rounded-lg px-3 py-2">
                  <span className="font-sans font-bold uppercase tracking-wider text-[10px] text-slate-400 mr-2">Calculation</span>{req.calculation}
                  {req.legal_reference && <span className="font-sans ml-2 text-slate-400">· {req.legal_reference}</span>}
                </div>
              )}

              {/* Recommended Action */}
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong>Recommended Compliance Action:</strong> {req.recommended_action}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Regulatory Disclaimers Notice */}
      <div className="p-4 bg-slate-100 rounded-2xl text-xs text-slate-500 leading-relaxed">
        <strong>Regulatory Disclaimer:</strong> PACKIQ AI assessments are explainable engineering models designed for
        internal project planning and readiness forecasting. They do not constitute official EU regulatory certification,
        accredited laboratory test reports, or guaranteed legal compliance.
      </div>
    </div>
  );
}

