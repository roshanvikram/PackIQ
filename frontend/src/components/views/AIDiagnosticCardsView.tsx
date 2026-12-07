import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  FileCheck,
  Scale,
  ShieldAlert,
  ArrowRight,
  TrendingUp,
  DollarSign,
  HelpCircle,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import { fetchFindings, reviewFinding } from '@/services/api';

export default function AIDiagnosticCardsView({ onNavigate }: { onNavigate?: (tab: any) => void }) {
  const [findings, setFindings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFinding, setSelectedFinding] = useState<any>(null);
  const [filterType, setFilterType] = useState('All');

  useEffect(() => {
    fetchFindings().then((res) => {
      setFindings(res.findings || []);
      if (res.findings && res.findings.length > 0) {
        setSelectedFinding(res.findings[0]);
      }
      setLoading(false);
    });
  }, []);

  const types = ['All', 'Recycling Disruptor', 'Weight Mismatch', 'Unverified PCR', 'Excessive Empty Space', 'Expired Certificate'];

  const filtered = findings.filter((f) => filterType === 'All' || f.finding_type === filterType);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Generating explainable engineering diagnostic cards...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Core Platform Capability
            </span>
            <span className="text-xs text-slate-500">14-Dimension Technical Evidence Cards</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            AI Explainable Diagnostic Cards
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Traceable engineering diagnostics linking physical packaging defects to root causes, financial exposures, and alternative designs.
          </p>
        </div>
      </div>

      {/* Type Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setFilterType(t)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
              filterType === t
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* SPLIT VIEW: Left list of cards, Right detailed 14-dimension card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left selector column */}
        <div className="lg:col-span-5 space-y-3 max-h-[820px] overflow-y-auto pr-1">
          {filtered.map((f) => {
            const isSelected = selectedFinding?.id === f.id;
            return (
              <div
                key={f.id}
                onClick={() => setSelectedFinding(f)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/40 shadow-xs ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-mono font-bold text-slate-500 text-[10px]">{f.finding_code}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      f.severity === 'Critical'
                        ? 'bg-rose-100 text-rose-800'
                        : f.severity === 'High'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {f.severity}
                  </span>
                </div>
                <div className="font-bold text-xs text-slate-900 leading-snug">{f.title}</div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">
                  Product: {f.product_name} (`{f.product_sku}`)
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 text-slate-400">
                  <span className="font-semibold text-slate-600">{f.finding_type}</span>
                  <span className="text-emerald-700 font-bold">{Math.round(f.confidence_score * 100)}% Confidence</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right 14-Dimension Detailed Diagnostic Card */}
        {selectedFinding && (
          <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            {/* 1. Header & Finding Title */}
            <div className="border-b border-slate-100 pb-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                  {selectedFinding.finding_code}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-xs">Human Verification:</span>
                  <span className="font-bold text-xs text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                    {selectedFinding.verification_status}
                  </span>
                </div>
              </div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">{selectedFinding.title}</h2>
            </div>

            {/* 2 & 3. Affected Product and Component */}
            <div className="grid grid-cols-2 gap-4 p-3.5 bg-slate-50 rounded-xl text-xs border border-slate-200/60">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Affected Product</span>
                <strong className="text-slate-900">{selectedFinding.product_name}</strong>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{selectedFinding.product_sku}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Detection Type</span>
                <strong className="text-slate-900">{selectedFinding.finding_type}</strong>
                <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                  AI Confidence: {Math.round(selectedFinding.confidence_score * 100)}%
                </div>
              </div>
            </div>

            {/* 4 & 5. What is Wrong & Evidence from Source Records */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                What is Wrong & Source Evidence
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs bg-amber-50/50 p-3 rounded-xl border border-amber-200/60">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold block">ERP Spec Master Record</span>
                  <span className="font-semibold text-slate-800">{selectedFinding.erp_value}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-bold block">Supplier Tech Data Sheet / Weighing</span>
                  <span className="font-semibold text-slate-800">{selectedFinding.supplier_value}</span>
                </div>
              </div>
              <div className="text-xs text-slate-600 pt-1">
                Measured Variance: <strong className="text-rose-600">{selectedFinding.difference_val}</strong>
              </div>
            </div>

            {/* 6 & 7. Technical Root Cause & Why It Matters */}
            <div className="space-y-3 text-xs">
              <div>
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">
                  Technical Root Cause
                </h4>
                <p className="text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/60 leading-relaxed">
                  {selectedFinding.root_cause}
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">
                  Why It Matters & Technical Implications
                </h4>
                <p className="text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/60 leading-relaxed">
                  {selectedFinding.technical_implication}
                </p>
              </div>
            </div>

            {/* 8 & 9. Potential Compliance Implications & Estimated Financial Exposure */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/40 space-y-1">
                <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider">
                  Compliance Implications (PPWR)
                </span>
                <p className="text-slate-700 text-xs">
                  Risks non-compliance with PPWR design-for-recycling and recycled content verification criteria by 2030.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-1">
                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                  Estimated Financial Exposure
                </span>
                <div className="text-sm font-bold text-amber-950">{selectedFinding.financial_exposure_est}</div>
                <p className="text-[10px] text-slate-500">Modeled based on EPR fee surcharges and audit penalties.</p>
              </div>
            </div>

            {/* 10, 11 & 12. Recommended Engineering Fix, Alternative Material & Expected Score Improvement */}
            <div className="p-4 bg-emerald-50/80 border border-emerald-300 rounded-xl space-y-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-950 font-bold text-sm">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                Recommended Engineering Fix
              </div>
              <p className="text-slate-700 leading-relaxed">{selectedFinding.recommendation}</p>
              <div className="pt-2 border-t border-emerald-200/80 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold block">Alternative Specification:</span>
                  <span className="text-emerald-900 font-semibold">{selectedFinding.suggested_fix}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-bold block">Expected Score Improvement:</span>
                  <span className="text-emerald-700 font-bold">+18 pts Circularity (Class D &rarr; Class A)</span>
                </div>
              </div>
            </div>

            {/* Human Verification Action Bar */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 italic">
                *Never invent certainty of recyclability. All values modeled under documented assumptions.
              </span>
              <button
                onClick={() => onNavigate && onNavigate('data-quality')}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs"
              >
                Execute Governance Decision
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

