import React, { useState } from "react";

export default function LogPanel({ logs, onClear }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-[#1f2430] bg-[#0b0d11] text-xs font-mono">
      <div className="max-w-[1600px] mx-auto px-5 py-2 flex items-center justify-between gap-3">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-gray-400 hover:text-gray-200 transition"
        >
          <span className="text-[10px]">{open ? "▼" : "▶"}</span>
          <span className="uppercase tracking-wider font-semibold text-[11px]">
            Debug Logs
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#181c24] border border-[#252b38] text-[10px] text-amber-400">
            {logs.length}
          </span>
        </button>

        {open && logs.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigator.clipboard.writeText(logs.join("\n"))}
              className="px-2 py-0.5 rounded bg-[#181c24] hover:bg-[#222733] border border-[#252b38] text-[10px] text-gray-300"
            >
              Copy
            </button>
            <button
              onClick={onClear}
              className="px-2 py-0.5 rounded bg-[#181c24] hover:bg-[#222733] border border-[#252b38] text-[10px] text-gray-300"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="max-w-[1600px] mx-auto px-5 pb-3">
          <div className="bg-[#0e1116] border border-[#1f2430] rounded-lg p-3 max-h-48 overflow-y-auto flex flex-col gap-1">
            {logs.length === 0 ? (
              <span className="text-gray-600">No logs for this run yet.</span>
            ) : (
              logs.map((line, i) => (
                <div key={i} className="text-gray-300 whitespace-pre-wrap break-all leading-relaxed">
                  {line}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
