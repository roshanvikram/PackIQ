import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Filter,
  Check,
  X,
  FileCheck,
  Send,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Cpu
} from 'lucide-react';
import { fetchFindings, reviewFinding } from '@/services/api';

export default function DataQualityEngineView({ onNavigate }: { onNavigate?: (tab: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [reviewModalFinding, setReviewModalFinding] = useState<any>(null);
  const [reviewDecision, setReviewDecision] = useState('Accepted');
  const [reviewReason, setReviewReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadFindings();
  }, []);

  const loadFindings = () => {
    setLoading(true);
    fetchFindings()
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  const handleOpenReview = (f: any) => {
    setReviewModalFinding(f);
    setReviewDecision('Accepted');
    setReviewReason('Verified against latest supplier certificate audit batch #2026-08.');
  };

  const handleConfirmReview = async () => {
    if (!reviewModalFinding || !reviewReason.trim()) {
      alert("A mandatory justification reason is required for audit trail governance.");
      return;
    }
    setSubmitting(true);
    try {
      await reviewFinding(reviewModalFinding.id, reviewDecision, reviewReason);
      setReviewModalFinding(null);
      loadFindings();
    } catch (err: any) {
      alert("Error saving review: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Executing automated packaging data intelligence diagnostics...
      </div>
    );
  }

  const { findings, ground_truth_metrics } = data || { findings: [], ground_truth_metrics: {} };

  const filtered = findings.filter((f: any) => {
    const matchSev = filterSeverity === 'All' || f.severity === filterSeverity;
    const matchStat = filterStatus === 'All' || f.verification_status === filterStatus;
    return matchSev && matchStat;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Data Quality & Anomaly Engine</h1>
          <p className="text-sm text-slate-500 mt-1">
            Deterministic rule validation combined with AI diagnostic classification and human-in-the-loop governance.
          </p>
        </div>
      </div>

      {/* GROUND TRUTH BENCHMARK TEST BANNER */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 text-white p-6 rounded-2xl shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-700/80 px-2 py-0.5 rounded text-emerald-200">
                Ground-Truth Benchmark
              </span>
              <span className="text-xs text-emerald-300">Planted Error Detection Verification</span>
            </div>
            <h3 className="text-lg font-bold tracking-tight">
              Planted Issue Detection: {ground_truth_metrics.planted_errors_detected} / {ground_truth_metrics.known_planted_errors} Synthetic Defects Identified
            </h3>
            <p className="text-xs text-emerald-200/80 max-w-2xl">
              {ground_truth_metrics.method} Findings refresh automatically when data changes —{' '}
              {ground_truth_metrics.auto_resolved_count || 0} resolved by data corrections so far.
            </p>
            {(ground_truth_metrics.false_positives?.length > 0 || ground_truth_metrics.missed?.length > 0) && (
              <div className="text-[11px] text-amber-200 space-y-0.5 pt-1">
                {ground_truth_metrics.false_positives?.length > 0 && <div>False positives: {ground_truth_metrics.false_positives.join('; ')}</div>}
                {ground_truth_metrics.missed?.length > 0 && <div>Missed: {ground_truth_metrics.missed.join('; ')}</div>}
              </div>
            )}
          </div>

          <div className="flex items-center gap-6 bg-white/10 px-5 py-3 rounded-xl border border-white/10 backdrop-blur-xs">
            <div className="text-center">
              <div className="text-2xl font-extrabold text-emerald-300">{ground_truth_metrics.detection_recall_pct}%</div>
              <div className="text-[10px] text-emerald-200 uppercase tracking-wider font-semibold">Recall</div>
            </div>
            <div className="h-8 w-[1px] bg-white/20"></div>
            <div className="text-center">
              <div className="text-2xl font-extrabold text-white">{ground_truth_metrics.precision_pct}%</div>
              <div className="text-[10px] text-emerald-200 uppercase tracking-wider font-semibold">Precision</div>
            </div>
            <div className="h-8 w-[1px] bg-white/20"></div>
            <div className="text-center">
              <div className="text-2xl font-extrabold text-amber-300">{ground_truth_metrics.pending_review_count}</div>
              <div className="text-[10px] text-amber-200 uppercase tracking-wider font-semibold">Pending</div>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER CONTROLS */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-600">Severity:</span>
            {['All', 'Critical', 'High', 'Medium', 'Low'].map((s) => (
              <button
                key={s}
                onClick={() => setFilterSeverity(s)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  filterSeverity === s
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-600">Status:</span>
            {['All', 'Pending', 'Accepted', 'Corrected', 'Rejected', 'Escalated'].map((st) => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  filterStatus === st
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <span className="text-slate-500 font-medium">Showing {filtered.length} findings</span>
      </div>

      {/* FINDINGS LIST */}
      <div className="space-y-4">
        {filtered.map((f: any) => {
          const isPending = f.verification_status === 'Pending';
          return (
            <div
              key={f.id}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all space-y-4"
            >
              {/* Finding Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                    {f.finding_code}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      f.severity === 'Critical'
                        ? 'bg-rose-100 text-rose-800'
                        : f.severity === 'High'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {f.severity}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {f.finding_type}
                  </span>
                  {f.is_planted_error && (
                    <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded">
                      Benchmark Test Case
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      f.verification_status === 'Pending'
                        ? 'bg-amber-100 text-amber-800'
                        : f.verification_status === 'Accepted'
                        ? 'bg-emerald-100 text-emerald-800'
                        : f.verification_status === 'Corrected'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {f.verification_status}
                  </span>
                  {isPending && (
                    <button
                      onClick={() => handleOpenReview(f)}
                      className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      Human Review
                    </button>
                  )}
                </div>
              </div>

              {/* Title & Product Info */}
              <div>
                <h3 className="font-bold text-base text-slate-900">{f.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Affected Product: <strong>{f.product_name}</strong> (`{f.product_sku}`)
                </p>
              </div>

              {/* Conflict Value Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-xl text-xs border border-slate-200/60">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">ERP Master Value</span>
                  <strong className="text-slate-800 text-xs">{f.erp_value}</strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Supplier Declared / Measured</span>
                  <strong className="text-slate-800 text-xs">{f.supplier_value}</strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Discrepancy / Variance</span>
                  <strong className="text-rose-600 font-bold text-xs">{f.difference_val}</strong>
                </div>
              </div>

              {/* Explanations & Impacts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="font-bold text-slate-700 block">Technical Root Cause:</span>
                  <p className="text-slate-600 leading-relaxed">{f.root_cause}</p>
                </div>
                <div className="space-y-1">
                  <span className="font-bold text-slate-700 block">Compliance & Financial Implication:</span>
                  <p className="text-slate-600 leading-relaxed">
                    {f.technical_implication} <strong className="text-slate-800 block mt-1">{f.financial_exposure_est}</strong>
                  </p>
                </div>
              </div>

              {/* Recommended Fix */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs flex items-start gap-2.5 text-emerald-900">
                <Sparkles className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong>Recommended Engineering Fix:</strong> {f.recommendation}
                  <div className="text-emerald-700 font-medium mt-0.5">Action: {f.suggested_fix}</div>
                </div>
              </div>

              {/* Reviewed Decision Note if resolved */}
              {f.resolution_notes && (
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span>
                    Reviewed by <strong>{f.reviewed_by}</strong> on {f.reviewed_at}: &quot;{f.resolution_notes}&quot;
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* HUMAN-IN-THE-LOOP REVIEW MODAL */}
      {reviewModalFinding && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-700" />
                <h3 className="font-bold text-sm text-slate-900">Human Governance Review</h3>
              </div>
              <button
                onClick={() => setReviewModalFinding(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <span className="text-xs font-mono font-bold text-slate-500">{reviewModalFinding.finding_code}</span>
              <h4 className="font-bold text-slate-900 text-sm mt-0.5">{reviewModalFinding.title}</h4>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Decision Type</label>
                <div className="grid grid-cols-4 gap-2">
                  {['Accepted', 'Corrected', 'Rejected', 'Escalated'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setReviewDecision(d)}
                      className={`py-2 text-center rounded-lg font-bold border transition-all ${
                        reviewDecision === d
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Mandatory Audit Justification Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="Explain why this decision was taken (recorded to immutable audit trail)..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-600 text-slate-800"
                ></textarea>
              </div>

              <div className="p-2.5 bg-slate-50 rounded-lg text-[11px] text-slate-500">
                Action will be permanently recorded with your user credentials in the compliance audit trail.
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setReviewModalFinding(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReview}
                disabled={submitting}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-xs transition-colors disabled:opacity-50"
              >
                {submitting ? "Recording..." : "Confirm Decision"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

