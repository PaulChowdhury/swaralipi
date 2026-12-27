import React from "react";

export default function Footer() {
  return (
    <footer className="border-t border-[#1f2430] bg-[#0e1117]/80 px-5 py-4 text-xs text-gray-400">
      <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-semibold uppercase tracking-wider">
            Experimental
          </span>
          <span>
            Pitch detection &amp; swara transcription are under active development—results may vary on polyphonic or full-mix songs.
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span>© {new Date().getFullYear()} SwaraLipi</span>
          <span className="text-gray-600">·</span>
          <a
            href="mailto:paul.chowdhury@gmail.com"
            className="text-amber-400 hover:text-amber-300 underline underline-offset-2 transition"
          >
            paul.chowdhury@gmail.com
          </a>
        </div>
      </div>
    </footer>
  );
}