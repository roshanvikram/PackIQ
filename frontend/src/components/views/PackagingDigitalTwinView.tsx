import React, { useState, useEffect } from 'react';
import {
  Box,
  Layers,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Save,
  RotateCcw,
  Sparkles,
  Info,
  ChevronDown,
  Building,
  Scale,
  Percent,
  Flame
} from 'lucide-react';
import { fetchProductDetail, updateComponentSpec, fetchProducts } from '@/services/api';

interface DigitalTwinProps {
  productId: number;
  onSelectProduct: (id: number) => void;
  onNavigate: (tab: any) => void;
}

export default function PackagingDigitalTwinView({ productId, onSelectProduct, onNavigate }: DigitalTwinProps) {
  const [data, setData] = useState<any>(null);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingComp, setEditingComp] = useState<any>(null);
  const [editDisruptor, setEditDisruptor] = useState(false);
  const [editWeight, setEditWeight] = useState<number>(0);
  const [editPcr, setEditPcr] = useState<number>(0);
  const [editMaterial, setEditMaterial] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    fetchProducts().then(setAllProducts).catch(console.error);
    loadDetail(productId);
  }, [productId]);

  const loadDetail = (id: number) => {
    setLoading(true);
    fetchProductDetail(id)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  const handleStartEdit = (comp: any) => {
    setEditingComp(comp);
    setEditWeight(comp.weight_g);
    setEditPcr(comp.evidence_pcr_percent);
    setEditMaterial(comp.material_type);
    setEditDisruptor(!!comp.contains_metal_or_disruptor);
    setEditReason('Spec weight update based on latest QA measurement sheet');
    setSuccessMsg('');
  };

  const handleSaveEdit = async () => {
    if (!editingComp || !data) return;
    setSaving(true);
    try {
      const res = await updateComponentSpec(data.product.id, editingComp.id, {
        contains_metal_or_disruptor: editDisruptor,
        weight_g: editWeight,
        evidence_pcr_percent: editPcr,
        material_type: editMaterial,
        reason: editReason
      });
      setSuccessMsg(res.changed_fields?.length ? `Saved ${res.changed_fields.join(', ')}. Circularity ${res.circularity_before} → ${res.circularity_after}; 2030 status: ${res.compliance_status}.` : 'No changes to save.');
      setEditingComp(null);
      loadDetail(productId);
    } catch (err: any) {
      alert("Error saving component: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-500 text-xs">
        <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mr-3"></div>
        Loading packaging digital twin records & component hierarchy...
      </div>
    );
  }

  if (!data) return <div className="text-slate-500 text-xs">Product not found.</div>;

  const { product, components, assessment, findings } = data;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Product Selector & Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
              {product.sku}
            </span>
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
              {product.category}
            </span>
            {product.is_refill_system && (
              <span className="text-xs font-semibold text-blue-800 bg-blue-100 px-2.5 py-0.5 rounded-full">
                Refill System
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Brand: {product.brand} • Annual Sales Volume: {product.annual_sales_units.toLocaleString()} units
          </p>
        </div>

        {/* Product Dropdown Selector */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-bold text-slate-600 whitespace-nowrap">Switch Product:</label>
          <select
            value={productId}
            onChange={(e) => onSelectProduct(Number(e.target.value))}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 font-medium text-slate-800 max-w-xs"
          >
            {allProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          {successMsg}
        </div>
      )}

      {/* QUICK METRICS BAR */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Circularity Score</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {assessment.circularity_score} <span className="text-xs font-normal text-slate-400">/ 100</span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700">Indicative RecyClass {assessment.indicative_grade}</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Total Pack Weight</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {product.total_pack_weight_g} <span className="text-xs font-normal text-slate-400">g</span>
          </div>
          <span className="text-[10px] text-slate-500">Ratio to net: {product.packaging_to_product_ratio}x</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Verified PCR Content</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {assessment.verified_pcr_pct}%
          </div>
          <span className="text-[10px] text-amber-600 font-medium">({assessment.declared_pcr_pct}% claimed)</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Empty Space Ratio</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {product.empty_space.empty_space_pct}%
          </div>
          <span className={`text-[10px] font-bold ${product.empty_space.empty_space_pct > 40 ? 'text-rose-600' : 'text-emerald-700'}`}>
            {product.empty_space.empty_space_pct > 40 ? 'Exceeds 40% ceiling' : 'Compliant'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Carbon Footprint</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {assessment.carbon_footprint_gco2} <span className="text-xs font-normal text-slate-400">g CO₂e</span>
          </div>
          <span className="text-[10px] text-slate-500">{assessment.annual_carbon_tonnes} t / year</span>
        </div>
      </div>

      {/* VISUAL PACKAGING BREAKDOWN & HIERARCHY */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <h3 className="font-bold text-sm text-slate-900 mb-4">Packaging Component Hierarchy & Breakdown</h3>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {components.map((c: any, idx: number) => {
            const isDisruptor = c.contains_metal_or_disruptor;
            return (
              <div
                key={c.id}
                className={`p-4 rounded-xl border transition-all ${
                  isDisruptor
                    ? 'border-rose-300 bg-rose-50/40'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-slate-500">
                    Step {idx + 1} • {c.role}
                  </span>
                  {isDisruptor && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                      Disruptor
                    </span>
                  )}
                </div>

                <div className="font-bold text-slate-900 text-sm">{c.name}</div>
                <div className="text-xs text-emerald-800 font-semibold mt-0.5">{c.material_type}</div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{c.sub_material}</p>

                <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Weight</span>
                    <strong className="text-slate-800">{c.weight_g} g</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">PCR</span>
                    <strong className="text-emerald-700">{c.evidence_pcr_percent}%</strong>
                  </div>
                  <button
                    onClick={() => handleStartEdit(c)}
                    className="p-1 rounded text-slate-400 hover:text-emerald-700 hover:bg-slate-100 transition-colors"
                    title="Edit specification"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* EDIT COMPONENT MODAL / INLINE EDITOR */}
      {editingComp && (
        <div className="p-6 bg-emerald-50 border border-emerald-300 rounded-2xl shadow-sm animate-in fade-in">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-emerald-700" />
              <h3 className="font-bold text-sm text-emerald-950">
                Edit Component Specification: <u>{editingComp.name}</u>
              </h3>
            </div>
            <button
              onClick={() => setEditingComp(null)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Material Substrate</label>
              <select
                value={editMaterial}
                onChange={(e) => setEditMaterial(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="Virgin PET">Virgin PET</option>
                <option value="rPET">rPET (Post-Consumer)</option>
                <option value="Virgin HDPE">Virgin HDPE</option>
                <option value="rHDPE">rHDPE</option>
                <option value="Virgin PP">Virgin PP</option>
                <option value="rPP">rPP</option>
                <option value="Glass">Flint Glass</option>
                <option value="Paperboard">Paperboard (FSC)</option>
                <option value="Aluminum">Aluminum</option>
                <option value="Multi-material / Other">Multi-material</option>
                {!["Virgin PET","rPET","Virgin HDPE","rHDPE","Virgin PP","rPP","Glass","Paperboard","Aluminum","Multi-material / Other"].includes(editingComp.material_type) && (
                  <option value={editingComp.material_type}>{editingComp.material_type} (current)</option>
                )}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Component Weight (g)</label>
              <input
                type="number"
                step="0.1"
                value={editWeight}
                onChange={(e) => setEditWeight(parseFloat(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Evidence PCR %</label>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                value={editPcr}
                onChange={(e) => setEditPcr(parseFloat(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Audit Justification Reason</label>
              <input
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for change..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <label className="mt-4 flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={editDisruptor} onChange={(e) => setEditDisruptor(e.target.checked)} className="w-4 h-4 accent-teal-600" />
            Contains a sorting disruptor (metal spring, carbon black, non-separable laminate)
          </label>

          <div className="flex justify-end gap-3 mt-4">
            <button
              onClick={() => setEditingComp(null)}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveEdit}
              disabled={saving}
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-xs transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Spec & Recalculate"}
            </button>
          </div>
        </div>
      )}

      {/* DETAILED BILL OF MATERIALS (BOM) TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Packaging Bill of Materials (BOM)</h3>
          <span className="text-xs text-slate-500 font-medium">{components.length} components registered</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Component Name</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Material Composition</th>
                <th className="py-3 px-3">Weight (g)</th>
                <th className="py-3 px-3">ERP Weight</th>
                <th className="py-3 px-3">PCR % (Claim / Verif)</th>
                <th className="py-3 px-3">D4R Recyclability</th>
                <th className="py-3 px-3">Supplier</th>
                <th className="py-3 px-3">Carbon (g CO₂e)</th>
                <th className="py-3 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {components.map((c: any) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {c.name}
                    {c.contains_metal_or_disruptor && (
                      <span className="ml-2 text-[9px] px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 font-bold">
                        Disruptor
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      {c.role}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-700 font-medium">
                    {c.material_type}
                    <div className="text-[10px] text-slate-400">{c.sub_material}</div>
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-800">{c.weight_g} g</td>
                  <td className="py-3 px-3 text-slate-500">
                    {c.erp_declared_weight_g ? `${c.erp_declared_weight_g} g` : 'N/A'}
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-emerald-800">{c.evidence_pcr_percent}%</span>
                    <span className="text-slate-400 ml-1">/ {c.declared_pcr_percent}%</span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        c.recyclability_designation === 'Compatible'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {c.recyclability_designation}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    {c.supplier ? (
                      <div>
                        <div className="font-semibold text-slate-800">{c.supplier.name}</div>
                        <div className="text-[10px] text-slate-400">{c.supplier.code}</div>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-700 font-medium">{c.estimated_carbon_gco2} g</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleStartEdit(c)}
                      className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded transition-colors"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ASSOCIATED FINDINGS FOR THIS PRODUCT */}
      {findings && findings.length > 0 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Active Data Quality & Compliance Findings</h3>
              <p className="text-xs text-slate-500">{findings.length} findings detected on this packaging specification</p>
            </div>
            <button
              onClick={() => onNavigate('diagnostics')}
              className="text-xs text-emerald-700 font-semibold hover:underline"
            >
              Open Diagnostic Cards &rarr;
            </button>
          </div>

          <div className="space-y-3">
            {findings.map((f: any) => (
              <div
                key={f.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{f.title}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                        f.severity === 'Critical'
                          ? 'bg-rose-100 text-rose-800'
                          : f.severity === 'High'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{f.root_cause}</p>
                  <p className="text-emerald-800 font-medium mt-1">Recommended Fix: {f.suggested_fix}</p>
                </div>
                <button
                  onClick={() => onNavigate('diagnostics')}
                  className="px-3 py-1 bg-white border border-slate-200 text-slate-700 font-semibold rounded hover:bg-slate-50 whitespace-nowrap"
                >
                  Review
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

