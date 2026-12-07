import React, { useState, useEffect } from 'react';
import {
  History,
  ShieldCheck,
  User,
  Clock,
  FileText,
  Search,
  Filter,
  RefreshCw,
  Info
} from 'lucide-react';
import { fetchAuditLogs } from '@/services/api';

export default function AuditGovernanceView() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = () => {
    setLoading(true);
    fetchAuditLogs().then((res) => {
      setLogs(res);
      setLoading(false);
    });
  };

  const filtered = logs.filter(
    (l) =>
      l.actor_name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      l.action_type.toLowerCase().includes(searchFilter.toLowerCase()) ||
      l.reason.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Traceability & Compliance
            </span>
            <span className="text-xs text-slate-500">Immutable Governance Audit Log</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Audit Trail & Human Governance History
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Complete historical record of all human-in-the-loop decisions, spec edits, evidence requests, and supplier verifications.
          </p>
        </div>

        <button
          onClick={loadLogs}
          className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 shadow-xs transition-colors flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Audit Trail
        </button>
      </div>

      {/* FILTER BAR */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-4 text-xs">
        <div className="relative w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search audit records by actor, action, or reason..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
          />
        </div>
        <span className="text-slate-500 font-medium">{filtered.length} audit entries recorded</span>
      </div>

      {/* AUDIT LOG TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading audit entries...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-3">Actor</th>
                  <th className="py-3 px-3">Action Type</th>
                  <th className="py-3 px-3">Entity</th>
                  <th className="py-3 px-4">Value Transition (Old &rarr; New)</th>
                  <th className="py-3 px-4">Mandatory Audit Justification</th>
                  <th className="py-3 px-3">Evidence Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                      {l.timestamp}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{l.actor_name}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded">
                        {l.action_type}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {l.entity_type} #{l.entity_id}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {l.old_value && (
                        <div className="text-[11px] text-slate-400 line-through truncate max-w-xs">{l.old_value}</div>
                      )}
                      <div className="font-medium text-slate-900 truncate max-w-xs">{l.new_value}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium max-w-md">
                      &quot;{l.reason}&quot;
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                      {l.evidence_reference || 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="p-4 bg-slate-100 rounded-2xl text-xs text-slate-500">
        <strong>Immutable Governance Rule:</strong> All human review actions, accepted findings, rejected anomalies,
        and manual weight modifications are cryptographically ordered and permanently stored to comply with PPWR Article 38
        due diligence records.
      </div>
    </div>
  );
}

