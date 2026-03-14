"use client";

import { useRef, useState } from "react";
import { TrendingUp, Clock, CheckCircle2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

function StaticBoardDemo() {
  return (
    <div className="bg-white rounded-2xl shadow-2xl p-8 w-[700px] relative border border-gray-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold text-gray-900">Content Board</h2>
        <div className="flex -space-x-2">
          <div className="h-7 w-7 rounded-full bg-blue-400 border-2 border-white"></div>
          <div className="h-7 w-7 rounded-full bg-emerald-400 border-2 border-white"></div>
          <div className="h-7 w-7 rounded-full bg-green-500 border-2 border-white flex items-center justify-center text-[9px] font-semibold text-white">+3</div>
        </div>
      </div>

      <div className="flex gap-4 relative">

        <div className="flex-1 bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
            <span className="text-xs font-bold text-gray-600 tracking-wide">SCRIPTING</span>
          </div>

          <div className="space-y-3">
            <div className="bg-white rounded-xl p-4 border-2 border-dashed border-gray-200 opacity-40">
              <span className="inline-block px-2 py-1 rounded-md bg-red-50 text-red-500 text-[10px] font-semibold mb-2">YouTube</span>
              <div className="text-sm font-semibold text-gray-800">Launch Post</div>
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-1.5 text-gray-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="text-xs">Today</span>
                </div>
                <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">K</div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <div className="w-full h-14 bg-gray-100 rounded-lg mb-3 flex items-center justify-center">
                <span className="text-[10px] text-gray-400 font-medium">Thumbnail</span>
              </div>
              <div className="text-sm font-semibold text-gray-800">Product Demo</div>
            </div>
          </div>
        </div>

        <div className="flex-1 bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-amber-500"></div>
            <span className="text-xs font-bold text-gray-600 tracking-wide">EDITING</span>
          </div>

          <div className="space-y-3">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <span className="inline-block px-2 py-1 rounded-md bg-purple-50 text-purple-500 text-[10px] font-semibold mb-2">Podcast</span>
              <div className="text-sm font-semibold text-gray-800">Podcast Ep 12</div>
              <div className="w-full bg-gray-100 h-2 rounded-full mt-3 overflow-hidden">
                <div className="bg-amber-400 h-full w-3/5 rounded-full"></div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
            <span className="text-xs font-bold text-gray-600 tracking-wide">PUBLISHED</span>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/60 h-[100px]"></div>

            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <div className="text-sm font-semibold text-gray-800">Viral Short</div>
              <div className="flex items-center gap-1.5 mt-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-semibold text-emerald-500">2.4K views</span>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <div className="text-sm font-semibold text-gray-800">AI Tutorial Video</div>
              <div className="flex items-center gap-1.5 mt-2 text-emerald-500">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-xs font-medium">Posted</span>
              </div>
            </div>
          </div>
        </div>

        <div
          className="absolute bg-white rounded-xl p-4 shadow-2xl border-2 border-emerald-400 z-20"
          style={{
            top: '-8px',
            right: '8%',
            width: '180px',
            transform: 'rotate(2deg)',
          }}
        >
          <span className="inline-block px-2 py-1 rounded-md bg-red-50 text-red-500 text-[10px] font-semibold mb-2">YouTube</span>
          <div className="text-sm font-semibold text-gray-800">Launch Post</div>
          <div className="flex items-center justify-between mt-3">
            <div className="flex items-center gap-1.5 text-gray-400">
              <Clock className="w-3.5 h-3.5" />
              <span className="text-xs">Today</span>
            </div>
            <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">K</div>
          </div>
        </div>

        <div
          className="absolute z-30"
          style={{
            top: '32px',
            right: '4%',
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 3L10.07 19.97L12.58 12.58L19.97 10.07L3 3Z" fill="#111" stroke="white" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export default function ExportBoardPage() {
  const componentRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [scale, setScale] = useState(2);

  const handleExport = async () => {
    if (!componentRef.current) return;

    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(componentRef.current, {
        pixelRatio: scale,
        backgroundColor: 'transparent',
      });
      
      const link = document.createElement('a');
      link.download = `content-board-${scale}x.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Export Board Demo</h1>
            <p className="text-gray-500 text-sm mt-1">Export the Content Board component as PNG for social media</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600">Scale:</label>
              <select 
                value={scale} 
                onChange={(e) => setScale(Number(e.target.value))}
                className="border border-gray-300 rounded px-2 py-1 text-sm"
              >
                <option value={1}>1x (Standard)</option>
                <option value={2}>2x (Retina)</option>
                <option value={3}>3x (High-res)</option>
                <option value={4}>4x (Print)</option>
              </select>
            </div>
            <Button onClick={handleExport} disabled={exporting}>
              <Download className="w-4 h-4 mr-2" />
              {exporting ? 'Exporting...' : 'Export PNG'}
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-center p-8 bg-gray-100 rounded-xl">
          <div ref={componentRef}>
            <StaticBoardDemo />
          </div>
        </div>

        <div className="mt-4 text-center text-sm text-gray-500">
          Output: ~{Math.round(700 * scale)}x{Math.round(450 * scale)}px • Perfect for social media
        </div>
      </div>
    </div>
  );
}
