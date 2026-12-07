const API_BASE = typeof window !== 'undefined' ? '/api' : (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8001/api");

// ---------------- SESSION ----------------
const TOKEN_KEY = 'packiq_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
}

/** fetch that sends the session token; a 401 signs the user out everywhere. */
export async function authFetch(input: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(input, { ...init, headers });
  if (res.status === 401 && typeof window !== 'undefined') {
    setToken(null);
    window.dispatchEvent(new Event('packiq:unauthorized'));
  }
  return res;
}

async function authPost(path: string, body: any) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* no body */ }
  if (!res.ok) throw new Error((data && typeof data.detail === 'string' && data.detail) || 'Could not reach the PACKIQ server.');
  return data;
}

export const loginUser = (email: string, password: string) => authPost('/auth/login', { email, password });
export const signupUser = (u: { name: string; email: string; company_name: string; role: string; password: string }) => authPost('/auth/signup', u);
export const demoLogin = (email: string) => authPost('/auth/demo', { email });

export async function fetchMe() {
  const res = await authFetch(`${API_BASE}/auth/me`);
  if (!res.ok) throw new Error('Session expired');
  return res.json();
}

export async function fetchDemoUsers() {
  const res = await fetch(`${API_BASE}/auth/demo-users`);
  if (!res.ok) return [];
  return res.json();
}

export async function fetchOverview() {
  const res = await authFetch(`${API_BASE}/overview`);
  if (!res.ok) throw new Error("Failed to fetch executive overview");
  return res.json();
}

export async function fetchProducts(category?: string) {
  const url = category ? `${API_BASE}/products?category=${encodeURIComponent(category)}` : `${API_BASE}/products`;
  const res = await authFetch(url);
  if (!res.ok) throw new Error("Failed to fetch products");
  return res.json();
}

export async function fetchProductDetail(id: number) {
  const res = await authFetch(`${API_BASE}/products/${id}`);
  if (!res.ok) throw new Error("Failed to fetch product digital twin");
  return res.json();
}

export async function updateComponentSpec(productId: number, compId: number, payload: any) {
  const res = await authFetch(`${API_BASE}/products/${productId}/components/${compId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) { let d = "Failed to update component spec"; try { d = (await res.json()).detail || d; } catch {} throw new Error(typeof d === "string" ? d : "Failed to update component spec"); }
  return res.json();
}

export async function fetchFindings(params?: { severity?: string; status?: string; finding_type?: string }) {
  let url = `${API_BASE}/data-quality/findings`;
  const query = new URLSearchParams();
  if (params?.severity) query.append("severity", params.severity);
  if (params?.status) query.append("status", params.status);
  if (params?.finding_type) query.append("finding_type", params.finding_type);
  if (query.toString()) url += `?${query.toString()}`;

  const res = await authFetch(url);
  if (!res.ok) throw new Error("Failed to fetch data quality findings");
  return res.json();
}

export async function reviewFinding(findingId: number, decision: string, reason: string, evidence?: string) {
  const res = await authFetch(`${API_BASE}/data-quality/findings/${findingId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      decision,
      reason,
      evidence_reference: evidence || "Human Review Console",
      actor_name: "Elena Rostova (Packaging Lead)"
    })
  });
  if (!res.ok) throw new Error("Failed to record review decision");
  return res.json();
}

export async function fetchPPWRAssessment(productId?: number) {
  const url = productId ? `${API_BASE}/ppwr/assessment?product_id=${productId}` : `${API_BASE}/ppwr/assessment`;
  const res = await authFetch(url);
  if (!res.ok) throw new Error("Failed to fetch PPWR assessment");
  return res.json();
}

export async function fetchCircularity() {
  const res = await authFetch(`${API_BASE}/circularity`);
  if (!res.ok) throw new Error("Failed to fetch circularity intelligence");
  return res.json();
}

export async function fetchRecyclability() {
  const res = await authFetch(`${API_BASE}/recyclability`);
  if (!res.ok) throw new Error("Failed to fetch recyclability module");
  return res.json();
}

export async function fetchRecycledContent() {
  const res = await authFetch(`${API_BASE}/recycled-content`);
  if (!res.ok) throw new Error("Failed to fetch recycled content readiness");
  return res.json();
}

export async function fetchMinimization() {
  const res = await authFetch(`${API_BASE}/minimization`);
  if (!res.ok) throw new Error("Failed to fetch packaging minimization");
  return res.json();
}

export async function fetchCarbon() {
  const res = await authFetch(`${API_BASE}/carbon`);
  if (!res.ok) throw new Error("Failed to fetch carbon intelligence");
  return res.json();
}

export async function fetchSuppliers() {
  const res = await authFetch(`${API_BASE}/suppliers`);
  if (!res.ok) throw new Error("Failed to fetch suppliers");
  return res.json();
}

