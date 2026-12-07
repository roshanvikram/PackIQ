import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, UploadCloud, Layers, Box, ShieldAlert, FileCheck2, Recycle, Sparkles, Percent,
  Minimize2, Flame, Truck, Repeat, Cpu, Sliders, CalendarDays, History, Settings, Search, Bell,
  Building2, Bot, X, Send, LogOut, ScanEye, RefreshCw, AlertTriangle, AlertOctagon, Info, CornerDownLeft,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { askAssistant, fetchAlerts, fetchFindings, fetchProducts, recalculatePortfolio } from '@/services/api';

export type NavTab =
  | 'overview' | 'vision-ai' | 'ingestion' | 'portfolio' | 'digital-twin' | 'data-quality' | 'ppwr'
  | 'circularity' | 'recyclability' | 'recycled-content' | 'minimization' | 'carbon' | 'suppliers'
  | 'refill-reuse' | 'diagnostics' | 'simulator' | 'roadmap' | 'audit' | 'settings';

interface LayoutProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  selectedProductId?: number;
  onSelectProduct?: (id: number) => void;
  children: React.ReactNode;
}

type NavItem = { id: NavTab; label: string; icon: React.ElementType; badge?: string };

export const navGroups: { title: string; items: NavItem[] }[] = [
  { title: 'Command', items: [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'vision-ai', label: 'Vision AI', icon: ScanEye, badge: 'AI' },
  ]},
  { title: 'Data', items: [
    { id: 'ingestion', label: 'Data Ingestion', icon: UploadCloud },
    { id: 'portfolio', label: 'Product Portfolio', icon: Layers },
    { id: 'digital-twin', label: 'Digital Twin', icon: Box },
    { id: 'data-quality', label: 'Data Quality Engine', icon: ShieldAlert },
  ]},
  { title: 'Compliance', items: [
    { id: 'ppwr', label: 'PPWR Assessment', icon: FileCheck2 },
    { id: 'circularity', label: 'Circularity', icon: Recycle },
    { id: 'recyclability', label: 'Recyclability & D4R', icon: Sparkles },
    { id: 'recycled-content', label: 'Recycled Content', icon: Percent },
    { id: 'minimization', label: 'Minimisation', icon: Minimize2 },
    { id: 'carbon', label: 'Carbon Footprint', icon: Flame },
  ]},
  { title: 'Optimise', items: [
    { id: 'simulator', label: 'What-If & Optimiser', icon: Sliders },
    { id: 'refill-reuse', label: 'Reuse & Refill', icon: Repeat },
    { id: 'diagnostics', label: 'AI Diagnostic Cards', icon: Cpu },
    { id: 'suppliers', label: 'Supplier Intelligence', icon: Truck },
  ]},
  { title: 'Governance', items: [
    { id: 'roadmap', label: 'Compliance Roadmap', icon: CalendarDays },
    { id: 'audit', label: 'Audit & Governance', icon: History },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ]},
];
export const navItems: NavItem[] = navGroups.flatMap((g) => g.items);

/* ---------- Minimal, safe markdown renderer for assistant answers ---------- */
function renderInline(text: string, key: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) parts.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) parts.push(<code key={`${key}-${i++}`}>{t.slice(1, -1)}</code>);
    else parts.push(<em key={`${key}-${i++}`}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = (k: number) => { if (list.length) { out.push(<ul key={`ul-${k}`}>{list}</ul>); list = []; } };
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (/^\s*[-•]\s+/.test(line)) { list.push(<li key={idx}>{renderInline(line.replace(/^\s*[-•]\s+/, ''), `l${idx}`)}</li>); return; }
    flush(idx);
    if (!line.trim()) return;
    if (line.startsWith('### ')) out.push(<h3 key={idx}>{renderInline(line.slice(4), `h${idx}`)}</h3>);
    else if (line.startsWith('> ')) out.push(<blockquote key={idx}>{renderInline(line.slice(2), `q${idx}`)}</blockquote>);
    else out.push(<p key={idx}>{renderInline(line, `p${idx}`)}</p>);
  });
  flush(lines.length);
  return <div className="md">{out}</div>;
}

type Alert = { level: 'critical' | 'warning' | 'info'; title: string; detail: string; tab: NavTab; product_id?: number };

