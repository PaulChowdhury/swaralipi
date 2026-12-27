import React from "react";

export default function Modals({ status, isExportingPdf, leadIsolation, elapsedSec, errorMsg, onCloseError }) {
  return (
    <>
      {(status === "Analyzing" || isExportingPdf) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#13161c] border border-[#2a3140] rounded-2xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center text-center gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-[#252b38] border-t-amber-400 animate-spin" />
            <div>
              <h3 className="text-base font-semibold text-gray-100">
                {isExportingPdf ? "Generating PDF…" : "Transcribing Audio…"}
              </h3>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                {isExportingPdf
                  ? "Building your downloadable Sargam notation sheet."
                  : leadIsolation
                    ? "Isolating melody (HPSS) and detecting Hindustani swaras."
                    : "Detecting pitch contour and mapping Hindustani swaras."}
              </p>
            </div>
            {!isExportingPdf && (
              <div className="text-xs font-mono text-amber-400 bg-[#201c13] border border-amber-500/30 px-3 py-1 rounded-full">
                Elapsed: {elapsedSec}s
              </div>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#13161c] border border-red-500/40 rounded-2xl p-6 w-full max-w-md shadow-2xl flex flex-col gap-4">
            <div>
              <h3 className="text-base font-semibold text-red-400">Request Failed</h3>
              <p className="text-xs text-gray-300 mt-2 font-mono break-words bg-[#0f1217] border border-[#252b38] rounded-lg p-3 max-h-40 overflow-auto">
                {errorMsg}
              </p>
            </div>
            <button
              onClick={onCloseError}
              className="self-end px-4 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0d11] text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}