export async function verifySupplier(supplierId: number, status: string, reason: string) {
  const res = await authFetch(`${API_BASE}/suppliers/${supplierId}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verification_status: status, reason })
  });
  if (!res.ok) throw new Error("Failed to update supplier status");
  return res.json();
}

export async function fetchRefillReuse() {
  const res = await authFetch(`${API_BASE}/refill-reuse`);
  if (!res.ok) throw new Error("Failed to fetch refill & reuse evaluation");
  return res.json();
}

export async function runSimulation(productId: number, changes: any) {
  const res = await authFetch(`${API_BASE}/simulator/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product_id: productId, changes })
  });
  if (!res.ok) throw new Error("Failed to run simulation");
  return res.json();
}

export async function saveSimulationScenario(payload: any) {
  const res = await authFetch(`${API_BASE}/simulator/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Failed to save scenario");
  return res.json();
}

export async function fetchRoadmap(year?: number) {
  const url = year ? `${API_BASE}/roadmap?year=${year}` : `${API_BASE}/roadmap`;
  const res = await authFetch(url);
  if (!res.ok) throw new Error("Failed to fetch compliance roadmap");
  return res.json();
}

export async function createRoadmapAction(payload: any) {
  const res = await authFetch(`${API_BASE}/roadmap/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Failed to create roadmap action");
  return res.json();
}

export async function fetchAuditLogs() {
  const res = await authFetch(`${API_BASE}/audit-logs`);
  if (!res.ok) throw new Error("Failed to fetch audit logs");
  return res.json();
}

export async function askAssistant(query: string, productId?: number) {
  const res = await authFetch(`${API_BASE}/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, product_id: productId })
  });
  if (!res.ok) throw new Error("Failed to communicate with AI Assistant");
  return res.json();
}

export async function analyzeFile(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await authFetch(`${API_BASE}/ingest/analyze`, {
    method: "POST",
    body: formData
  });
  if (!res.ok) throw new Error("Failed to analyze uploaded file");
  return res.json();
}

export async function commitFile(file: File, mapping: any) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("mapping_json", JSON.stringify(mapping));
  formData.append("actor_name", "Elena Rostova (Packaging Lead)");
  const res = await authFetch(`${API_BASE}/ingest/commit`, {
    method: "POST",
    body: formData
  });
  if (!res.ok) throw new Error("Failed to commit imported data");
  return res.json();
}

export async function fetchIngestHistory() {
  const res = await authFetch(`${API_BASE}/ingest/history`);
  if (!res.ok) throw new Error("Failed to fetch ingestion history");
  return res.json();
}

// ---------------- VISION AI API CLIENT ----------------
export async function fetchVisionPresets() {
  const res = await authFetch(`${API_BASE}/vision/presets`);
  if (!res.ok) throw new Error("Failed to fetch vision presets");
  return res.json();
}

export async function analyzeVisionPackaging(params: {
  files?: File[];
  imageViews?: string[];
  productName?: string;
  brand?: string;
  variant?: string;
  barcode?: string;
  fillVolumeMl?: number;
  category?: string;
  manualSpecs?: any;
}) {
  const formData = new FormData();
  if (params.files && params.files.length > 0) {
    params.files.forEach((f) => formData.append("files", f));
  }
  if (params.imageViews && params.imageViews.length > 0) {
    formData.append("image_views", JSON.stringify(params.imageViews));
  }
  if (params.productName) formData.append("product_name", params.productName);
  if (params.brand) formData.append("brand", params.brand);
  if (params.variant) formData.append("variant", params.variant);
  if (params.barcode) formData.append("barcode", params.barcode);
  if (params.fillVolumeMl) formData.append("fill_volume_ml", String(params.fillVolumeMl));
  if (params.category) formData.append("category", params.category);
  if (params.manualSpecs) formData.append("manual_specs_json", JSON.stringify(params.manualSpecs));

  const res = await authFetch(`${API_BASE}/vision/analyze`, {
    method: "POST",
    body: formData
  });
  if (!res.ok) throw new Error("Vision AI packaging analysis failed");
  return res.json();
}

export async function simulateVisionChanges(payload: any) {
  const res = await authFetch(`${API_BASE}/vision/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error("Failed to simulate packaging changes");
  return res.json();
}



// ---------------- LIVE ENGINE / ADVANCED FEATURES ----------------
async function getJson(path: string, err: string) {
  const res = await authFetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(err);
  return res.json();
}

async function postJson(path: string, body: any, err: string) {
  const res = await authFetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    let detail = err;
    try { detail = (await res.json()).detail || err; } catch { /* keep default */ }
    throw new Error(typeof detail === 'string' ? detail : err);
  }
  return res.json();
}

export const fetchAlerts = () => getJson('/alerts', 'Failed to fetch alerts');
export const fetchPublicStats = () => getJson('/public/stats', 'Failed to fetch stats');
export const fetchComplianceTimeline = () => getJson('/ppwr/timeline', 'Failed to fetch compliance timeline');
export const fetchScenarios = (productId?: number) =>
  getJson(productId ? `/simulator/scenarios?product_id=${productId}` : '/simulator/scenarios', 'Failed to fetch scenarios');
export const fetchDossier = (productId: number) => getJson(`/products/${productId}/dossier`, 'Failed to build dossier');
export const recalculatePortfolio = () => postJson('/recalculate', {}, 'Recalculation failed');
export const optimizeProduct = (productId: number) => postJson('/simulator/optimize', { product_id: productId }, 'Optimizer failed');
