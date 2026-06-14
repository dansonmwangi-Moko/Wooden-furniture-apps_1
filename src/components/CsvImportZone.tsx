import { useState, useRef, DragEvent, ChangeEvent } from "react";
import { 
  Upload, 
  FileSpreadsheet, 
  AlertTriangle, 
  CheckCircle, 
  X, 
  TrendingUp, 
  HelpCircle, 
  Merge 
} from "lucide-react";
import { AuditedItem } from "../types";

export interface CsvImportZoneProps {
  activeInventory: AuditedItem[];
  onConfirmMerge: (parsedLines: { partNo: string; count: number }[], mode: "merge" | "overwrite") => void;
}

export interface DraftItemDiagnostic {
  partNo: string;
  countVal: number;
  originalDescription: string;
  existsInActive: boolean;
  hasPreviousCount: boolean;
  previousCount: number | null;
  status: "safe" | "overwrite" | "not_found" | "invalid_count";
  message: string;
}

export default function CsvImportZone({ activeInventory, onConfirmMerge }: CsvImportZoneProps) {
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<DraftItemDiagnostic[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parse custom robust CSV rows
  const parseCSVRaw = (text: string): string[][] => {
    const lines: string[][] = [];
    let row: string[] = [];
    let inQuotes = false;
    let currentValue = "";

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          currentValue += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        row.push(currentValue.trim());
        currentValue = "";
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        if (char === '\r' && nextChar === '\n') {
          i++;
        }
        row.push(currentValue.trim());
        lines.push(row);
        row = [];
        currentValue = "";
      } else {
        currentValue += char;
      }
    }
    if (currentValue || row.length > 0) {
      row.push(currentValue.trim());
      lines.push(row);
    }
    return lines.filter(r => r.length > 0);
  };

  const processFileContent = (csvText: string) => {
    try {
      const rows = parseCSVRaw(csvText);
      if (rows.length < 1) {
        throw new Error("The file matches an empty sheet or has no lines.");
      }

      // Try to determine column mapping
      const headers = rows[0].map(h => h.toLowerCase().trim());
      
      // Look for Part No & Count / Qty columns
      let partNoIdx = headers.findIndex(h => h.includes("part") || h.includes("pn") || h.includes("number"));
      let countIdx = headers.findIndex(h => h.includes("count") || h.includes("qty") || h.includes("quantity") || h.includes("pieces") || h.includes("stock"));

      // Fallback strategies for arbitrary headers
      if (partNoIdx === -1) {
        // If column 2 looks like WP-WD-PT007 style, assume col 2
        const sampleCol2 = rows[1]?.[2] || "";
        if (sampleCol2.startsWith("WP-WD-")) {
          partNoIdx = 2;
        } else {
          partNoIdx = 0; // Default to column 0
        }
      }

      if (countIdx === -1) {
        // Look for any header that is numeric or fallback to the last column
        countIdx = Math.max(0, rows[0].length - 1);
      }

      const generatedDiagnostics: DraftItemDiagnostic[] = [];
      
      // Parse rest of the rows
      const dataRows = dataRowsWithOrWithoutHeaders(rows, headers, partNoIdx, countIdx);

      if (dataRows.length === 0) {
        throw new Error("No inventory data entries parsed from code sheets.");
      }

      for (const row of dataRows) {
        const rawPartNo = row.partNo;
        const rawCountStr = row.countStr;

        if (!rawPartNo) continue;

        const cleanPartNo = rawPartNo.trim().toUpperCase();
        const activeMatch = activeInventory.find(i => i.partNo.toUpperCase() === cleanPartNo);
        const parsedCount = parseInt(rawCountStr, 10);
        
        const isInvalidCount = isNaN(parsedCount) || parsedCount < 0;
        const finalCount = isInvalidCount ? 0 : parsedCount;

        let status: "safe" | "overwrite" | "not_found" | "invalid_count" = "safe";
        let message = "Clean active match, safe to populate.";

        if (!activeMatch) {
          status = "not_found";
          message = `Unrecognized Part Number. Not found in system catalog directory schemas.`;
        } else if (isInvalidCount) {
          status = "invalid_count";
          message = `Invalid Count format ('${rawCountStr}'). Overriding to 0 for inventory safety parameters.`;
        } else if (activeMatch.count !== null && activeMatch.count >= 0) {
          status = "overwrite";
          message = `Overwrites Active Count. Will replace current value of ${activeMatch.count} with ${finalCount}.`;
        }

        generatedDiagnostics.push({
          partNo: cleanPartNo,
          countVal: finalCount,
          originalDescription: activeMatch ? activeMatch.description : "N/A (Missing Database Definition)",
          existsInActive: !!activeMatch,
          hasPreviousCount: activeMatch ? activeMatch.count !== null : false,
          previousCount: activeMatch ? activeMatch.count : null,
          status,
          message
        });
      }

      setDiagnostics(generatedDiagnostics);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err.message || "Parse schema failure. Ensure this matches comma-separated local worksheets.");
      setDiagnostics(null);
    }
  };

  // Decide if we skip row 0 (headers)
  const dataRowsWithOrWithoutHeaders = (rows: string[][], headers: string[], partNoIdx: number, countIdx: number) => {
    const results: { partNo: string; countStr: string }[] = [];
    
    // Check if row 0 was actually raw data or column header
    const row0Part = rows[0][partNoIdx] || "";
    const isRow0Header = row0Part.toLowerCase().includes("part") || row0Part.toLowerCase().includes("no") || row0Part.toLowerCase().includes("desc");
    
    const startIndex = isRow0Header ? 1 : 0;
    
    for (let i = startIndex; i < rows.length; i++) {
      const row = rows[i];
      if (row.length === 0) continue;
      const partNo = row[partNoIdx] || "";
      const countStr = row[countIdx] || "";
      
      if (partNo.trim()) {
        results.push({ partNo, countStr });
      }
    }
    return results;
  };

  const handleDrag = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      setFileName(droppedFile.name);
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        processFileContent(text);
      };
      reader.readAsText(droppedFile);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFileName(selectedFile.name);
      
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        processFileContent(text);
      };
      reader.readAsText(selectedFile);
    }
  };

  const openFileDialog = () => {
    fileInputRef.current?.click();
  };

  const clearImport = () => {
    setFileName(null);
    setDiagnostics(null);
    setErrorMsg(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const triggerImportAction = (mode: "merge" | "overwrite") => {
    if (!diagnostics) return;
    // Map of only valid matching parts
    const validLines = diagnostics
      .filter(d => d.existsInActive && d.status !== "invalid_count")
      .map(d => ({
        partNo: d.partNo,
        count: d.countVal
      }));

    if (validLines.length === 0) {
      setErrorMsg("None of the audited rows matched valid active database part numbers.");
      return;
    }

    onConfirmMerge(validLines, mode);
    clearImport();
  };

  // Compute diagnostics summary variables
  const countStats = diagnostics ? {
    total: diagnostics.length,
    safe: diagnostics.filter(d => d.status === "safe").length,
    overwrites: diagnostics.filter(d => d.status === "overwrite").length,
    notFound: diagnostics.filter(d => d.status === "not_found").length,
    invalid: diagnostics.filter(d => d.status === "invalid_count").length,
  } : null;

  return (
    <div id="csv-uploader-module" className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 flex-wrap gap-2">
        <div>
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 font-sans">
            <Merge className="w-4 h-4 text-slate-400 shrink-0" /> Scanner & File Batch CSV
          </h3>
          <p className="text-[11px] text-slate-500 font-sans mt-0.5">
            Integrate physical handheld scanner sheets (.csv with Part # and Count columns)
          </p>
        </div>
        <div className="text-[9px] font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200 whitespace-nowrap">
          PART_NO, COUNT
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFileChange}
        id="csv-file-selector"
      />

      {!diagnostics && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={openFileDialog}
          className={`border border-dashed rounded-xl p-5 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 ${
            dragActive 
              ? "border-[#0f172a] bg-slate-50" 
              : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
          }`}
          id="csv-drop-zone-area"
        >
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600 mb-2 shadow-inner">
            <Upload className="w-5 h-5 text-slate-500" />
          </div>
          <p className="text-[11px] font-bold text-slate-700 text-center uppercase tracking-wide">
            {dragActive ? "Drop barcode sheet..." : "Drag scanner output CSV or click to browse"}
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 flex items-start gap-2.5 text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Review/Validation Diagnostic Alert:</p>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {diagnostics && countStats && (
        <div className="animate-fadeIn mt-2 space-y-4">
          {/* Active File info banner */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-slate-550 text-slate-500" />
              <div>
                <p className="text-[11px] font-bold text-slate-800 font-mono">{fileName}</p>
                <p className="text-[10px] text-slate-500">
                  Parsed <span className="font-semibold text-slate-755 text-slate-705">{countStats.total}</span> material rows
                </p>
              </div>
            </div>
            <button
              onClick={clearImport}
              className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full transition-all cursor-pointer"
              title="Clear data spreadsheet"
              id="csv-clear-import-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Diagnostic Metrics */}
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-2.5">
              <div className="text-[9px] font-bold text-emerald-800 uppercase tracking-widest font-sans">Ready Merges</div>
              <div className="text-lg font-black text-emerald-950 mt-0.5">{countStats.safe}</div>
            </div>

            <div className="bg-amber-50/50 border border-amber-100 rounded-xl p-2.5">
              <div className="text-[9px] font-bold text-amber-800 uppercase tracking-widest font-sans">Overwrites</div>
              <div className="text-lg font-black text-amber-950 mt-0.5">{countStats.overwrites}</div>
            </div>
          </div>

          {/* Sandboxed Interactive Review Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="bg-slate-50 text-slate-600 text-[10px] font-bold uppercase tracking-wider px-3 py-2 border-b border-slate-200 flex items-center justify-between">
              <span>Parser Sandbox Diagnostics</span>
              <span className="text-[9px] text-slate-400 font-mono">Scroll preview</span>
            </div>
            
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
              {diagnostics.map((item, idx) => (
                <div key={idx} className="p-2 flex items-start justify-between text-xs hover:bg-slate-50/30 transition-colors">
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-[10px] text-slate-800 bg-slate-100 px-1 py-0.5 rounded border border-slate-200">
                        {item.partNo}
                      </span>
                      <span className="text-slate-400 truncate max-w-[125px] text-[10px]" title={item.originalDescription}>
                        {item.originalDescription}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right font-mono font-bold text-slate-800 text-[11px]">
                      Qty: {item.countVal}
                    </div>

                    <div className="w-4 h-4 flex items-center justify-center">
                      {item.status === "safe" && (
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      {item.status === "overwrite" && (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      {item.status === "not_found" && (
                        <X className="w-3.5 h-3.5 text-red-500" />
                      )}
                      {item.status === "invalid_count" && (
                        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Confirm overlay actions */}
          <div className="flex flex-col gap-1.5 p-1.5 bg-slate-50 border border-slate-200 rounded-xl">
            <button
              onClick={() => triggerImportAction("merge")}
              className="w-full py-1.5 text-[10px] bg-[#0f172a] hover:bg-slate-800 text-white font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer"
              id="csv-btn-confirm-merge"
            >
              <Merge className="w-3.5 h-3.5" /> Merge & Align Records
            </button>
            <button
              onClick={() => triggerImportAction("overwrite")}
              className="w-full py-1.5 text-[10px] bg-red-600 hover:bg-red-700 text-white font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer"
              title="This will clear all manual progress and overwrite exactly with CSV records"
              id="csv-btn-confirm-overwrite"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Full Catalog Override
            </button>
            <button
              onClick={clearImport}
              className="w-full py-1 text-[10px] text-[#0f172a] hover:text-slate-800 text-center font-bold uppercase tracking-wide transition-colors cursor-pointer"
              id="csv-btn-cancel-merge"
            >
              Cancel Upload
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
