"use client";

import { TrendingUp, MousePointer2, MoreHorizontal, Clock, CheckCircle2 } from "lucide-react";
import Image from "next/image";
import "./kanban-animations.css";

export function AnimatedKanbanDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full relative border border-gray-100 min-h-[380px]">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1 mb-4">
          <div className="flex items-center gap-2">

            <span className="text-sm font-semibold text-gray-700">Content Board</span>
          </div>
          <div className="flex -space-x-2">
            <div className="h-6 w-6 rounded-full bg-blue-100 border-2 border-white"></div>
            <div className="h-6 w-6 rounded-full bg-green-100 border-2 border-white"></div>
            <div className="h-6 w-6 rounded-full bg-purple-100 border-2 border-white flex items-center justify-center text-[8px] font-medium text-purple-600">+3</div>
          </div>
        </div>

        <div className="flex gap-4 relative">

          <div className="flex-1 bg-gray-50/80 rounded-xl p-3 border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                <span className="text-[10px] font-bold text-gray-500 tracking-wide">SCRIPTING</span>
              </div>
              <MoreHorizontal className="w-3 h-3 text-gray-400" />
            </div>

            <div className="space-y-3">
              <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200/60 opacity-0 animate-fade-out-static">
                <div className="flex gap-1 mb-2">
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[8px] font-medium">YouTube</span>
                </div>
                <div className="text-xs font-semibold text-gray-800 leading-tight">Launch Post</div>
                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-center gap-1.5 text-gray-400">
                    <Clock className="w-3 h-3" />
                    <span className="text-[9px]">Today</span>
                  </div>
                  <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 text-[9px] font-bold">K</div>
                </div>
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200/60">
                <div className="w-full h-16 bg-gray-100 rounded-md mb-2 overflow-hidden relative">
                  <div className="absolute inset-0 flex items-center justify-center text-gray-300 text-[8px]">Thumbnail</div>
                </div>
                <div className="text-xs font-semibold text-gray-800 leading-tight">Product Demo</div>
              </div>
            </div>
          </div>

          <div className="flex-1 bg-gray-50/80 rounded-xl p-3 border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-500"></div>
                <span className="text-[10px] font-bold text-gray-500 tracking-wide">EDITING</span>
              </div>
              <MoreHorizontal className="w-3 h-3 text-gray-400" />
            </div>

            <div className="space-y-3 min-h-[120px]">
              <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200/60">
                <div className="flex gap-1 mb-2">
                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-600 text-[8px] font-medium">Podcast</span>
                </div>
                <div className="text-xs font-semibold text-gray-800 leading-tight">Podcast Ep 12</div>
                <div className="w-full bg-gray-100 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-amber-400 h-full w-1/2 rounded-full"></div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 bg-gray-50/80 rounded-xl p-3 border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                <span className="text-[10px] font-bold text-gray-500 tracking-wide">PUBLISHED</span>
              </div>
              <MoreHorizontal className="w-3 h-3 text-gray-400" />
            </div>

            <div className="space-y-3">
              <div
                className="rounded-lg border-2 border-dashed border-green-300 bg-green-50/50 flex items-center justify-center animate-show-placeholder"
                style={{
                  opacity: 0,
                  height: '88px'
                }}
              >
                <span className="text-[10px] font-medium text-green-500">Drop here</span>
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200/60">
                <div className="text-xs font-semibold text-gray-800 leading-tight">Viral Short</div>
                <div className="flex items-center gap-1.5 mt-2 text-green-600 bg-green-50 rounded px-1.5 py-1 w-fit">
                  <TrendingUp className="w-3 h-3" />
                  <span className="text-[9px] font-medium">2.4K views</span>
                </div>
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200/60">
                <div className="text-xs font-semibold text-gray-800 leading-tight">AI Tutorial Video</div>
                <div className="flex items-center gap-1.5 mt-2 text-green-600">
                  <CheckCircle2 className="w-3 h-3" />
                  <span className="text-[9px]">Posted</span>
                </div>
              </div>
            </div>
          </div>

          <div
            className="absolute top-[48px] left-3 w-[calc(33.33%-16px)] bg-white rounded-lg p-3 border border-blue-200 ring-4 ring-blue-500/10 z-20 animate-drag-card"
          >
            <div className="flex gap-1 mb-2">
              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[8px] font-medium">YouTube</span>
            </div>
            <div className="text-xs font-semibold text-gray-800 leading-tight">Launch post</div>
            <div className="flex items-center justify-between mt-3">
              <div className="flex items-center gap-1.5 text-gray-400">
                <Clock className="w-3 h-3" />
                <span className="text-[9px]">Today</span>
              </div>
              <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 text-[9px] font-bold">K</div>
            </div>
          </div>

          <div
            className="absolute top-[100px] left-[20%] animate-move-cursor"
            style={{
              zIndex: 30,
              marginLeft: '-4px',
              marginTop: '-4px'
            }}
          >
            <div className="relative">
              <div className="absolute inset-0 bg-white/50 rounded-full blur-sm transform scale-150 animate-cursor-pulse"></div>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 3L10.07 19.97L12.58 12.58L19.97 10.07L3 3Z" fill="black" stroke="white" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
