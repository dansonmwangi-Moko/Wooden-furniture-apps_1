import { useState, MouseEvent } from "react";
import { 
  History, 
  ChevronRight, 
  ChevronDown, 
  Download, 
  Trash2, 
  FolderOpen, 
  User, 
  Box 
} from "lucide-react";
import { HistoricCount } from "../types";

export interface HistoryLogsProps {
  logs: HistoricCount[];
  onDeleteLog: (id: string) => void;
  onRestoreSnapshot: (snapshot: HistoricCount) => void;
  onExportCsv: (items: any[], filename: string) => void;
}

export default function HistoryLogs({ logs, onDeleteLog, onRestoreSnapshot }: HistoryLogsProps) {
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedLogId(prev => prev === id ? null : id);
  };

  const handleDownloadHistorical = (e: MouseEvent, log: HistoricCount) => {
    e.stopPropagation();
    const headers = ["Description", "Sub Category", "Part No.", "Product category", "Process stage", "UoM", "Count", "Verified"];
    const rows = log.items.map(i => [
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
      [`# WIP HISTORICAL PHYSICAL COUNT SNAPSHOT`],
      [`# Clerk: ${log.clerkName} | Location: ${log.locationId} | Count Date: ${log.countDate}`],
      [`# Exported At: ${new Date(log.timestamp).toLocaleString()}`],
      headers,
      ...rows
    ].map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `wip_inventory_history_${log.locationId}_${log.id.substring(0,6)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatLocalDate = (timestampStr: string) => {
    try {
      return new Date(timestampStr).toLocaleString([], {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return timestampStr;
    }
  };

  return (
    <div id="history-logs-pane" className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex items-center gap-2 pb-2.5 mb-4 border-b border-slate-100">
        <History className="w-4 h-4 text-slate-500 shrink-0" />
        <div>
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest font-sans">Shift Count Archives</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Logs stored locally on your physical device browser cache.
          </p>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="text-center py-6 text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center p-4">
          <History className="w-7 h-7 text-slate-300 mb-1.5 stroke-1" />
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">No cached submissions</p>
          <p className="text-[10px] text-slate-400 mt-1">Submit active counts to generate dynamic audit archives.</p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
          {logs.map((log) => {
            const isExpanded = expandedLogId === log.id;
            return (
              <div 
                key={log.id} 
                className={`border rounded-xl transition-all duration-200 ${
                  isExpanded ? "border-[#0f172a] ring-1 ring-[#0f172a]" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                {/* Header Summary banner */}
                <div 
                  onClick={() => toggleExpand(log.id)}
                  className="bg-slate-50 p-3 flex items-center justify-between cursor-pointer select-none transition-colors hover:bg-slate-100/50"
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                      <span className="text-[9px] font-bold font-mono tracking-wider uppercase bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded border border-slate-300">
                        {log.locationId}
                      </span>
                      <span className="text-[10px] font-mono font-medium text-slate-500">
                        {formatLocalDate(log.timestamp)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-[10px] font-mono font-bold text-slate-705 text-slate-700 py-0.5">
                      <span className="flex items-center gap-1 font-sans font-normal text-slate-600">
                        <User className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[80px] font-semibold text-slate-800">{log.clerkName}</span>
                      </span>
                      <span className="text-slate-900 whitespace-nowrap">
                        {log.totalPieces.toLocaleString()} pcs
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-center shrink-0">
                    <button
                      onClick={(e) => handleDownloadHistorical(e, log)}
                      className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-850 transition-colors cursor-pointer"
                      title="Download Completed CSV"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Replace active counts with snapshot values for location ${log.locationId}? progress on active count forms will be cleared.`)) {
                          onRestoreSnapshot(log);
                        }
                      }}
                      className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-850 transition-colors flex items-center cursor-pointer"
                      title="Restore snapshot into active workspace"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Permanently wipe this historic entry log? (irreversible)`)) {
                          onDeleteLog(log.id);
                        }
                      }}
                      className="p-1 hover:bg-red-50 hover:text-red-650 rounded text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                      title="Delete log permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <div className="text-slate-400 ml-0.5">
                      {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Details pane */}
                {isExpanded && (
                  <div className="border-t border-slate-200 p-2.5 bg-white font-sans">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 font-mono">Count Details Breakdown</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[10px] font-mono">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-400 font-sans">
                            <th className="py-1 font-semibold">Part Number</th>
                            <th className="py-1 text-right font-semibold">Qty</th>
                            <th className="py-1 text-right font-semibold">Verified</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {log.items
                            .filter(item => item.count !== null && item.count > 0)
                            .map((item, idx) => (
                              <tr key={idx} className="text-slate-700 hover:bg-slate-100/30">
                                <td className="py-1 font-bold text-slate-800">{item.partNo}</td>
                                <td className="py-1 text-right font-bold text-slate-900">{item.count}</td>
                                <td className="py-1 text-right">
                                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${item.verified ? "bg-green-500" : "bg-slate-350 bg-slate-300"}`} />
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
