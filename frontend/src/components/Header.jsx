import React from "react";

export default function Header({ script, setScript, status, onDownloadPdf }) {
  return (
    <header className="border-b border-[#1f2430] bg-[#0e1117]/90 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center text-[#0b0d11] font-bold text-lg shadow-lg shadow-amber-500/20">
          ılı
        </div>
        <div>
          <h1 className="text-lg font-bold tracking-tight leading-none">
            SwaraLipi <span className="text-amber-400 font-medium text-base">स्वरलिपि</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">Audio to Sargam Notation</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex rounded-md bg-[#161a23] border border-[#252b38] p-0.5 text-xs font-medium">
          <button
            onClick={() => setScript("roman")}
            className={`px-3 py-1 rounded ${
              script === "roman" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
            }`}
          >
            Sa Re Ga
          </button>
          <button
            onClick={() => setScript("devanagari")}
            className={`px-3 py-1 rounded ${
              script === "devanagari" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
            }`}
          >
            सा रे ग
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10241d] border border-emerald-500/30 text-emerald-400 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          {status}
        </div>

        <button
          onClick={onDownloadPdf}
          className="px-3.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0d11] text-xs font-semibold flex items-center gap-1.5 transition"
        >
          ↓ Download PDF
        </button>
      </div>
    </header>
  );
}