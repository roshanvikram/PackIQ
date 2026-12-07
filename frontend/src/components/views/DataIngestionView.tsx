import React, { useState, useEffect } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Database,
  History,
  FileText,
  RefreshCw,
  Sparkles,
  Info
} from 'lucide-react';
import { analyzeFile, commitFile, fetchIngestHistory } from '@/services/api';

export default function DataIngestionView() {
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [columnMapping, setColumnMapping] = useState<any>({});
  const [history, setHistory] = useState<any[]>([]);
  const [commitResult, setCommitResult] = useState<any>(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = () => {
    fetchIngestHistory().then(setHistory).catch(console.error);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      runAnalysis(selected);
    }
  };

  const runAnalysis = async (selectedFile: File) => {
    setAnalyzing(true);
    setCommitResult(null);
    try {
      const res = await analyzeFile(selectedFile);
      setAnalysisResult(res);
      setColumnMapping(res.detected_mapping || {});
    } catch (err: any) {
      alert("Error parsing file: " + err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLoadSampleCSV = async () => {
    // Generate synthetic CSV on the fly for immediate demonstration
    const csvContent = `product_sku,product_name,category,component_name,material_type,weight_g,declared_pcr_percent,supplier_code
SKU-HC-101,Aura Luxe Premium Shampoo 250ml,Haircare,Bottle Body,Virgin PET,28.5,0,SUP-ECO-01
SKU-HC-101,Aura Luxe Premium Shampoo 250ml,Haircare,Pump Dispenser,PP + Metal Spring,12.0,0,SUP-LUX-07
SKU-HC-102,Aura Luxe Restorative Conditioner 250ml,Haircare,Extruded Tube,rHDPE,22.0,50,SUP-ALP-02
SKU-SK-201,Hydra-Boost Intensive Facial Serum 30ml,Skincare,Glass Dropper Bottle,Glass,48.0,40,SUP-NOR-03
SKU-NEW-901,Revitalizing Marine Eye Cream 15ml,Skincare,Inner Glass Pot,Glass,34.0,30,SUP-NOR-03
SKU-NEW-901,Revitalizing Marine Eye Cream 15ml,Skincare,Aluminum Screw Lid,Aluminum,6.5,40,SUP-CLO-04
SKU-NEW-902,Ultra-Hydrating Body Lotion 400ml,Bodycare,rPET Cylindrical Bottle,rPET,35.0,100,SUP-ECO-01
SKU-NEW-902,Ultra-Hydrating Body Lotion 400ml,Bodycare,Mono-PP Lotion Pump,Virgin PP,14.0,0,SUP-ALP-02`;

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const sampleFile = new File([blob], 'supplier_bom_declaration_sample.csv', { type: 'text/csv' });
    setFile(sampleFile);
    runAnalysis(sampleFile);
  };

  const handleCommit = async () => {
    if (!file) return;
    setCommitting(true);
    try {
      const res = await commitFile(file, columnMapping);
      setCommitResult(res);
      loadHistory();
    } catch (err: any) {
      alert("Error committing records: " + err.message);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Multi-Source Data Ingestion</h1>
          <p className="text-sm text-slate-500 mt-1">
            Guided ingestion workflow with schema auto-mapping, unit validation, duplicate checking, and provenance tracking.
          </p>
        </div>
        <button
          onClick={handleLoadSampleCSV}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-2"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
          Load Demo Supplier BOM CSV
        </button>
      </div>

      {/* Guided Ingestion Steps Timeline */}
      <div className="grid grid-cols-5 gap-2 text-center text-xs">
        <div className="p-3 bg-white border border-emerald-500/50 rounded-xl shadow-xs">
          <div className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold mx-auto mb-1 flex items-center justify-center">1</div>
          <span className="font-bold text-slate-800">Upload File</span>
        </div>
        <div className={`p-3 bg-white border rounded-xl shadow-xs ${analysisResult ? 'border-emerald-500/50' : 'border-slate-200'}`}>
          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold mx-auto mb-1 flex items-center justify-center">2</div>
          <span className="font-semibold text-slate-700">Detect Schema</span>
        </div>
        <div className={`p-3 bg-white border rounded-xl shadow-xs ${analysisResult ? 'border-emerald-500/50' : 'border-slate-200'}`}>
          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold mx-auto mb-1 flex items-center justify-center">3</div>
          <span className="font-semibold text-slate-700">Validate Types</span>
        </div>
        <div className={`p-3 bg-white border rounded-xl shadow-xs ${analysisResult ? 'border-emerald-500/50' : 'border-slate-200'}`}>
          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold mx-auto mb-1 flex items-center justify-center">4</div>
          <span className="font-semibold text-slate-700">Check Conflicts</span>
        </div>
        <div className={`p-3 bg-white border rounded-xl shadow-xs ${commitResult ? 'border-emerald-500' : 'border-slate-200'}`}>
          <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold mx-auto mb-1 flex items-center justify-center">5</div>
          <span className="font-semibold text-slate-700">Commit Digital Twin</span>
        </div>
      </div>

      {/* DRAG AND DROP UPLOAD ZONE */}
      <div className="bg-white p-8 rounded-2xl border-2 border-dashed border-slate-300 hover:border-emerald-500 transition-colors text-center relative">
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileChange}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div className="flex flex-col items-center justify-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-700 shadow-sm">
            <UploadCloud className="w-7 h-7" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              {file ? file.name : "Drag and drop your Packaging BOM or Supplier Declaration"}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Supports CSV, Excel (.xlsx, .xls). Retains source filename, record IDs, and audit provenance.
            </p>
          </div>
          <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors pointer-events-none">
            Browse Computer Files
          </button>
        </div>
      </div>

      {analyzing && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-3">
          <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
          Parsing schema, verifying column types, and matching product identifiers...
        </div>
      )}

      {/* ANALYSIS AND SCHEMA MAPPING PANEL */}
      {analysisResult && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Detected File Structure & Schema Mapping</h3>
              <p className="text-xs text-slate-500">
                File: <strong>{analysisResult.filename}</strong> • {analysisResult.total_rows} records detected
              </p>
            </div>
            {analysisResult.can_import ? (
              <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Schema Validated
              </span>
            ) : (
              <span className="text-xs font-semibold text-rose-800 bg-rose-100 px-3 py-1 rounded-full flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-700" />
                Validation Errors Detected
              </span>
            )}
          </div>

          {/* Validation Warnings */}
          {analysisResult.validation_issues && analysisResult.validation_issues.length > 0 && (
            <div className="space-y-2">
              {analysisResult.validation_issues.map((iss: any, idx: number) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg text-xs flex items-center gap-2.5 ${
                    iss.severity === 'Error'
                      ? 'bg-rose-50 border border-rose-200 text-rose-800'
                      : 'bg-amber-50 border border-amber-200 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{iss.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Column Mapping Grid */}
          <div>
            <h4 className="text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
              Standard Packaging Schema Fields
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {Object.entries(columnMapping).map(([stdKey, mappedCol]: [string, any]) => (
                <div key={stdKey} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                  <label className="text-[11px] font-bold text-slate-600 block capitalize">
                    {stdKey.replace(/_/g, ' ')}
                  </label>
                  <select
                    value={mappedCol || ''}
                    onChange={(e) => setColumnMapping({ ...columnMapping, [stdKey]: e.target.value })}
                    className="w-full mt-1.5 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 font-medium text-slate-800"
                  >
                    <option value="">-- Not Mapped --</option>
                    {analysisResult.columns.map((c: string) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Sample Preview Table */}
          {analysisResult.preview_data && (
            <div>
              <h4 className="text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">
                Raw Data Preview (First 5 records)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-semibold">
                    <tr>
                      {analysisResult.columns.map((c: string) => (
                        <th key={c} className="py-2 px-3 whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analysisResult.preview_data.map((row: any, i: number) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {analysisResult.columns.map((c: string) => (
                          <td key={c} className="py-2 px-3 whitespace-nowrap text-slate-600">
                            {String(row[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Source Provenance Notice */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
            <Info className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
            <div>
              <strong>Source-Level Provenance Enabled:</strong> Every imported field retains original file reference,
              import timestamp, and owner. In case of conflicting values with existing specs, records are routed to the
              Data Quality Engine without silent overwriting.
            </div>
          </div>

          {/* Commit Action Button */}
          <div className="flex justify-end pt-2">
            <button
              onClick={handleCommit}
              disabled={committing || !analysisResult.can_import}
              className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {committing ? "Ingesting..." : "Confirm & Ingest Records"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* COMMIT RESULT NOTIFICATION */}
      {commitResult && (
        <div className="p-5 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-start gap-4">
          <CheckCircle2 className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-emerald-900">Ingestion Completed Successfully</h4>
            <p className="text-xs text-emerald-800">{commitResult.message}</p>
            <div className="flex items-center gap-4 text-xs font-medium text-emerald-700 pt-2">
              <span>Imported Records: <strong>{commitResult.records_imported}</strong></span>
              <span>•</span>
              <span>Conflicts Detected: <strong>{commitResult.conflicts_detected}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* INGESTION AUDIT HISTORY */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Source Ingestion Audit Trail</h3>
            <p className="text-xs text-slate-500">History of uploaded BOM files and supplier declarations</p>
          </div>
          <button onClick={loadHistory} className="text-xs text-slate-500 hover:text-emerald-700 flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-y border-slate-100">
              <tr>
                <th className="py-2.5 px-3">Filename</th>
                <th className="py-2.5 px-2">Type</th>
                <th className="py-2.5 px-2">Uploaded By</th>
                <th className="py-2.5 px-2">Date</th>
                <th className="py-2.5 px-2">Records</th>
                <th className="py-2.5 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-400">
                    No files ingested in current session yet.
                  </td>
                </tr>
              ) : (
                history.map((doc: any) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-800 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-emerald-700" />
                      {doc.filename}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600">{doc.file_type}</td>
                    <td className="py-2.5 px-2 text-slate-600">{doc.uploaded_by}</td>
                    <td className="py-2.5 px-2 text-slate-500">{doc.upload_date}</td>
                    <td className="py-2.5 px-2 font-bold text-slate-700">{doc.record_count}</td>
                    <td className="py-2.5 px-2">
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                        {doc.parse_status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

