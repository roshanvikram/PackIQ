import React, { useState, useEffect, useRef } from 'react';
import {
  ScanEye,
  Camera,
  UploadCloud,
  Search,
  Sparkles,
  Layers,
  Recycle,
  Flame,
  ShieldAlert,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Printer,
  X,
  ChevronRight,
  Eye,
  Info,
  ExternalLink,
  RefreshCw,
  Edit3,
  Save,
  Check,
  ChevronDown,
  BarChart3,
  Box,
  Truck,
  Leaf
} from 'lucide-react';
import {
  analyzeVisionPackaging,
  simulateVisionChanges,
  fetchVisionPresets
} from '@/services/api';

type VisionTab = 'bom' | 'recyclability' | 'carbon' | 'simulator' | 'diagnostics' | 'evidence';

const viewTypeOptions = [
  { id: 'front', label: 'Front View' },
  { id: 'back', label: 'Back & Ingredients' },
  { id: 'bottom', label: 'Bottom & RIC Code' },
  { id: 'cap', label: 'Cap & Closure' },
  { id: 'pump', label: 'Pump & Dispenser' },
  { id: 'label', label: 'Label Detail' },
  { id: 'carton', label: 'Secondary Carton' },
];

export default function VisionAIView() {
  // Input States
  const [productName, setProductName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Hair Care');
  const [fillVolume, setFillVolume] = useState<number | ''>(250);

  // Images state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [fileViewTypes, setFileViewTypes] = useState<string[]>([]);

  // Webcam Capture States
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Analysis Progress States
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [report, setReport] = useState<any | null>(null);
  const [activeReportTab, setActiveReportTab] = useState<VisionTab>('bom');

  // Presets
  const [presets, setPresets] = useState<any[]>([]);

  // Edit Component Modal
  const [editingCompIndex, setEditingCompIndex] = useState<number | null>(null);
  const [editFormData, setEditFormData] = useState<any>({});

  // What-If Simulator in Report
  const [simComponents, setSimComponents] = useState<any[]>([]);
  const [simDimensions, setSimDimensions] = useState<any>({ prod_l: 55, prod_w: 55, prod_h: 175, pack_l: 62, pack_w: 62, pack_h: 185 });
  const [simIsRefill, setSimIsRefill] = useState(false);
  const [simulationResult, setSimulationResult] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);

  // Load Presets on Mount & Run Default Analysis
  useEffect(() => {
    fetchVisionPresets()
      .then((data) => {
        if (data && data.length > 0) {
          setPresets(data);
        }
      })
      .catch(() => {});

    // Automatically run initial showcase analysis for instant experience
    runPresetAnalysis('Hydra Boost Gentle Cleansing Shampoo 250ml', "L'Aura Essentials", '3600523456789', 'Hair Care', 250);
  }, []);

  // WebCam handling
  const startCamera = async () => {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      alert('Unable to access device camera. Please upload an image file instead.');
      setIsCameraOpen(false);
    }
  };

  const captureCameraSnapshot = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) {
          const file = new File([blob], `camera_capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
          const previewUrl = URL.createObjectURL(blob);
          setSelectedFiles((prev) => [...prev, file]);
          setFilePreviews((prev) => [...prev, previewUrl]);
          setFileViewTypes((prev) => [...prev, 'front']);
        }
      }, 'image/jpeg', 0.95);
    }
    closeCamera();
  };

  const closeCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      const newPreviews = files.map((f) => URL.createObjectURL(f));
      const newViews = files.map(() => 'front');

      setSelectedFiles((prev) => [...prev, ...files]);
      setFilePreviews((prev) => [...prev, ...newPreviews]);
      setFileViewTypes((prev) => [...prev, ...newViews]);
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => prev.filter((_, i) => i !== index));
    setFileViewTypes((prev) => prev.filter((_, i) => i !== index));
  };

  const updateFileView = (index: number, newView: string) => {
    setFileViewTypes((prev) => {
      const copy = [...prev];
      copy[index] = newView;
      return copy;
    });
  };

  const runPresetAnalysis = async (pName: string, bName: string, bCode: string, cat: string, vol: number) => {
    setProductName(pName);
    setBrandName(bName);
    setBarcode(bCode);
    setCategory(cat);
    setFillVolume(vol);

    executeAnalysis(pName, bName, bCode, cat, vol, []);
  };

  const executeAnalysis = async (
    pName = productName,
    bName = brandName,
    bCode = barcode,
    cat = category,
    vol = fillVolume,
    files = selectedFiles
  ) => {
    setIsAnalyzing(true);
    setAnalysisStep(1);

    // Simulated progress steps for premium transparency
    const t1 = setTimeout(() => setAnalysisStep(2), 500);
    const t2 = setTimeout(() => setAnalysisStep(3), 1100);
    const t3 = setTimeout(() => setAnalysisStep(4), 1700);

    try {
      const res = await analyzeVisionPackaging({
        files,
        imageViews: fileViewTypes,
        productName: pName,
        brand: bName,
        barcode: bCode,
        category: cat,
        fillVolumeMl: typeof vol === 'number' ? vol : undefined
      });

      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      setAnalysisStep(5);

      setTimeout(() => {
        setReport(res);
        setIsAnalyzing(false);

        // Initialize simulator with the predicted BOM
        if (res.packaging_bill_of_materials) {
          setSimComponents(JSON.parse(JSON.stringify(res.packaging_bill_of_materials)));
        }
      }, 400);
    } catch (err: any) {
      alert(`Vision AI analysis failed: ${err.message || 'Please verify connection.'}`);
      setIsAnalyzing(false);
    }
  };

  // What-If Simulator Update
  const handleSimulate = async (comps = simComponents, dims = simDimensions, refill = simIsRefill) => {
    setIsSimulating(true);
    try {
      const res = await simulateVisionChanges({
        components: comps,
        dimensions: dims,
        is_refill_system: refill
      });
      setSimulationResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSimulating(false);
    }
  };

  const updateSimComponent = (index: number, field: string, val: any) => {
    const updated = [...simComponents];
    updated[index] = { ...updated[index], [field]: val };
    setSimComponents(updated);
    handleSimulate(updated, simDimensions, simIsRefill);
  };

  // Edit Component inline in report
  const handleOpenEditModal = (comp: any, idx: number) => {
    setEditingCompIndex(idx);
    setEditFormData({
      predicted_material: comp.predicted_material,
      estimated_weight_g: comp.estimated_weight_g,
      verified_pcr_pct: comp.verified_pcr_pct,
      contains_disruptor: comp.contains_disruptor,
      recyclability_designation: comp.recyclability_designation
    });
  };

  const handleSaveEditModal = () => {
    if (editingCompIndex === null || !report) return;
    const updatedBOM = [...report.packaging_bill_of_materials];
    updatedBOM[editingCompIndex] = {
      ...updatedBOM[editingCompIndex],
      ...editFormData,
      provenance: 'Human approved'
    };

    setReport({
      ...report,
      packaging_bill_of_materials: updatedBOM
    });
    setSimComponents(JSON.parse(JSON.stringify(updatedBOM)));
    setEditingCompIndex(null);
  };

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16 font-sans">
      {/* 1. HERO HEADER */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 rounded-3xl p-8 border border-slate-800 shadow-xl relative overflow-hidden text-white">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 bg-emerald-500/20 border border-emerald-400/30 rounded-full px-3.5 py-1 text-xs font-semibold text-emerald-300">
              <ScanEye className="w-3.5 h-3.5" />
              Flagship Multimodal Intelligence • Computer Vision & Material Classification
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              PACKIQ Vision AI <span className="text-emerald-400 font-light">— Packaging Intelligence</span>
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Upload product photos or enter brand names to automatically recognize packaging components, estimate
              materials, identify resin identification codes, detect sorting disruptors, and generate an audit-ready
              sustainability report.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2.5">
              <div className="text-slate-400">RIC Code Detection</div>
              <div className="text-white font-bold text-sm">Resin Codes 1–7</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2.5">
              <div className="text-slate-400">Sorting Disruptor Audit</div>
              <div className="text-emerald-400 font-bold text-sm">Metal Springs & Foils</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2.5">
              <div className="text-slate-400">D4R Recyclability</div>
              <div className="text-teal-300 font-bold text-sm">EU PPWR Art. 6</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. MULTIMODAL INPUT WORKSPACE */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              1. Multimodal Product & Packaging Input
            </h2>
            <p className="text-xs text-slate-500">Provide product photographs and/or name search parameters for matching.</p>
          </div>
          {/* Preset Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Presets:</span>
            {presets.length > 0 ? (
              presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => runPresetAnalysis(p.name, p.brand, p.barcode, p.category, p.fill_volume_ml)}
                  className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200 rounded-lg text-slate-700 transition-colors font-medium truncate max-w-[190px]"
                  title={p.name}
                >
                  {p.name.split(' ')[0]} {p.category}
                </button>
              ))
            ) : (
              <>
                <button
                  onClick={() => runPresetAnalysis('Hydra Boost Gentle Cleansing Shampoo 250ml', "L'Aura Essentials", '3600523456789', 'Hair Care', 250)}
                  className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-lg text-slate-700 font-medium"
                >
                  Shampoo 250ml (Metal Spring)
                </button>
                <button
                  onClick={() => runPresetAnalysis("L'Aura Velvet Radiance Night Cream 50ml", "L'Aura Paris", '3600529876543', 'Skin Care', 50)}
                  className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-lg text-slate-700 font-medium"
                >
                  Night Cream 50ml (Heavy Glass)
                </button>
                <button
                  onClick={() => runPresetAnalysis('Botanical Radiance Vitamin C Serum 30ml', 'Pure Organics', '3600527654321', 'Skin Care', 30)}
                  className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-lg text-slate-700 font-medium"
                >
                  Serum 30ml (Pipette)
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Image Upload & Camera Area (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/20 transition-all bg-slate-50/50">
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                id="packaging-image-upload"
                className="hidden"
              />
              <label htmlFor="packaging-image-upload" className="cursor-pointer block">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3 shadow-xs">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-800 mb-1">Upload Product Photographs</div>
                <p className="text-xs text-slate-500 mb-3">Front, back, bottom, or pump close-ups (JPEG, PNG, WEBP)</p>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors shadow-xs">
                  Browse Files
                </span>
              </label>

              <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-white hover:text-emerald-700 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-emerald-600" />
                  Take Photo with Camera
                </button>
              </div>
            </div>

            {/* Uploaded Gallery Thumbnails with View Tags */}
            {filePreviews.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                  <span>Selected Images ({filePreviews.length})</span>
                  <span className="text-[11px] text-slate-400">Assign view type for best accuracy</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {filePreviews.map((preview, idx) => (
                    <div key={idx} className="relative group border border-slate-200 rounded-xl p-2 bg-white flex flex-col gap-1.5 shadow-2xs">
                      <div className="h-24 rounded-lg bg-slate-100 overflow-hidden relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={preview} alt="Upload preview" className="w-full h-full object-cover" />
                        <button
                          onClick={() => removeFile(idx)}
                          className="absolute top-1 right-1 p-1 bg-slate-900/70 text-white rounded-full hover:bg-rose-600 transition-colors"
                          title="Remove image"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <select
                        value={fileViewTypes[idx] || 'front'}
                        onChange={(e) => updateFileView(idx, e.target.value)}
                        className="text-[11px] font-medium text-slate-700 border border-slate-200 rounded-md px-1.5 py-1 bg-slate-50 focus:bg-white outline-none"
                      >
                        {viewTypeOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Text & Spec Inputs (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name / Title</label>
                <input
                  type="text"
                  placeholder="e.g. Hydra Boost Gentle Shampoo"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Brand Name</label>
                <input
                  type="text"
                  placeholder="e.g. L'Aura Essentials"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Barcode / EAN-13 / GTIN</label>
                <input
                  type="text"
                  placeholder="e.g. 3600523456789"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                >
                  <option value="Hair Care">Hair Care (Shampoos, Conditioners)</option>
                  <option value="Skin Care">Skin Care (Creams, Serums, Masks)</option>
                  <option value="Body Care">Body Care (Lotions, Washes)</option>
                  <option value="Fragrance">Fragrance & Perfume</option>
                  <option value="Color Cosmetics">Color Cosmetics</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fill Volume (ml)</label>
                <input
                  type="number"
                  placeholder="e.g. 250"
                  value={fillVolume}
                  onChange={(e) => setFillVolume(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800"
                />
              </div>

              <div className="flex flex-col justify-end">
                <div className="bg-emerald-50 border border-emerald-200/60 rounded-xl p-2.5 text-[11px] text-emerald-800 flex items-start gap-2">
                  <Info className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>
                    Vision AI automatically correlates photograph features with enterprise ERP records, supplier test reports, and benchmark cosmetics databases.
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                {selectedFiles.length > 0 ? (
                  <span className="font-medium text-slate-700">✓ {selectedFiles.length} photo(s) queued for vision inference</span>
                ) : (
                  <span>Text & benchmark catalog search active</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => executeAnalysis()}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-bold text-sm shadow-sm transition-all"
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Analyzing Packaging...</span>
                  </>
                ) : (
                  <>
                    <ScanEye className="w-4 h-4" />
                    <span>Analyze Packaging with Vision AI</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. MULTI-STAGE RECOGNITION PROGRESS INDICATOR */}
      {isAnalyzing && (
        <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span className="flex items-center gap-2 text-emerald-700">
              <Sparkles className="w-4 h-4 animate-spin text-emerald-600" />
              Vision AI Deep Reasoning Pipeline Active
            </span>
            <span>Step {analysisStep} of 5</span>
          </div>

          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full transition-all duration-300 rounded-full"
              style={{ width: `${(analysisStep / 5) * 100}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px] pt-1">
            <div className={`p-2 rounded-lg border ${analysisStep >= 1 ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold' : 'text-slate-400 border-slate-100'}`}>
              1. Image Preprocessing & OCR
            </div>
            <div className={`p-2 rounded-lg border ${analysisStep >= 2 ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold' : 'text-slate-400 border-slate-100'}`}>
              2. Component Segmentation
            </div>
            <div className={`p-2 rounded-lg border ${analysisStep >= 3 ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold' : 'text-slate-400 border-slate-100'}`}>
              3. RIC & Disruptor Scan
            </div>
            <div className={`p-2 rounded-lg border ${analysisStep >= 4 ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold' : 'text-slate-400 border-slate-100'}`}>
              4. Database Sourcing & BOM
            </div>
            <div className={`p-2 rounded-lg border ${analysisStep >= 5 ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold' : 'text-slate-400 border-slate-100'}`}>
              5. PPWR & Carbon Audit
            </div>
          </div>
        </div>
      )}

      {/* 4. PACKAGING INTELLIGENCE REPORT SECTION */}
      {report && !isAnalyzing && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Report Top Header */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-6 text-white border-b border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {report.product_identification.source_provenance}
                </span>
                <span className="text-xs text-slate-400">
                  Confidence: {Math.round(report.product_identification.confidence * 100)}%
                </span>
                {report.product_identification.matched_in_database && (
                  <span className="text-xs text-teal-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> SKU {report.product_identification.database_sku} Matched
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold">{report.product_identification.name}</h2>
              <div className="text-xs text-slate-400 flex items-center gap-4">
                <span>Brand: {report.product_identification.brand}</span>
                <span>Category: {report.product_identification.category}</span>
                <span>Volume: {report.product_identification.fill_volume_ml} ml</span>
                <span>Barcode: {report.product_identification.barcode}</span>
              </div>
            </div>

            {/* Quick KPI badges on header */}
            <div className="flex items-center gap-3">
              <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-4 py-2 text-right">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Circularity Score</div>
                <div className="text-xl font-bold text-emerald-400">
                  {report.sustainability_metrics.circularity_score} <span className="text-xs text-slate-400">/ 100</span>
                </div>
              </div>
              <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-4 py-2 text-right">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Recyclability</div>
                <div className="text-xl font-bold text-amber-400">
                  {report.sustainability_metrics.recyclability_grade.split(' ')[0]}
                </div>
              </div>
              <button
                onClick={handlePrintReport}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
                title="Print / Export PDF Report"
              >
                <Printer className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation Tabs within Report */}
          <div className="flex items-center gap-1 px-6 border-b border-slate-200 bg-slate-50/60 overflow-x-auto text-xs font-semibold">
            {[
              { id: 'bom', label: 'Packaging BOM & Materials', icon: Box, count: report.packaging_bill_of_materials.length },
              { id: 'recyclability', label: 'Recyclability & Sorting Stream', icon: Recycle },
              { id: 'carbon', label: 'Carbon Engine & Minimization', icon: Flame },
              { id: 'simulator', label: 'Interactive What-If Simulator', icon: Sliders },
              { id: 'diagnostics', label: 'AI Diagnostic Findings', icon: ShieldAlert, count: report.diagnostic_findings.length },
              { id: 'evidence', label: 'Verification & Audit Dossier', icon: FileText, count: report.human_verification_checklist.length },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeReportTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveReportTab(tab.id as VisionTab)}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-all whitespace-nowrap ${
                    isActive
                      ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-700' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Report Tab Contents */}
          <div className="p-6">
            {/* ---------------- TAB 1: BOM & MATERIALS ---------------- */}
            {activeReportTab === 'bom' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Synthesized Packaging Bill of Materials (BOM)</h3>
                    <p className="text-xs text-slate-500">
                      Component-level polymer classification, resin identification codes, and visual evidence.
                    </p>
                  </div>
                  <div className="text-xs text-slate-500">
                    Total Packaging Weight: <span className="font-bold text-slate-800">{report.sustainability_metrics.total_packaging_weight_g} g</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {report.packaging_bill_of_materials.map((comp: any, idx: number) => (
                    <div
                      key={idx}
                      className="border border-slate-200 rounded-2xl p-5 bg-white shadow-2xs hover:border-emerald-300 transition-all flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {comp.role}
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            comp.contains_disruptor
                              ? 'bg-rose-100 text-rose-800'
                              : comp.recyclability_designation === 'Compatible'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {comp.contains_disruptor ? 'Disruptor Detected' : comp.recyclability_designation}
                          </span>
                        </div>

                        <h4 className="font-bold text-slate-800 text-sm">{comp.name}</h4>

                        <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 text-xs text-slate-700 border border-slate-100">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Predicted Material:</span>
                            <span className="font-semibold text-slate-800">{comp.predicted_material}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Resin Code:</span>
                            <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 rounded">{comp.resin_code}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Estimated Weight:</span>
                            <span className="font-semibold text-slate-800">{comp.estimated_weight_g} g</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Verified PCR Content:</span>
                            <span className="font-semibold text-slate-800">{comp.verified_pcr_pct}% (Declared: {comp.declared_pcr_pct}%)</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Confidence:</span>
                            <span className="font-bold text-slate-800">{Math.round(comp.confidence * 100)}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Data Provenance:</span>
                            <span className="text-[11px] font-medium text-slate-600 bg-slate-200/60 px-1.5 rounded">{comp.provenance}</span>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600 space-y-1">
                          <p><strong className="text-slate-700">Visual Evidence:</strong> {comp.visual_evidence}</p>
                          <p><strong className="text-slate-700">Verification Requirement:</strong> {comp.verification_needed}</p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] text-slate-400">Alternatives: {comp.alternative_materials?.[0]}</span>
                        <button
                          onClick={() => handleOpenEditModal(comp, idx)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Correct</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ---------------- TAB 2: RECYCLABILITY & D4R ---------------- */}
            {activeReportTab === 'recyclability' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Recyclability & Sorting Stream Compatibility</h3>
                  <p className="text-xs text-slate-500">
                    Comprehensive evaluation against the 4-tier recyclability framework (Theoretical, D4R Compatibility, Kerbside Collection, Actual Scale Recycling).
                  </p>
                </div>

                {/* 4-Tier Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50">
                    <div className="text-xs text-slate-400 font-semibold mb-1">Tier 1: Theoretical</div>
                    <div className="text-sm font-bold text-slate-800 mb-2">{report.recyclability_intelligence.theoretically_recyclable.status}</div>
                    <p className="text-xs text-slate-600">{report.recyclability_intelligence.theoretically_recyclable.details}</p>
                  </div>

                  <div className="border border-rose-200 rounded-2xl p-4 bg-rose-50/50">
                    <div className="text-xs text-rose-500 font-semibold mb-1">Tier 2: Design-Compatible (D4R)</div>
                    <div className="text-sm font-bold text-rose-900 mb-2">{report.recyclability_intelligence.design_compatible_d4r.status}</div>
                    <p className="text-xs text-rose-800">{report.recyclability_intelligence.design_compatible_d4r.details}</p>
                  </div>

                  <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50">
                    <div className="text-xs text-slate-400 font-semibold mb-1">Tier 3: Local Collection</div>
                    <div className="text-sm font-bold text-slate-800 mb-2">{report.recyclability_intelligence.accepted_by_local_collection.status}</div>
                    <p className="text-xs text-slate-600">{report.recyclability_intelligence.accepted_by_local_collection.details}</p>
                  </div>

                  <div className="border border-amber-200 rounded-2xl p-4 bg-amber-50/50">
                    <div className="text-xs text-amber-600 font-semibold mb-1">Tier 4: Actually Recycled at Scale</div>
                    <div className="text-sm font-bold text-amber-900 mb-2">{report.recyclability_intelligence.actually_recycled_at_scale.status}</div>
                    <p className="text-xs text-amber-800">{report.recyclability_intelligence.actually_recycled_at_scale.details}</p>
                  </div>
                </div>

                {/* Sorting Disruptors Alert */}
                {report.recyclability_intelligence.sorting_barriers.length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-rose-900">Sorting Disruptor Identified</h4>
                      <p className="text-xs text-rose-800 leading-relaxed">
                        {report.recyclability_intelligence.sorting_barriers.join(' • ')}
                      </p>
                    </div>
                  </div>
                )}

                {/* Component-level Breakdown Table */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Component</th>
                        <th className="p-3">Material</th>
                        <th className="p-3">RIC</th>
                        <th className="p-3">Theoretically Recyclable</th>
                        <th className="p-3">D4R Compatible</th>
                        <th className="p-3">Kerbside Stream</th>
                        <th className="p-3">Disruptor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {report.packaging_bill_of_materials.map((c: any, i: number) => (
                        <tr key={i} className="hover:bg-slate-50/60">
                          <td className="p-3 font-semibold text-slate-800">{c.name}</td>
                          <td className="p-3">{c.predicted_material}</td>
                          <td className="p-3 font-mono font-bold text-emerald-800">{c.resin_code}</td>
                          <td className="p-3">{c.theoretically_recyclable ? '✓ Yes' : '✕ No'}</td>
                          <td className="p-3">{c.design_compatible ? '✓ Yes' : '✕ Non-Compatible'}</td>
                          <td className="p-3">{c.accepted_in_collection ? 'Yellow Bin (PMD)' : 'Residual / Bulky'}</td>
                          <td className="p-3">
                            {c.contains_disruptor ? (
                              <span className="text-rose-700 font-bold">Metal Spring / Disruptor</span>
                            ) : (
                              <span className="text-emerald-700">None</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ---------------- TAB 3: CARBON & MINIMIZATION ---------------- */}
            {activeReportTab === 'carbon' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Packaging Carbon Engine & Minimization Assessment</h3>
                  <p className="text-xs text-slate-500">
                    Component-level emission factors (PACKIQ indicative cradle-to-gate values) and empty-space ratio (PPWR Art. 10 / 24).
                  </p>
                </div>

                {/* Carbon Comparison Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-2xs">
                    <div className="text-xs text-slate-400 font-medium">Virgin Material Baseline</div>
                    <div className="text-2xl font-bold text-slate-800 mt-1">
                      {report.sustainability_metrics.carbon_footprint.virgin_baseline_co2_kg} <span className="text-xs text-slate-500">kg CO2e / unit</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">Assuming 0% post-consumer recycled plastic.</p>
                  </div>

                  <div className="border border-emerald-200 rounded-2xl p-5 bg-emerald-50/40 shadow-2xs">
                    <div className="text-xs text-emerald-700 font-medium">Current Packaging Emissions</div>
                    <div className="text-2xl font-bold text-emerald-900 mt-1">
                      {report.sustainability_metrics.carbon_footprint.actual_co2_kg} <span className="text-xs text-slate-500">kg CO2e / unit</span>
                    </div>
                    <p className="text-xs text-emerald-800 mt-2">
                      Reflecting {report.sustainability_metrics.verified_pcr_pct}% verified PCR content.
                    </p>
                  </div>

                  <div className="border border-teal-200 rounded-2xl p-5 bg-teal-50/40 shadow-2xs">
                    <div className="text-xs text-teal-700 font-medium">Proposed Eco-Design Scenario</div>
                    <div className="text-2xl font-bold text-teal-900 mt-1">
                      {report.sustainability_metrics.carbon_footprint.proposed_co2_kg} <span className="text-xs text-slate-500">kg CO2e / unit</span>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 mt-2">
                      <Leaf className="w-3.5 h-3.5" />
                      {report.sustainability_metrics.carbon_footprint.potential_carbon_saving_pct}% Carbon Reduction Potential
                    </div>
                  </div>
                </div>

                {/* Minimization & Empty Space */}
                <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">PPWR Art. 10 / 24 — Empty Space Ratio Assessment</h4>
                      <p className="text-xs text-slate-500">Maximum allowable empty space ratio: 40.0%</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      report.sustainability_metrics.empty_space_ratio.empty_space_pct <= 40.0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {report.sustainability_metrics.empty_space_ratio.empty_space_pct <= 40.0 ? 'Compliant' : 'Exceeds 40% Threshold'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-slate-400">Empty Space Ratio:</span>
                      <div className="text-lg font-bold text-slate-800">{report.sustainability_metrics.empty_space_ratio.empty_space_pct}%</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-slate-400">Product Fill Volume:</span>
                      <div className="text-lg font-bold text-slate-800">{report.sustainability_metrics.empty_space_ratio.product_vol_cm3} cm³</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-slate-400">Outer Packaging Volume:</span>
                      <div className="text-lg font-bold text-slate-800">{report.sustainability_metrics.empty_space_ratio.pack_vol_cm3} cm³</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-slate-400">Unnecessary Headspace:</span>
                      <div className="text-lg font-bold text-slate-800">{report.sustainability_metrics.empty_space_ratio.empty_vol_cm3} cm³</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------- TAB 4: WHAT-IF SIMULATOR ---------------- */}
            {activeReportTab === 'simulator' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Interactive Packaging What-If Simulator</h3>
                  <p className="text-xs text-slate-500">
                    Interactively modify component materials, weights, PCR %, and packaging dimensions to immediately recalculate circularity, carbon, and costs.
                  </p>
                </div>

                {/* Simulation KPI comparison bar */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-emerald-950 text-white rounded-2xl">
                  <div>
                    <div className="text-[10px] text-emerald-300 uppercase font-semibold">Simulated Circularity</div>
                    <div className="text-2xl font-bold">
                      {simulationResult ? simulationResult.circularity_score : report.sustainability_metrics.circularity_score}{' '}
                      <span className="text-xs text-emerald-300">/ 100</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-emerald-300 uppercase font-semibold">Simulated Grade</div>
                    <div className="text-2xl font-bold text-emerald-400">
                      {simulationResult ? simulationResult.circularity_grade : report.sustainability_metrics.circularity_grade}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-emerald-300 uppercase font-semibold">Packaging Weight</div>
                    <div className="text-2xl font-bold">
                      {simulationResult ? simulationResult.total_packaging_weight_g : report.sustainability_metrics.total_packaging_weight_g} g
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-emerald-300 uppercase font-semibold">Simulated Carbon</div>
                    <div className="text-2xl font-bold text-teal-300">
                      {simulationResult ? simulationResult.total_carbon_kg : report.sustainability_metrics.carbon_footprint.actual_co2_kg} kg
                    </div>
                  </div>
                </div>

                {/* Interactive Controls */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Modify Packaging Components</h4>
                  {simComponents.map((comp, idx) => (
                    <div key={idx} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 grid grid-cols-1 md:grid-cols-12 gap-4 items-center text-xs">
                      <div className="md:col-span-3">
                        <div className="font-bold text-slate-800">{comp.name}</div>
                        <div className="text-slate-400 text-[11px]">{comp.role}</div>
                      </div>

                      <div className="md:col-span-3">
                        <label className="text-[10px] text-slate-500 font-semibold block mb-1">Material Substitution</label>
                        <select
                          value={comp.predicted_material}
                          onChange={(e) => updateSimComponent(idx, 'predicted_material', e.target.value)}
                          className="w-full p-1.5 border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="PET (Polyethylene Terephthalate)">Virgin PET</option>
                          <option value="rPET (100% PCR)">100% Food-Grade rPET</option>
                          <option value="Mono-Material All-PP Pump">Mono-PP Pump (No Metal Spring)</option>
                          <option value="PP (Polypropylene)">PP (Polypropylene)</option>
                          <option value="HDPE (High-Density Polyethylene)">HDPE</option>
                          <option value="Flint Glass Container (Soda-Lime)">Glass Container</option>
                          <option value="FSC 100% Recycled Paperboard">FSC Recycled Paperboard</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-[10px] text-slate-500 font-semibold block mb-1">Weight (g)</label>
                        <input
                          type="number"
                          step="0.5"
                          value={comp.estimated_weight_g}
                          onChange={(e) => updateSimComponent(idx, 'estimated_weight_g', Number(e.target.value))}
                          className="w-full p-1.5 border border-slate-200 rounded-lg bg-white"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-[10px] text-slate-500 font-semibold block mb-1">Verified PCR %</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={comp.verified_pcr_pct}
                          onChange={(e) => updateSimComponent(idx, 'verified_pcr_pct', Number(e.target.value))}
                          className="w-full accent-emerald-600"
                        />
                        <div className="text-right text-[10px] text-slate-600 font-bold">{comp.verified_pcr_pct}% PCR</div>
                      </div>

                      <div className="md:col-span-2 flex items-center justify-end">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!comp.contains_disruptor}
                            onChange={(e) => updateSimComponent(idx, 'contains_disruptor', !e.target.checked)}
                            className="rounded text-emerald-600"
                          />
                          <span className="text-[11px] font-medium text-slate-700">Mono-material</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ---------------- TAB 5: AI DIAGNOSTICS ---------------- */}
            {activeReportTab === 'diagnostics' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">AI Packaging Diagnostic Findings</h3>
                  <p className="text-xs text-slate-500">
                    Specific engineering issues detected from packaging photos and specifications, with environmental & business impacts.
                  </p>
                </div>

                <div className="space-y-4">
                  {report.diagnostic_findings.map((diag: any, i: number) => (
                    <div
                      key={i}
                      className={`border rounded-2xl p-5 ${
                        diag.severity === 'Critical'
                          ? 'border-rose-200 bg-rose-50/30'
                          : diag.severity === 'High'
                          ? 'border-amber-200 bg-amber-50/30'
                          : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                              diag.severity === 'Critical'
                                ? 'bg-rose-100 text-rose-800'
                                : diag.severity === 'High'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}>
                              {diag.severity} Priority
                            </span>
                            <span className="text-xs text-slate-400">• Affected: {diag.affected_component}</span>
                          </div>
                          <h4 className="text-base font-bold text-slate-800">{diag.title}</h4>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 bg-white px-2 py-1 rounded-lg border border-slate-200">
                          Confidence: {Math.round(diag.confidence * 100)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-700">Technical Root Cause:</div>
                          <p className="text-slate-600 leading-relaxed">{diag.technical_explanation}</p>
                        </div>
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-700">Business / Regulatory Risk:</div>
                          <p className="text-slate-600 leading-relaxed">{diag.business_impact}</p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200/60 bg-white rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="text-xs">
                          <span className="font-bold text-emerald-800">Recommended Engineering Action: </span>
                          <span className="text-slate-700">{diag.recommended_action}</span>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg whitespace-nowrap">
                          {diag.expected_improvement}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Alternative Packaging Suggestions */}
                <div className="mt-8 space-y-4">
                  <h4 className="text-sm font-bold text-slate-800">Alternative Packaging Configurations (Eco-Design)</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {report.alternative_recommendations.map((alt: any, i: number) => (
                      <div key={i} className="border border-slate-200 rounded-2xl p-5 bg-white shadow-2xs space-y-3">
                        <div className="text-xs font-bold text-emerald-700 uppercase">{alt.title}</div>
                        <p className="text-xs text-slate-600">{alt.description}</p>
                        <div className="bg-slate-50 p-2.5 rounded-xl space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Carbon Reduction:</span>
                            <span className="font-bold text-teal-700">-{alt.carbon_reduction_pct}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Circularity Gain:</span>
                            <span className="font-bold text-emerald-700">{alt.circularity_gain}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Tooling Cost Impact:</span>
                            <span className="font-bold text-slate-700">{alt.cost_change_pct > 0 ? `+${alt.cost_change_pct}%` : `${alt.cost_change_pct}%`}</span>
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <strong>Suppliers:</strong> {alt.supplier_availability}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ---------------- TAB 6: EVIDENCE & VERIFICATION ---------------- */}
            {activeReportTab === 'evidence' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Human Verification & Regulatory Dossier Checklist</h3>
                  <p className="text-xs text-slate-500">
                    Transparent breakdown of what information is verified versus what data gaps require laboratory or supplier technical data sheets.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {report.human_verification_checklist.map((item: any, idx: number) => (
                    <div key={idx} className="p-4 flex items-start justify-between gap-4 bg-white hover:bg-slate-50">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-800">{item.item}</span>
                          <span className="text-[10px] text-slate-400">({item.category})</span>
                        </div>
                        <p className="text-xs text-slate-600">{item.description}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                        item.status === 'Verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.priority === 'Critical'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {item.status} ({item.priority})
                      </span>
                    </div>
                  ))}
                </div>

                {/* Regulatory Disclaimer Banner */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500 leading-relaxed">
                  <p className="font-semibold text-slate-700 mb-1">Indicative Diagnostic Notice:</p>
                  <p>{report.legal_disclaimer}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. WEBCAM CAPTURE MODAL */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Camera className="w-5 h-5 text-emerald-600" />
                Live Camera Product Capture
              </h3>
              <button onClick={closeCamera} className="p-1 rounded-full hover:bg-slate-100 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-video rounded-2xl overflow-hidden bg-black flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-8 border-2 border-dashed border-emerald-400/70 rounded-xl pointer-events-none" />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">Position packaging container within the target frame.</span>
              <button
                onClick={captureCameraSnapshot}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Capture Snapshot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. EDIT COMPONENT MODAL */}
      {editingCompIndex !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800">Correct AI Component Classification</h3>
              <button onClick={() => setEditingCompIndex(null)} className="p-1 rounded-full hover:bg-slate-100 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Component Material</label>
                <input
                  type="text"
                  value={editFormData.predicted_material || ''}
                  onChange={(e) => setEditFormData({ ...editFormData, predicted_material: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Component Weight (g)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editFormData.estimated_weight_g || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, estimated_weight_g: Number(e.target.value) })}
                  className="w-full p-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Verified PCR Content (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={editFormData.verified_pcr_pct || 0}
                  onChange={(e) => setEditFormData({ ...editFormData, verified_pcr_pct: Number(e.target.value) })}
                  className="w-full p-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer mt-2">
                  <input
                    type="checkbox"
                    checked={editFormData.contains_disruptor || false}
                    onChange={(e) => setEditFormData({ ...editFormData, contains_disruptor: e.target.checked })}
                    className="rounded text-rose-600"
                  />
                  <span className="font-semibold text-slate-700">Contains Sorting Disruptor (Metal Spring / Barrier)</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setEditingCompIndex(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEditModal}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs"
              >
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