export default function Layout({ currentTab, onSelectTab, selectedProductId, onSelectProduct, children }: LayoutProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([
    'Which products have recycling disruptors?', 'Which products are highest risk?',
    'Which suppliers have expired or missing certificates?', 'How many products are ready for 2030?',
  ]);
  const firstName = (user?.name || 'there').split(' ')[0];
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'user' | 'assistant'; text: string; citations?: string[] }>>([
    { sender: 'assistant', text: `Hi ${firstName} — I answer from your live PACKIQ data only, and every number is calculated when you ask. Try one of the questions above, or name a SKU.` },
  ]);

  // Live data for search, badges and alerts
  const [products, setProducts] = useState<any[]>([]);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [recalcState, setRecalcState] = useState<'idle' | 'running' | 'done'>('idle');
  const [refreshKey, setRefreshKey] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadLive = () => {
    fetchProducts().then(setProducts).catch(() => {});
    fetchFindings({ status: 'Pending' }).then((r) => setPendingCount(r.findings.length)).catch(() => {});
    fetchAlerts().then((r) => setAlerts(r.alerts)).catch(() => {});
  };
  useEffect(() => { loadLive(); }, [currentTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); setSearchOpen(true); }
      if (e.key === 'Escape') { setSearchOpen(false); setBellOpen(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { products: [] as any[], modules: [] as NavItem[] };
    return {
      products: products.filter((p) => `${p.sku} ${p.name} ${p.category} ${p.brand}`.toLowerCase().includes(q)).slice(0, 6),
      modules: navItems.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 4),
    };
  }, [search, products]);

  const openProduct = (id: number) => {
    onSelectProduct?.(id);
    onSelectTab('digital-twin');
    setSearch(''); setSearchOpen(false);
  };

  const handleRecalc = async () => {
    setRecalcState('running');
    try { await recalculatePortfolio(); setRecalcState('done'); loadLive(); setRefreshKey((k) => k + 1); }
    catch { setRecalcState('idle'); }
    setTimeout(() => setRecalcState('idle'), 2500);
  };

  const handleSendAi = async (textToSend?: string) => {
    const q = (textToSend || aiInput).trim();
    if (!q) return;
    setChatMessages((prev) => [...prev, { sender: 'user', text: q }]);
    setAiInput('');
    setAiLoading(true);
    try {
      const res = await askAssistant(q, selectedProductId);
      setChatMessages((prev) => [...prev, { sender: 'assistant', text: res.answer, citations: res.citations }]);
      if (res.suggested_questions?.length) setSuggestions(res.suggested_questions);
    } catch {
      setChatMessages((prev) => [...prev, { sender: 'assistant', text: 'The assistant could not reach the PACKIQ backend. Check that the API server is running.' }]);
    } finally {
      setAiLoading(false);
    }
  };

  const activeNavItem = navItems.find((item) => item.id === currentTab) || navItems[0];
  const critical = alerts.filter((a) => a.level === 'critical').length;
  const initials = user?.name ? user.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'PQ';

  return (
    <div className="glass-app relative flex h-screen w-full overflow-hidden font-sans">
      <div className="aurora"><span /></div>
      <div className="aurora-grain" />

      {/* SIDEBAR — ink glass */}
      <aside className="glass-ink relative z-20 w-64 flex-shrink-0 flex flex-col text-slate-300">
        <div className="h-16 px-5 flex items-center gap-3">
          <div className="relative w-9 h-9 rounded-xl btn-aurora flex items-center justify-center">
            <Recycle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-extrabold text-white text-lg tracking-tight">PACKIQ</span>
              <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-md bg-white/10 text-teal-200 border border-white/10">AI</span>
            </div>
            <p className="text-[10px] text-slate-400 -mt-0.5">Packaging Intelligence</p>
          </div>
        </div>

        <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center gap-2 text-xs">
          <Building2 className="w-4 h-4 text-teal-300 flex-shrink-0" />
          <span className="font-semibold text-slate-100 truncate">{user?.company_name || "L'Aura Group Intl."}</span>
        </div>

        <nav className="scroll-ink flex-1 overflow-y-auto px-3 pb-3 text-[12.5px]">
          {navGroups.map((group) => (
            <div key={group.title} className="mt-3">
              <div className="px-3 mb-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-slate-500">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                const badge = item.id === 'data-quality' && pendingCount ? `${pendingCount}` : item.badge;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    className={`group relative w-full flex items-center justify-between px-3 py-[7px] rounded-xl transition-all ${
                      isActive ? 'bg-gradient-to-r from-teal-400/20 to-transparent text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    {isActive && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-gradient-to-b from-emerald-300 to-cyan-400" />}
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    {badge && (
                      <span className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-bold ${
                        item.id === 'data-quality' ? 'bg-amber-400/15 text-amber-300' : 'bg-teal-400/15 text-teal-200'}`}>
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3">
          <button onClick={() => setIsAiOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl btn-aurora text-xs font-semibold">
            <span className="flex items-center gap-2"><Bot className="w-4 h-4" />Ask Packaging AI</span>
            <span className="text-[9px] bg-white/15 px-1.5 py-0.5 rounded font-bold tracking-wider">GROUNDED</span>
          </button>
        </div>

        <div className="px-3 pb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-300 to-violet-400 text-slate-950 flex items-center justify-center font-bold text-[11px] flex-shrink-0">{initials}</div>
            <div className="truncate">
              <p className="text-xs font-semibold text-slate-100 truncate">{user?.name || 'Guest'}</p>
              <p className="text-[10px] text-slate-500 truncate">{user?.role || ''}</p>
            </div>
          </div>
          <button onClick={() => { logout(); router.replace('/'); }} title="Sign out"
            className="p-1.5 text-slate-500 hover:text-rose-300 hover:bg-white/5 rounded-lg transition-colors">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* MAIN */}
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
        <header className="relative z-30 h-16 px-6 lg:px-8 flex items-center justify-between flex-shrink-0 glass border-0 border-b !border-white/70 !rounded-none">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400">PACKIQ</span>
            <span className="text-slate-300">/</span>
            <span className="font-display font-semibold text-slate-800">{activeNavItem.label}</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Global search */}
            <div className="relative w-72 xl:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                ref={searchRef}
                type="text"
                placeholder="Search SKUs, products, modules…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
                onKeyDown={(e) => { if (e.key === 'Enter' && searchResults.products[0]) openProduct(searchResults.products[0].id); }}
                className="w-full pl-9 pr-14 py-2 rounded-xl text-xs neu-inset focus:outline-none focus:ring-2 focus:ring-teal-500/30 text-slate-800 placeholder:text-slate-400"
              />
              <span className="absolute right-2.5 top-2 text-[10px] font-mono text-slate-400 border border-slate-300/70 rounded px-1">Ctrl K</span>
              {searchOpen && search.trim() && (
                <div className="absolute top-11 left-0 right-0 glass-strong rounded-2xl p-2 z-50 text-xs">
                  {searchResults.products.length === 0 && searchResults.modules.length === 0 && (
                    <div className="px-3 py-2 text-slate-500">No matches for “{search}”.</div>
                  )}
                  {searchResults.products.map((p) => (
                    <button key={p.id} onMouseDown={() => openProduct(p.id)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-white/80 text-left">
                      <span className="truncate"><span className="font-mono text-[10px] text-teal-700 mr-2">{p.sku}</span>{p.name}</span>
                      <span className="text-[10px] text-slate-500 flex-shrink-0">{p.compliance_status}</span>
                    </button>
                  ))}
                  {searchResults.modules.map((m) => (
                    <button key={m.id} onMouseDown={() => { onSelectTab(m.id); setSearch(''); }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white/80 text-left text-slate-700">
                      <m.icon className="w-3.5 h-3.5 text-slate-400" />Open {m.label}
                      <CornerDownLeft className="w-3 h-3 ml-auto text-slate-300" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button onClick={handleRecalc} disabled={recalcState === 'running'}
              title="Recalculate every assessment from current data"
              className="neu px-3 py-2 rounded-xl text-[11px] font-semibold text-slate-700 flex items-center gap-1.5 disabled:opacity-60">
              <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${recalcState === 'running' ? 'animate-spin' : ''}`} />
              {recalcState === 'done' ? 'Up to date' : 'Recalculate'}
            </button>

            <button onClick={() => setIsAiOpen(true)} className="neu p-2 rounded-xl" title="Packaging AI Assistant">
              <Bot className="w-4 h-4 text-teal-700" />
            </button>

            {/* Alerts */}
            <div className="relative">
              <button onClick={() => setBellOpen((v) => !v)} className="neu p-2 rounded-xl relative" title="Alerts">
                <Bell className="w-4 h-4 text-slate-600" />
                {alerts.length > 0 && (
                  <span className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-white ${critical ? 'bg-rose-500' : 'bg-amber-500'}`}>
                    {alerts.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <div className="absolute right-0 top-12 w-96 glass-strong rounded-2xl p-2 z-50">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <span className="font-display font-semibold text-sm text-slate-800">Alerts</span>
                    <span className="text-[10px] text-slate-500">Live from certificates, findings & data gaps</span>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {alerts.length === 0 && <div className="px-3 py-4 text-xs text-slate-500">Nothing needs attention.</div>}
                    {alerts.map((a, i) => {
                      const Icon = a.level === 'critical' ? AlertOctagon : a.level === 'warning' ? AlertTriangle : Info;
                      const tone = a.level === 'critical' ? 'text-rose-600' : a.level === 'warning' ? 'text-amber-600' : 'text-sky-600';
                      return (
                        <button key={i} onClick={() => { if (a.product_id) onSelectProduct?.(a.product_id); onSelectTab(a.tab); setBellOpen(false); }}
                          className="w-full flex gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white/80 text-left">
                          <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${tone}`} />
                          <span>
                            <span className="block text-xs font-semibold text-slate-800">{a.title}</span>
                            <span className="block text-[11px] text-slate-500">{a.detail}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <span className="hidden xl:flex text-[11px] font-semibold text-teal-800 bg-teal-50/80 border border-teal-200/70 px-2.5 py-1 rounded-full items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
              PPWR (EU) 2025/40
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          <div key={`${currentTab}-${refreshKey}`} className="view-enter max-w-[1600px] mx-auto">{children}</div>
        </main>
      </div>

      {/* ASSISTANT DRAWER */}
      {isAiOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[2px]" onClick={() => setIsAiOpen(false)}>
          <div className="w-full max-w-lg h-full glass-strong !rounded-none flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 flex items-center justify-between glass-ink !border-0 text-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl btn-aurora flex items-center justify-center"><Bot className="w-5 h-5" /></div>
                <div>
                  <h3 className="font-display font-bold text-sm">Packaging Intelligence</h3>
                  <p className="text-[11px] text-teal-200/80">Answers from live data · cites its sources</p>
                </div>
              </div>
              <button onClick={() => setIsAiOpen(false)} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-3 flex gap-2 overflow-x-auto text-[11px] border-b border-white/60">
              {suggestions.map((s) => (
                <button key={s} onClick={() => handleSendAi(s)}
                  className="px-3 py-1.5 neu rounded-full text-slate-700 whitespace-nowrap hover:text-teal-700">{s}</button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {chatMessages.map((msg, i) => (
                <div key={i} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    msg.sender === 'user' ? 'btn-aurora rounded-br-md' : 'bg-white/80 border border-white text-slate-700 rounded-bl-md shadow-sm'}`}>
                    {msg.sender === 'user' ? msg.text : <Markdown text={msg.text} />}
                  </div>
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-1.5 text-[10px] text-slate-500 flex flex-wrap gap-1 max-w-[88%]">
                      <span className="font-semibold">Sources:</span>
                      {msg.citations.map((c, idx) => <span key={idx} className="bg-white/70 border border-white px-1.5 py-0.5 rounded">{c}</span>)}
                    </div>
                  )}
                </div>
              ))}
              {aiLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-bounce" />Calculating from live records…
                </div>
              )}
            </div>

            <div className="p-4 border-t border-white/60">
              <form onSubmit={(e) => { e.preventDefault(); handleSendAi(); }} className="flex items-center gap-2">
                <input type="text" placeholder="Ask about a SKU, disruptors, PCR, carbon, suppliers…" value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  className="flex-1 px-3 py-2.5 text-xs rounded-xl neu-inset focus:outline-none focus:ring-2 focus:ring-teal-500/30 text-slate-800" />
                <button type="submit" disabled={aiLoading} className="p-2.5 btn-aurora rounded-xl disabled:opacity-50"><Send className="w-4 h-4" /></button>
              </form>
              <p className="text-[10px] text-slate-400 mt-1.5 text-center">Not legal advice or official PPWR / RecyClass certification.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
