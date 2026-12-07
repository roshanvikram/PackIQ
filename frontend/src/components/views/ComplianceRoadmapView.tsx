import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  User,
  DollarSign,
  ChevronRight,
  Sparkles,
  X
} from 'lucide-react';
import { fetchRoadmap, createRoadmapAction, fetchProducts } from '@/services/api';

export default function ComplianceRoadmapView({ onNavigate }: { onNavigate?: (tab: any) => void }) {
  const [actions, setActions] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null); // null = all years
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newYear, setNewYear] = useState(2026);
  const [newPriority, setNewPriority] = useState('P1-Urgent');
  const [newProdId, setNewProdId] = useState<number | null>(null);
  const [newOwner, setNewOwner] = useState('Elena Rostova (Packaging Lead)');
  const [newDate, setNewDate] = useState('2026-Q4');
  const [newCost, setNewCost] = useState(5000);
  const [newImpact, setNewImpact] = useState('+15% Circularity, -20% CO2e');
  const [newDep, setNewDep] = useState('Supplier tooling requalification');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProducts().then(setProducts);
    loadActions();
  }, [selectedYear]);

  const loadActions = () => {
    setLoading(true);
    fetchRoadmap(selectedYear || undefined).then((res) => {
      setActions(res);
      setLoading(false);
    });
  };

  const handleCreateAction = async () => {
    if (!newTitle.trim()) {
      alert("Action title is required.");
      return;
    }
    setSaving(true);
    try {
      await createRoadmapAction({
        target_year: newYear,
        priority: newPriority,
        product_id: newProdId,
        title: newTitle,
        description: `Scheduled action for ${newYear} packaging optimization roadmap.`,
        responsible_owner: newOwner,
        target_date: newDate,
        estimated_cost_eur: newCost,
        expected_impact: newImpact,
        dependencies: newDep,
        status: "In Progress"
      });
      setIsModalOpen(false);
      setNewTitle('');
      loadActions();
    } catch (err: any) {
      alert("Error creating action: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const phases = [
    { year: 2026, label: '2026: Foundation & Baseline', focus: 'ERP data cleanup, weight harmonization, packaging minimization' },
    { year: 2027, label: '2027: Supplier CoC & Evidence', focus: 'ISCC PLUS renewals, mass-balance audit, green claims defense' },
    { year: 2028, label: '2028: Recyclability & D4R', focus: 'All-polyolefin pump conversion, carbon-black elimination' },
    { year: 2029, label: '2029: PCR Scale & Refill Systems', focus: 'Reach >=30% PCR in plastics, launch refill pouch formats' },
    { year: 2030, label: '2030: PPWR Full Compliance', focus: 'Zero Class D/E packaging on market, technical dossiers complete' },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              Strategic Transformation
            </span>
            <span className="text-xs text-slate-500">Suggested Planning Milestones (Not Legal Advice)</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            Compliance & Circularity Roadmap 2026–2030
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Phased multi-year engineering trajectory to systematically eliminate packaging gaps and achieve full PPWR readiness.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add Roadmap Action
        </button>
      </div>

      {/* PHASE TIMELINE NAVIGATION CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {phases.map((p) => {
          const isSelected = selectedYear === p.year;
          return (
            <div
              key={p.year}
              onClick={() => setSelectedYear(selectedYear === p.year ? null : p.year)}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                isSelected
                  ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-extrabold text-slate-900">{p.year}</span>
                <span className="text-[10px] font-semibold text-emerald-700">Phase {p.year - 2025}</span>
              </div>
              <div className="font-bold text-xs text-slate-800 line-clamp-1">{p.label.split(':')[1]}</div>
              <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{p.focus}</p>
            </div>
          );
        })}
      </div>

      {/* ACTIONS LIST */}
      <div className="space-y-4">
        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading roadmap items...</div>
        ) : (
          actions.map((act) => (
            <div
              key={act.id}
              className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-xs bg-slate-900 text-white px-2 py-0.5 rounded">
                    {act.target_year}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      act.priority === 'P1-Urgent'
                        ? 'bg-rose-100 text-rose-800'
                        : act.priority === 'P2-High'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {act.priority}
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">{act.title}</h3>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">Target: <strong>{act.target_date}</strong></span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      act.status === 'Completed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {act.status}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{act.description}</p>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl text-xs border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Responsible Owner</span>
                  <strong className="text-slate-800">{act.responsible_owner}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Estimated Budget</span>
                  <strong className="text-slate-800">€{act.estimated_cost_eur.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Expected Impact</span>
                  <strong className="text-emerald-700">{act.expected_impact}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Dependencies</span>
                  <span className="text-slate-600">{act.dependencies}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* CREATE ACTION MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Add 2026-2030 Roadmap Action</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Action Title</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Right-size secondary boxes for Haircare lines..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Phase Year</label>
                  <select
                    value={newYear}
                    onChange={(e) => setNewYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  >
                    {[2026, 2027, 2028, 2029, 2030].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  >
                    <option value="P1-Urgent">P1-Urgent</option>
                    <option value="P2-High">P2-High</option>
                    <option value="P3-Medium">P3-Medium</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Responsible Owner</label>
                  <input
                    type="text"
                    value={newOwner}
                    onChange={(e) => setNewOwner(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Milestone</label>
                  <input
                    type="text"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    placeholder="2027-Q2"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Expected Compliance Impact</label>
                <input
                  type="text"
                  value={newImpact}
                  onChange={(e) => setNewImpact(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateAction}
                disabled={saving}
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
              >
                {saving ? "Saving..." : "Add Action"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

