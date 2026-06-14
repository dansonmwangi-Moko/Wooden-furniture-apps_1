import { useState, useEffect, useRef, useTransition, KeyboardEvent } from "react";
import { 
  Clipboard, 
  Check, 
  AlertCircle, 
  HelpCircle, 
  RefreshCw, 
  Download, 
  Search, 
  CheckCircle, 
  Clock, 
  Inbox, 
  Building2, 
  ShieldAlert, 
  X, 
  ListRestart, 
  FileSpreadsheet, 
  History, 
  Flame, 
  Layers, 
  Keyboard
} from "lucide-react";
import { INITIAL_INVENTORY_ITEMS, AuditedItem } from "./data/initialInventory";
import { ClerkSession, HistoricCount } from "./types";
import TrainingWizard from "./components/TrainingWizard";
import CsvImportZone from "./components/CsvImportZone";
import HistoryLogs from "./components/HistoryLogs";

const PHYSICAL_ZONES = [
  "Machining",
  "Joinery",
  "Filling and sanding",
  "Spraying",
  "Wrapping",
  "Sofa sewing",
  "Sofa webbing",
  "Sofa foaming",
  "Sofa fitting",
  "Sofa finishing"
];

export default function App() {
  // --- STATE ---
  const [items, setItems] = useState<AuditedItem[]>(() => {
    try {
      const saved = localStorage.getItem("wip_active_items");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    
    // Fallback to initial
    return INITIAL_INVENTORY_ITEMS.map(i => ({
      ...i,
      count: null,
      verified: false
    }));
  });

  const [session, setSession] = useState<ClerkSession>(() => {
    try {
      const saved = localStorage.getItem("wip_active_session");
      if (saved) return JSON.parse(saved);
    } catch (_) {}

    // Fallback default today's date formatted
    const today = new Date().toISOString().split("T")[0];
    return {
      clerkName: "",
      locationId: "",
      countDate: today
    };
  });

  const [logs, setLogs] = useState<HistoricCount[]>(() => {
    try {
      const saved = localStorage.getItem("wip_historical_logs");
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return [];
  });

  const [wizardDismissed, setWizardDismissed] = useState<boolean>(() => {
    return localStorage.getItem("wip_wizard_dismissed") === "true";
  });

  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [copiedPartNo, setCopiedPartNo] = useState<string | null>(null);
  
  // Storage write statuses
  const [savingStatus, setSavingStatus] = useState<"Saved" | "Saving..." | "Idle">("Idle");
  const [toast, setToast] = useState<{ text: string; type: "success" | "info" | "warning" } | null>(null);

  const clerkInputRef = useRef<HTMLInputElement>(null);
  const itemsPerPage = 15;
  const isFirstRender = useRef(true);

  // --- TOAST HELPER ---
  const showToast = (text: string, type: "success" | "info" | "warning" = "success") => {
    setToast({ text, type });
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // --- DEBOUNCED AUTO-SAVE INTERNAL MACHINERY ---
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setSavingStatus("Saving...");
    const timeout = setTimeout(() => {
      try {
        localStorage.setItem("wip_active_items", JSON.stringify(items));
        localStorage.setItem("wip_active_session", JSON.stringify(session));
        setSavingStatus("Saved");
      } catch (err) {
        setSavingStatus("Idle");
      }
    }, 600);

    return () => clearTimeout(timeout);
  }, [items, session]);

  // --- ACTIONS ---
  const handleCopyPartNo = (partNo: string) => {
    navigator.clipboard.writeText(partNo).then(() => {
      setCopiedPartNo(partNo);
      showToast(`Copied part: ${partNo}`, "success");
      setTimeout(() => setCopiedPartNo(null), 1500);
    }).catch(() => {
      showToast("Clipboard blocked. Open this app in a new tab.", "warning");
    });
  };

  const adjustCount = (partNo: string, amount: number) => {
    setItems(prev => prev.map(item => {
      if (item.partNo === partNo) {
        const currentVal = item.count === null ? 0 : item.count;
        const newVal = Math.max(0, currentVal + amount);
        return {
          ...item,
          count: newVal,
          verified: true,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    }));
  };

  const handleCountChange = (partNo: string, value: string) => {
    setItems(prev => prev.map(item => {
      if (item.partNo === partNo) {
        if (value === "") {
          return {
            ...item,
            count: null,
            verified: false,
            updatedAt: new Date().toISOString()
          };
        }
        const num = parseInt(value, 10);
        return {
          ...item,
          count: isNaN(num) ? null : Math.max(0, num),
          verified: !isNaN(num) && num >= 0,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    }));
  };

  const toggleVerified = (partNo: string) => {
    setItems(prev => prev.map(item => {
      if (item.partNo === partNo) {
        return {
          ...item,
          verified: !item.verified,
          count: item.count === null ? 0 : item.count, // Default to 0 count if marked verified
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    }));
  };

  const setAllPageVerified = (pageItems: AuditedItem[]) => {
    const partNumbersOnPage = new Set(pageItems.map(p => p.partNo));
    setItems(prev => prev.map(item => {
      if (partNumbersOnPage.has(item.partNo)) {
        return {
          ...item,
          verified: true,
          count: item.count === null ? 0 : item.count,
          updatedAt: new Date().toISOString()
        };
      }
      return item;
    }));
    showToast(`Marked ${pageItems.length} filtered items on this page as verified.`, "success");
  };

  // --- MERGING SCANNER CSV COUNTS ---
  const handleMergeCsvData = (csvLines: { partNo: string; count: number }[], mode: "merge" | "overwrite") => {
    setItems(prevItems => {
      return prevItems.map(item => {
        const csvMatch = csvLines.find(l => l.partNo.toUpperCase() === item.partNo.toUpperCase());
        if (csvMatch) {
          return {
            ...item,
            count: csvMatch.count,
            verified: true,
            updatedAt: new Date().toISOString()
          };
        }
        if (mode === "overwrite") {
          return {
            ...item,
            count: null,
            verified: false,
            updatedAt: undefined
          };
        }
        return item;
      });
    });

    showToast(
      mode === "overwrite"
        ? "Wiped manual logs & successfully overwrote catalog with scanner sheet."
        : `Successfully merged and consolidated ${csvLines.length} scanner inventory entries!`,
      "success"
    );
  };

  // --- ACTIONS & SUBMISSIONS ---
  const isHeaderValid = session.clerkName.trim().length >= 2 && session.locationId.trim().length >= 2;

  const handleRegisterSubmission = () => {
    if (!isHeaderValid) {
      showToast("Cannot Register Audit: Missing Clerk/Location configurations.", "warning");
      return;
    }

    const countedItems = items.filter(i => i.count !== null);
    if (countedItems.length === 0) {
      showToast("Zero pieces counted. Key in at least one WIP quantity before registration.", "warning");
      return;
    }

    const totalUniq = countedItems.length;
    const piecesSum = countedItems.reduce((acc, curr) => acc + (curr.count || 0), 0);

    const newLog: HistoricCount = {
      id: Math.random().toString(36).substring(2, 9),
      clerkName: session.clerkName,
      locationId: session.locationId,
      countDate: session.countDate,
      timestamp: new Date().toISOString(),
      totalItemsCounted: totalUniq,
      totalPieces: piecesSum,
      items: JSON.parse(JSON.stringify(items)) // Deep clone snapshot
    };

    const newLogs = [newLog, ...logs];
    setLogs(newLogs);
    localStorage.setItem("wip_historical_logs", JSON.stringify(newLogs));

    showToast(`Audit for ${session.locationId} saved securely to Local Archives!`, "success");

    if (confirm(`Audit registered successfully and snapshot saved! Clear active workspace to count the next location?`)) {
      setItems(INITIAL_INVENTORY_ITEMS.map(i => ({
        ...i,
        count: null,
        verified: false
      })));
    }
  };

  const handleRestoreSnapshot = (snapshot: HistoricCount) => {
    setItems(snapshot.items);
    setSession({
      clerkName: snapshot.clerkName,
      locationId: snapshot.locationId,
      countDate: snapshot.countDate
    });
    showToast(`Restored snapshot counters for location ${snapshot.locationId} successfully!`, "info");
  };

  const handleDeleteLog = (id: string) => {
    const nextLogs = logs.filter(l => l.id !== id);
    setLogs(nextLogs);
    localStorage.setItem("wip_historical_logs", JSON.stringify(nextLogs));
    showToast("Historical snapshot deleted.", "info");
  };

  const handleClearForm = () => {
    if (confirm("Are you sure you want to WIPE all active physical counts? Active unsaved numbers will be lost.")) {
      setItems(INITIAL_INVENTORY_ITEMS.map(i => ({
        ...i,
        count: null,
        verified: false
      })));
      showToast("Active workspace cleared.", "info");
    }
  };

  const handleExportActiveCsv = () => {
    const headers = ["Description", "Sub Category", "Part No.", "Product category", "Process stage", "UoM", "Count", "Verified"];
    const rows = items.map(i => [
      i.description,
      i.subCategory,
      i.partNo,
      i.productCategory,
      i.processStage,
      i.uom,
      i.count !== null ? i.count : "",
      i.verified ? "YES" : "NO"
    ]);

    const csvContent = [
      [`# WIP PHYSICAL INVENTORY SHEETS`],
      [`# Clerk Name: ${session.clerkName || "MIA"} | Location: ${session.locationId || "MIA"} | Date: ${session.countDate}`],
      [`# Generated: ${new Date().toLocaleString()}`],
      headers,
      ...rows
    ].map(e => e.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `active_wip_inventory_${session.locationId || "unspecified"}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Spreadsheet prepared and downloaded.", "success");
  };

  const dismissTrainingPermanently = () => {
    setWizardDismissed(true);
    localStorage.setItem("wip_wizard_dismissed", "true");
    showToast("Training assistant permanently hidden.", "info");
  };

  const setClerkSetupFocus = () => {
    clerkInputRef.current?.focus();
    clerkInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // --- KEYBOARD NAVIGATION INTERNALS ---
  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>, indexOnPage: number) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      const nextInput = document.getElementById(`count-input-${indexOnPage + 1}`);
      if (nextInput) {
        e.preventDefault();
        (nextInput as HTMLInputElement).focus();
        (nextInput as HTMLInputElement).select();
      }
    } else if (e.key === 'ArrowUp') {
      const prevInput = document.getElementById(`count-input-${indexOnPage - 1}`);
      if (prevInput) {
        e.preventDefault();
        (prevInput as HTMLInputElement).focus();
        (prevInput as HTMLInputElement).select();
      }
    }
  };

  // --- SEARCH & FILTER CALCULATIONS ---
  // Product Categories in initial data
  const categoriesList = ["ALL", "Hug Bed", "TV Stand", "Coffee Table", "C table"];

  const filteredItems = items.filter(item => {
    const matchesCategory = activeCategory === "ALL" || item.productCategory === activeCategory;
    const cleanQuery = searchQuery.toLowerCase().trim();
    if (!cleanQuery) return matchesCategory;

    return matchesCategory && (
      item.partNo.toLowerCase().includes(cleanQuery) ||
      item.description.toLowerCase().includes(cleanQuery) ||
      item.processStage.toLowerCase().includes(cleanQuery)
    );
  });

  const totalFilteredCount = filteredItems.length;
  const totalPages = Math.ceil(totalFilteredCount / itemsPerPage) || 1;
  
  // Adjust bounds safely
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

  // --- STATISTICS HUD NUMBERS ---
  const totalCatalogSize = items.length;
  const totalItemsCounted = items.filter(i => i.count !== null).length;
  const verifiedCount = items.filter(i => i.verified).length;
  const totalVerifiedPiecesSum = items.reduce((sum, item) => sum + (item.count !== null ? item.count : 0), 0);
  const auditProgressPercent = totalCatalogSize > 0 ? Math.round((totalItemsCounted / totalCatalogSize) * 100) : 0;

  return (
    <div id="wip-app-root" className="min-h-screen bg-[#f1f5f9] font-sans antialiased text-[#0f172a] flex flex-col">
      {/* Sticky Header */}
      <header id="sticky-header" className="sticky top-0 z-50 bg-[#0f172a] text-white shadow-md border-b border-slate-800/80 py-3.5 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-800 rounded border border-slate-700">
            <Layers className="w-5 h-5 text-amber-400 shrink-0" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight uppercase">WIP Physical Inventory Count</h1>
            <p className="text-[10px] text-slate-300 font-mono tracking-wide">Warehouse Clerk Terminal v4.8</p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium">
          {/* Status Indicator */}
          <span className="opacity-70 text-[11px] hidden sm:inline">System Status:</span>
          <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-800/50 rounded-lg border border-slate-700/60 text-xs text-slate-200">
            <span className={`inline-block w-2 h-2 rounded-full ${
              savingStatus === "Saving..." ? "bg-amber-400 animate-pulse" :
              savingStatus === "Saved" ? "bg-green-500" : "bg-slate-400"
            }`} />
            <span className="font-mono text-[9px] uppercase font-bold">{savingStatus === "Saved" ? "Offline Ready" : savingStatus}</span>
          </div>

          <span className="bg-[#fbbf24] text-[#0f172a] text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest hidden sm:inline-block">
            Active Audit Form
          </span>
        </div>
      </header>

      {/* Main Workspace Frame container */}
      <main id="main-workspace" className="flex-grow max-w-7xl w-full mx-auto p-4 md:p-6 space-y-4">
        {/* Toast Panel */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 animate-bounce">
            <div className={`p-3.5 rounded-xl border shadow-xl flex items-center gap-2 text-xs font-medium font-sans ${
              toast.type === "success" ? "bg-slate-900 text-emerald-300 border-slate-800" :
              toast.type === "warning" ? "bg-red-950 text-red-100 border-red-900" :
              "bg-slate-900 text-slate-100 border-slate-800"
            }`}>
              {toast.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />}
              <span>{toast.text}</span>
            </div>
          </div>
        )}

        {/* Configuration strip styled as a sleek bento header */}
        <section id="config-metadata-strip" className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-[10px] font-mono uppercase font-black tracking-widest text-slate-500 mb-3 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-slate-400" /> Active Count Parameters
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Clerk Name Input */}
            <div className="flex items-center gap-2 justify-between md:justify-start">
              <span className="font-bold uppercase text-slate-500 select-none">Clerk:</span>
              <div className="relative flex-1 max-w-[200px]">
                <input
                  id="clerk-name-field"
                  ref={clerkInputRef}
                  type="text"
                  placeholder="e.g. J. Miller"
                  value={session.clerkName}
                  onChange={(e) => setSession(prev => ({ ...prev, clerkName: e.target.value }))}
                  className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 w-full text-xs font-mono focus:outline-none focus:bg-white focus:border-slate-400 transition-all"
                />
              </div>
              <div className="w-4 h-4 text-green-600 shrink-0">
                {session.clerkName.trim().length >= 2 ? (
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                ) : (
                  <span className="text-[9px] text-amber-600 font-bold font-mono">PN</span>
                )}
              </div>
            </div>

            {/* Location ID Input */}
            <div className="flex items-center gap-2 justify-between md:justify-start">
              <span className="font-bold uppercase text-slate-500 select-none">Location:</span>
              <select
                id="location-id-field"
                value={session.locationId}
                onChange={(e) => setSession(prev => ({ ...prev, locationId: e.target.value }))}
                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 w-48 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:border-slate-400 transition-all cursor-pointer"
              >
                <option value="">Select physical zone...</option>
                {session.locationId && !PHYSICAL_ZONES.includes(session.locationId) && (
                  <option value={session.locationId}>{session.locationId}</option>
                )}
                {PHYSICAL_ZONES.map(zone => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
            </div>

            {/* Date Input */}
            <div className="flex items-center gap-2 justify-between md:justify-start">
              <span className="font-bold uppercase text-slate-500 select-none">Date:</span>
              <input
                id="count-date-field"
                type="date"
                value={session.countDate}
                onChange={(e) => setSession(prev => ({ ...prev, countDate: e.target.value }))}
                className="font-mono bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded text-xs focus:outline-none focus:bg-white focus:border-slate-400 transition-all"
              />
            </div>
          </div>
        </section>

        {/* Stats Audit HUD */}
        <section id="audit-stats-hud" className="bg-[#0f172a] text-white rounded-xl p-5 shadow-sm border border-slate-900">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <span className="text-[10px] font-mono tracking-widest bg-slate-800 text-amber-400 px-2 py-0.5 rounded border border-slate-700 uppercase font-black">
                AUDIT METRICS COMPILER
              </span>
              <h3 className="text-sm font-bold text-slate-200 mt-1">Live physical count and status verification compilation</h3>
            </div>
            
            {/* Quick action buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleExportActiveCsv}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-xs font-bold font-sans hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
                title="Download direct spreadsheet summary"
                id="btn-export-active-csv"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel CSV
              </button>
              
              <button
                onClick={handleRegisterSubmission}
                disabled={!isHeaderValid}
                className={`px-3.5 py-1.5 font-bold font-sans text-xs rounded transition-all flex items-center gap-1.5 shadow-sm ${
                  isHeaderValid 
                    ? "bg-[#fbbf24] hover:bg-amber-500 text-slate-950 cursor-pointer" 
                    : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                }`}
                title="Saves this completed count worksheet into history archives"
                id="btn-register-submission"
              >
                <CheckCircle className="w-3.5 h-3.5 shrink-0" /> Submit Audit Form
              </button>

              <button
                onClick={handleClearForm}
                className="px-2.5 py-1.5 hover:bg-red-950/40 border border-slate-800 text-slate-400 hover:text-red-400 rounded text-xs font-bold transition-all cursor-pointer"
                title="Clear entered figures"
                id="btn-wipe-form"
              >
                <ListRestart className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Validation blockers placeholder if active parameters missing */}
          {!isHeaderValid && (
            <div className="bg-red-500/10 border border-red-500/35 p-3 rounded-xl mb-4 text-xs text-red-200 flex items-start gap-2.5 animate-pulse">
              <ShieldAlert className="w-4 h-4 text-red-405 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase tracking-wide">Submission Blocked:</p>
                <p className="text-red-300">Clerk Operator Name and a physical count zone must be specified. Core auditing tools are locked until metadata parameters are validated.</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            {/* Total items */}
            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/40 font-mono">
              <span className="text-[10px] text-slate-400 uppercase font-sans tracking-wider block font-bold">Total Catalog Size</span>
              <p className="text-2xl font-black text-white mt-1">{totalCatalogSize}</p>
              <p className="text-[10px] text-slate-550 text-slate-400 mt-0.5 font-sans">Material variations in database</p>
            </div>

            {/* Unique counted */}
            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/40 font-mono">
              <span className="text-[10px] text-slate-400 uppercase font-sans tracking-wider block font-bold">Count entries recorded</span>
              <p className="text-2xl font-black text-amber-400 mt-1">
                {totalItemsCounted} <span className="text-xs text-slate-400 font-normal">/ {totalCatalogSize}</span>
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5 font-sans">Unique items with count &gt;= 0</p>
            </div>

            {/* Total verified items */}
            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/40 font-mono">
              <span className="text-[10px] text-slate-400 uppercase font-sans tracking-wider block font-bold">Registered & Verified</span>
              <p className="text-2xl font-black text-emerald-400 mt-1">
                {verifiedCount} <span className="text-xs text-slate-400 font-normal">/ {totalCatalogSize}</span>
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5 font-sans">Clerk verified flag validated</p>
            </div>

            {/* Cumulative count sum */}
            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/40 font-mono">
              <span className="text-[10px] text-slate-400 uppercase font-sans tracking-wider block font-bold">Cumulative WIP volume</span>
              <p className="text-2xl font-black text-white mt-1">
                {totalVerifiedPiecesSum.toLocaleString()} <span className="text-xs text-slate-400 font-normal">pcs</span>
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5 font-sans">Grand sum total of physical pieces</p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center gap-3">
            <span className="text-[11px] font-mono text-slate-400 uppercase shrink-0">Progress:</span>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700/80">
              <div 
                className="bg-emerald-400 h-full rounded-full transition-all duration-500" 
                style={{ width: `${auditProgressPercent}%` }} 
              />
            </div>
            <span className="text-xs font-mono font-bold text-slate-200 shrink-0">{auditProgressPercent}% Complete</span>
          </div>
        </section>

        {/* Categories, Search Ribbon & Table count grid - Styled in clean 2-column Bento Grid arrangement */}
        <section id="adaptive-material-directory" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: History, Training Wizard & Quick Facts (col-span-3) */}
          <div className="col-span-12 lg:col-span-3 flex flex-col gap-4">
            
            {/* Training Wizard Card */}
            {!wizardDismissed && (
              <TrainingWizard 
                onDismiss={dismissTrainingPermanently} 
                onSetClerkFocus={setClerkSetupFocus}
              />
            )}

            {/* History Log Card */}
            <HistoryLogs 
              logs={logs} 
              onDeleteLog={handleDeleteLog} 
              onRestoreSnapshot={handleRestoreSnapshot}
              onExportCsv={handleExportActiveCsv}
            />

            {/* Speed keys helper info */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5 font-sans">
                <Keyboard className="w-4 h-4 text-slate-400 shrink-0" /> Terminal Speed Keys
              </h3>
              <ul className="text-[11px] text-slate-600 space-y-2 font-sans leading-relaxed">
                <li className="flex items-start gap-1">
                  <span className="text-slate-400 shrink-0">•</span> 
                  <span><kbd className="bg-slate-100 border border-slate-350 rounded px-1 font-mono text-[9.5px] font-bold">Arrow Down</kbd> or <kbd className="bg-slate-100 border border-slate-350 rounded px-1 font-mono text-[9.5px] font-bold">Enter</kbd> Focus subsequent input row.</span>
                </li>
                <li className="flex items-start gap-1">
                  <span className="text-slate-400 shrink-0">•</span>
                  <span><kbd className="bg-slate-100 border border-slate-350 rounded px-1 font-mono text-[9.5px] font-bold">Arrow Up</kbd> Focus previous input row.</span>
                </li>
                <li className="flex items-start gap-1">
                  <span className="text-slate-400 shrink-0">•</span>
                  <span><kbd className="bg-slate-100 border border-slate-350 rounded px-1 font-mono text-[9.5px] font-bold">Click</kbd> on status badge to verify item instantly.</span>
                </li>
                <li className="flex items-start gap-1">
                  <span className="text-slate-400 shrink-0">•</span>
                  <span><kbd className="bg-slate-100 border border-slate-350 rounded px-1 font-mono text-[9.5px] font-bold">Click Part No</kbd> to copy part specs to buffer.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Right Column: Table count grid, filters, and import drag overlays (col-span-9) */}
          <div className="col-span-12 lg:col-span-9 flex flex-col gap-4">
            
            {/* Top Navigation/Filter Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between shadow-sm gap-4">
              <div className="flex flex-wrap gap-1.5" id="category-filter-ribbon">
                {categoriesList.map((category) => {
                  const isSelected = activeCategory === category;
                  return (
                    <button
                      key={category}
                      onClick={() => {
                        setActiveCategory(category);
                        setCurrentPage(1);
                      }}
                      className={`text-[11px] px-3.5 py-1.5 rounded-full font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        isSelected 
                          ? "bg-[#0f172a] text-white" 
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {category === "ALL" ? "All categories" : category}
                    </button>
                  );
                })}
              </div>

              {/* Live search input block */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search Part # or Description..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="pl-8 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs w-full sm:w-64 focus:outline-none focus:bg-white focus:border-slate-400 transition-all font-medium"
                />
                <svg className="absolute left-2.5 top-2 w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" strokeWidth="2"/></svg>
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setCurrentPage(1);
                    }}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Table/Grid Card */}
            <div className="bg-white border border-slate-200 rounded-xl flex-grow shadow-sm flex flex-col overflow-hidden">
              <div className="bg-slate-50 p-3 px-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs select-none">
                <div className="flex items-center gap-1.5 text-slate-550 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <span>Active Folder:</span>
                  <span className="font-mono bg-slate-200/80 text-slate-800 px-1.5 py-0.5 rounded text-[9.5px]">
                    {activeCategory}
                  </span>
                  {searchQuery && (
                    <span className="truncate max-w-[120px] font-semibold text-slate-700 italic">
                      • "{searchQuery}"
                    </span>
                  )}
                  <span>({totalFilteredCount} items found)</span>
                </div>

                <button
                  onClick={() => setAllPageVerified(paginatedItems)}
                  disabled={paginatedItems.length === 0}
                  className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-250 border-emerald-200 rounded-md px-2.5 py-1 transition-all disabled:opacity-50 cursor-pointer"
                  title="Marks all counts rendered on this page as correct and verified values"
                >
                  Verify Page ({paginatedItems.length})
                </button>
              </div>

              {paginatedItems.length === 0 ? (
                <div id="no-inventory-results" className="text-center py-20 text-slate-400 bg-white p-4">
                  <Inbox className="w-12 h-12 text-slate-300 mx-auto stroke-1 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">No materials matched your query.</p>
                  <p className="text-xs text-slate-400 mt-1">Try switching categories or clearing search keywords.</p>
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-lg border border-slate-200 cursor-pointer"
                    >
                      Clear Live Query
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse" id="wip-audit-table">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100">
                        <th className="px-4 py-3 font-bold uppercase text-slate-400 tracking-wider w-40">Part Number</th>
                        <th className="px-4 py-3 font-bold uppercase text-slate-400 tracking-wider text-left">Description</th>
                        <th className="px-4 py-3 font-bold uppercase text-slate-400 tracking-wider w-20 text-center">UoM</th>
                        <th className="px-4 py-3 font-bold uppercase text-slate-400 tracking-wider w-44 text-right">Audit Action</th>
                        <th className="px-4 py-3 font-bold uppercase text-slate-400 tracking-wider w-24 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedItems.map((item, index) => {
                        const globalIndex = startIndex + index;
                        const isVerified = item.verified;
                        const isCopied = copiedPartNo === item.partNo;

                        return (
                          <tr key={item.partNo} className="hover:bg-slate-50/75 transition-all">
                            {/* Part Number Column */}
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1.5 select-none">
                                <span className="font-mono font-bold bg-slate-100 px-2 py-1 rounded border border-slate-250 border-slate-200 text-slate-800">
                                  {item.partNo}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyPartNo(item.partNo)}
                                  className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-200/50 transition-all shrink-0 cursor-pointer"
                                  title="Copy Part identifier"
                                >
                                  {isCopied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Clipboard className="w-3.5 h-3.5" />}
                                </button>
                              </span>
                            </td>

                            {/* Description Spec */}
                            <td className="px-4 py-3.5">
                              <div className="font-medium text-slate-600 hover:text-slate-900 transition-colors">{item.description}</div>
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                <span className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-mono select-none">
                                  {item.subCategory}
                                </span>
                                <span className="text-[9px] font-semibold text-slate-400 font-mono">
                                  {item.processStage}
                                </span>
                              </div>
                            </td>

                            {/* UoM Block */}
                            <td className="px-4 py-3.5 text-center">
                              <span className="text-[10px] font-bold border border-slate-350 border-slate-300 rounded px-1.5 py-0.5 select-none font-mono tracking-wide text-slate-600 bg-slate-50">
                                {item.uom}
                              </span>
                            </td>

                            {/* Action Counters */}
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => adjustCount(item.partNo, -5)}
                                  className="w-8 h-8 flex items-center justify-center bg-slate-200 rounded-l font-extrabold text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer select-none"
                                >
                                  -5
                                </button>
                                <input 
                                  type="text" 
                                  id={`count-input-${globalIndex}`}
                                  value={item.count === null ? "" : item.count}
                                  placeholder="0"
                                  onKeyDown={(e) => handleInputKeyDown(e, globalIndex)}
                                  onChange={(e) => handleCountChange(item.partNo, e.target.value)}
                                  className="w-12 h-8 text-center bg-white border-y border-slate-200 font-mono font-bold text-base focus:outline-none focus:ring-1 focus:ring-[#0f172a]" 
                                />
                                <button
                                  type="button"
                                  onClick={() => adjustCount(item.partNo, 5)}
                                  className="w-8 h-8 flex items-center justify-center bg-slate-200 rounded-r font-extrabold text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer select-none"
                                >
                                  +5
                                </button>
                              </div>
                            </td>

                            {/* Verification badge Column */}
                            <td className="px-4 py-3.5 text-center">
                              <button
                                type="button"
                                onClick={() => toggleVerified(item.partNo)}
                                className={`inline-block font-black text-[9px] px-2 py-1 rounded-full uppercase tracking-tighter cursor-pointer transition-all select-none w-full border text-center ${
                                  isVerified 
                                    ? "bg-green-100 border-green-200 text-green-700" 
                                    : "bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-500"
                                }`}
                              >
                                {isVerified ? "Verified" : "Pending"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              
              {/* Pagination Footer inside Table Card */}
              <div className="mt-auto border-t border-slate-100 p-3 bg-slate-50 flex items-center justify-between select-none">
                <div className="text-[10px] text-slate-500 font-sans">
                  Showing <span className="font-bold">{totalFilteredCount > 0 ? startIndex + 1 : 0}-{Math.min(startIndex + itemsPerPage, totalFilteredCount)}</span> of <span className="font-bold">{totalFilteredCount}</span> entries
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 bg-white border border-slate-200 text-[10px] font-bold rounded uppercase hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 bg-[#0f172a] text-white text-[10px] font-bold rounded uppercase hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>

            {/* Drop Zone Upload Overlay Block */}
            <CsvImportZone 
              activeInventory={items} 
              onConfirmMerge={handleMergeCsvData} 
            />
          </div>
        </section>
      </main>

      {/* Status Bar Footer */}
      <footer className="h-7 bg-[#0f172a] text-[9.5px] text-slate-400 flex items-center px-6 justify-between select-none shrink-0">
        <div className="flex gap-4">
          <span>Active Audit Session Terminal</span>
          <span className="hidden sm:inline">Memory Buffer Allocation: Stable</span>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-[#fbbf24] uppercase font-bold text-[8.5px] tracking-wide">Auto-save state active</span>
          <span className="w-1.5 h-1.5 bg-[#fbbf24] rounded-full animate-ping"></span>
        </div>
      </footer>
    </div>
  );
}
