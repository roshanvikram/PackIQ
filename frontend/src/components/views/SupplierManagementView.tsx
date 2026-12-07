import React, { useState, useEffect } from 'react';
import {
  Truck,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  FileText,
  CheckCircle2,
  ExternalLink,
  ChevronDown,
  Building,
  Mail,
  Award,
  RefreshCw
} from 'lucide-react';
import { fetchSuppliers, verifySupplier } from '@/services/api';

export default function SupplierManagementView() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    loadSuppliers();
  }, []);

  const loadSuppliers = () => {
    setLoading(true);
    fetchSuppliers().then((res) => {
      setSuppliers(res);
      if (res.length > 0) setSelectedSupplier(res[0]);
      setLoading(false);
    });
  };

  const handleUpdateStatus = async (status: string) => {
    if (!selectedSupplier) return;
    setVerifying(true);
    try {
      await verifySupplier(
        selectedSupplier.id,
        status,
        `Supplier status updated to ${status} by Compliance Lead.`
      );
      loadSuppliers();
    } catch (err: any) {
      alert("Error updating status: " + err.message);
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Loading supplier intelligence profiles & certification records...
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Supply Chain Due Diligence
            </span>
            <span className="text-xs text-slate-500">CSDDD & PPWR Art. 38 Compliance</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Supplier Intelligence & Traceability
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track vendor risk ratings, active and expired certificates (ISCC PLUS, FSC, EuCertPlast), and supplied packaging BOM parts.
          </p>
        </div>
      </div>

      {/* SUPPLIER SPLIT VIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Supplier Profiles List (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          {suppliers.map((s) => {
            const isSelected = selectedSupplier?.id === s.id;
            return (
              <div
                key={s.id}
                onClick={() => setSelectedSupplier(s)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/40 shadow-xs ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-mono font-bold text-slate-500">{s.code}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      s.verification_status === 'Verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.verification_status === 'Action Required'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.verification_status}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-900">{s.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Country: {s.country} • Quality Score: <strong className="text-slate-800">{s.overall_score}/100</strong>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 text-slate-500">
                  <span>{s.supplied_components.length} supplied components</span>
                  <span className="text-emerald-700 font-medium">{s.certificates.length} certificates on file</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Detailed Supplier Profile & Evidence Dossier (7 cols) */}
        {selectedSupplier && (
          <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">{selectedSupplier.code}</span>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">{selectedSupplier.name}</h2>
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                  <span>Contact: <strong>{selectedSupplier.contact_name}</strong></span>
                  <span>•</span>
                  <span>Email: <strong>{selectedSupplier.email}</strong></span>
                </div>
              </div>

              {/* Status Update Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleUpdateStatus('Verified')}
                  disabled={verifying}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs"
                >
                  Mark Verified
                </button>
                <button
                  onClick={() => handleUpdateStatus('Action Required')}
                  disabled={verifying}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold text-xs rounded-lg transition-colors"
                >
                  Flag Issue
                </button>
              </div>
            </div>

            {/* Vendor Notes */}
            <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-200/60">
              <strong>Quality Profile:</strong> {selectedSupplier.notes}
            </div>

            {/* Certificates Table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Registered Compliance Certificates
                </h4>
                <span className="text-[11px] text-slate-400">{selectedSupplier.certificates.length} registered</span>
              </div>

              {selectedSupplier.certificates.length === 0 ? (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>
                    Zero third-party environmental or quality certificates registered for this vendor. PCR claims cannot be verified.
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedSupplier.certificates.map((cert: any) => (
                    <div
                      key={cert.id}
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                        cert.status === 'Active'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-rose-50/70 border-rose-200'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <strong className="text-slate-900">{cert.type}</strong>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                              cert.status === 'Active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {cert.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {cert.number} • Body: {cert.issuing_body}
                        </div>
                        <p className="text-[10px] text-slate-400">Scope: {cert.scope}</p>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Expiry Date</span>
                        <strong className={cert.status === 'Active' ? 'text-slate-800' : 'text-rose-600'}>
                          {cert.expiry_date}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Supplied Packaging Components */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Supplied Packaging Components in Digital Twin
              </h4>
              <div className="space-y-2">
                {selectedSupplier.supplied_components.map((c: any) => (
                  <div key={c.id} className="p-2.5 bg-slate-50 rounded-lg text-xs flex items-center justify-between">
                    <div>
                      <strong className="text-slate-800">{c.name}</strong>
                      <span className="text-slate-400 ml-2">({c.material})</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">{c.product_sku}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

