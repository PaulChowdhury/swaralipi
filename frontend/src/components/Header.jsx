import React from "react";

export default function Header({ script, setScript, status, onDownloadPdf, onOpenSettings }) {
  const isListening = status === "Listening";
  const isError = status === "Error";

  return (
    <header className="sticky top-0 z-30 border-b border-[#1f2430] bg-[#0e1117]/95 backdrop-blur px-3.5 py-2.5 lg:px-5 lg:py-3 flex items-center justify-between gap-2 lg:gap-4">
      <div className="flex items-center gap-2.5 lg:gap-3 min-w-0">
        <div className="w-8 h-8 lg:w-9 lg:h-9 rounded-lg bg-amber-500 flex items-center justify-center text-[#0b0d11] font-bold text-base lg:text-lg shadow-lg shadow-amber-500/20 shrink-0">
          ılı
        </div>
        <div className="min-w-0">
          <h1 className="text-base lg:text-lg font-bold tracking-tight leading-none flex items-center gap-1.5 truncate">
            <span>SwaraLipi</span>
            <span className="hidden sm:inline text-amber-400 font-medium text-base">स्वरलिपि</span>
            <span
              className={`lg:hidden inline-block w-2 h-2 rounded-full ${
                isError ? "bg-red-400" : isListening ? "bg-red-400 animate-pulse" : "bg-emerald-400"
              }`}
              title={status}
            />
          </h1>
          <p className="hidden lg:block text-xs text-gray-400 mt-0.5">Audio to Sargam Notation</p>
        </div>
      </div>

      <div className="flex items-center gap-2 lg:gap-3 shrink-0">
        <div className="flex rounded-md bg-[#161a23] border border-[#252b38] p-0.5 text-[11px] lg:text-xs font-medium">
          <button
            onClick={() => setScript("roman")}
            className={`px-2 lg:px-3 py-1 rounded ${
              script === "roman" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
            }`}
          >
            <span className="lg:hidden">EN</span>
            <span className="hidden lg:inline">Sa Re Ga</span>
          </button>
          <button
            onClick={() => setScript("devanagari")}
            className={`px-2 lg:px-3 py-1 rounded ${
              script === "devanagari" ? "bg-amber-500 text-[#0b0d11] font-semibold" : "text-gray-300"
            }`}
          >
            <span className="lg:hidden">हि</span>
            <span className="hidden lg:inline">सा रे ग</span>
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10241d] border border-emerald-500/30 text-emerald-400 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          {status}
        </div>

        <button
          onClick={onDownloadPdf}
          className="hidden lg:flex px-3.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0d11] text-xs font-semibold items-center gap-1.5 transition"
        >
          ↓ Download PDF
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="lg:hidden w-8 h-8 rounded-md bg-[#161a23] border border-[#252b38] text-gray-200 flex items-center justify-center text-sm hover:border-gray-500 transition"
          >
            ⚙
          </button>
        )}
      </div>
    </header>
  );
}
