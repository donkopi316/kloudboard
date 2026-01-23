"use client";

import { useState, useEffect } from "react";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  Send,
  Folder,
  FileVideo,
  FileText,
  Image as ImageIcon,
  Play,
  MessageSquare,
  Hash,
  Calendar,
  CalendarDays,
  Video,
  Bell,
  CreditCard,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  BarChart3,
  PieChart,
  Users,
  Eye,
  Bot,
  Sparkles,
  MoreHorizontal,
  X,
  Building2,
} from "lucide-react";
import * as simpleIcons from "simple-icons";
import "./landing-animations.css";

function getSimpleIcon(iconName: string) {
  const key =
    `si${iconName.charAt(0).toUpperCase()}${iconName.slice(1)}` as keyof typeof simpleIcons;
  return simpleIcons[key] as { path: string; hex: string } | undefined;
}

export function PaymentDemo() {
  const payments = [
    {
      method: "PayPal",
      name: "Rina Santoso",
      amount: "$345.67",
      status: "Completed",
      region: "Indonesia",
      iconName: "paypal",
    },
    {
      method: "Revolut",
      name: "Lucas Silva",
      amount: "$712.34",
      status: "Completed",
      region: "Brazil",
      iconName: "revolut",
    },
    {
      method: "Bank Transfer",
      name: "Hiroshi Tanaka",
      amount: "$256.89",
      status: "Pending",
      region: "Japan",
      iconName: "bank",
    },
    {
      method: "Crypto",
      name: "Liam O'Reilly",
      amount: "$478.12",
      status: "Completed",
      region: "Canada",
      iconName: "bitcoin",
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <span className="font-semibold text-gray-800">Global Payouts</span>
        <button className="text-xs text-blue-600 font-medium">View all</button>
      </div>

      <div className="flex-1 flex flex-col justify-evenly">
        <div className="grid grid-cols-5 gap-2 text-[10px] font-semibold text-gray-500 px-2 pb-1 border-b border-gray-100">
          <span>Method</span>
          <span>User</span>
          <span>Amount</span>
          <span>Status</span>
          <span>Region</span>
        </div>
        {payments.map((payment, i) => {
          const icon = getSimpleIcon(payment.iconName);
          return (
            <div
              key={payment.name}
              className="grid grid-cols-5 gap-2 text-[11px] px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors"
              style={{ animationDelay: `${i * 0.5}s` }}
            >
              <span className="text-blue-600 font-medium flex items-center gap-1.5">
                {payment.iconName === "bank" ? (
                  <CreditCard className="h-4 w-4 text-gray-500" />
                ) : icon ? (
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill={`#${icon.hex}`}
                  >
                    <path d={icon.path} />
                  </svg>
                ) : (
                  <CreditCard className="h-4 w-4 text-gray-500" />
                )}
                {payment.method}
              </span>
              <span className="text-gray-800 font-medium truncate">
                {payment.name}
              </span>
              <span className="text-gray-800 font-semibold">
                {payment.amount}
              </span>
              <span
                className={`inline-flex items-center gap-1 ${
                  payment.status === "Completed"
                    ? "text-green-600"
                    : "text-amber-600"
                }`}
              >
                {payment.status === "Completed" ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">{payment.status}</span>
              </span>
              <span className="text-gray-600">{payment.region}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EconomyDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 overflow-hidden min-h-[380px] flex flex-col">
      <div className="flex h-full min-h-[320px] -mx-6 -mb-6">
        {}
        <div className="w-28 bg-gray-50 border-r border-gray-200 py-4 px-2 space-y-1 flex flex-col">
          <div className="flex items-center gap-2 px-2 py-1.5 bg-white rounded text-[10px] font-medium text-gray-900 shadow-sm">
            <BarChart3 className="h-3 w-3" />
            Dashboard
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 text-[10px] text-gray-500 hover:bg-white rounded cursor-pointer">
            <ArrowDownLeft className="h-3 w-3" />
            Income
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 text-[10px] text-gray-500 hover:bg-white rounded cursor-pointer">
            <ArrowUpRight className="h-3 w-3" />
            Expenses
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 text-[10px] text-gray-500 hover:bg-white rounded cursor-pointer">
            <Wallet className="h-3 w-3" />
            My Wallet
          </div>
          <div className="flex-1" />
        </div>

        {}
        <div className="flex-1 p-4 flex flex-col">
          {}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100">
              <div className="text-[8px] text-gray-500 mb-0.5">Income</div>
              <div className="text-sm font-bold text-gray-900">$24,580</div>
              <div className="flex items-center gap-0.5 text-[8px] text-emerald-600">
                <TrendingUp className="h-2 w-2" />
                +12.5%
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100">
              <div className="text-[8px] text-gray-500 mb-0.5">Expenses</div>
              <div className="text-sm font-bold text-gray-900">$8,240</div>
              <div className="flex items-center gap-0.5 text-[8px] text-red-600">
                <TrendingDown className="h-2 w-2" />
                -3.2%
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100">
              <div className="text-[8px] text-gray-500 mb-0.5">Net Profit</div>
              <div className="text-sm font-bold text-emerald-600">$16,340</div>
            </div>
          </div>

          {}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs font-medium text-gray-800">
                  Income vs Expenses
                </div>
                <div className="text-[9px]" style={{ color: "#707f93" }}>
                  Monthly financial overview (last 12 months)
                </div>
              </div>
            </div>

            {}
            <div className="flex-1 flex gap-2 min-h-[140px]">
              {}
              <div className="flex flex-col justify-between text-[8px] text-gray-400 py-1">
                <span>$320</span>
                <span>$240</span>
                <span>$160</span>
                <span>$80</span>
                <span>$0</span>
              </div>

              {}
              <div className="flex-1 relative">
                <svg
                  className="w-full h-full"
                  viewBox="0 0 300 120"
                  preserveAspectRatio="none"
                >
                  {}
                  <line
                    x1="0"
                    y1="0"
                    x2="300"
                    y2="0"
                    stroke="#E5E7EB"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="30"
                    x2="300"
                    y2="30"
                    stroke="#E5E7EB"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="60"
                    x2="300"
                    y2="60"
                    stroke="#E5E7EB"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="90"
                    x2="300"
                    y2="90"
                    stroke="#E5E7EB"
                    strokeWidth="0.5"
                  />
                  <line
                    x1="0"
                    y1="120"
                    x2="300"
                    y2="120"
                    stroke="#E5E7EB"
                    strokeWidth="0.5"
                  />

                  {}
                  <path
                    d="M0,110 L25,108 L50,100 L75,60 L100,55 L125,85 L150,90 L175,80 L200,30 L225,45 L250,55 L275,50 L300,45 L300,120 L0,120 Z"
                    fill="rgba(156, 163, 175, 0.15)"
                  />
                  {}
                  <path
                    d="M0,110 L25,108 L50,100 L75,60 L100,55 L125,85 L150,90 L175,80 L200,30 L225,45 L250,55 L275,50 L300,45"
                    fill="none"
                    stroke="#9CA3AF"
                    strokeWidth="1.5"
                  />

                  {}
                  <path
                    d="M0,115 L25,115 L50,114 L75,113 L100,112 L125,112 L150,111 L175,111 L200,110 L225,110 L250,109 L275,109 L300,108"
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            </div>

            {}
            <div className="flex justify-between text-[7px] text-gray-400 mt-2 pl-6">
              <span>Jan 25</span>
              <span>Mar 25</span>
              <span>May 25</span>
              <span>Jul 25</span>
              <span>Sep 25</span>
              <span>Nov 25</span>
            </div>

            {}
            <div className="flex justify-center gap-6 mt-3 text-[9px] text-gray-500">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-gray-400 rounded" />
                Expenses
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-blue-500 rounded" />
                Income
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WalletDemo() {
  const transactions = [
    { name: "Video Edit - MrBeast", amount: "+$1,200", type: "income" },
    { name: "Adobe Subscription", amount: "-$54.99", type: "expense" },
    { name: "Thumbnail Design", amount: "+$350", type: "income" },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-purple-100 rounded-lg flex items-center justify-center">
            <Wallet className="h-4 w-4 text-purple-600" />
          </div>
          <span className="font-semibold text-gray-800">My Wallet</span>
        </div>
        <button className="text-xs bg-purple-600 text-white px-3 py-1.5 rounded-lg font-medium">
          Withdraw
        </button>
      </div>

      <div className="bg-gradient-to-br from-purple-600 to-blue-600 rounded-xl p-4 mb-4 text-white animate-balance-update">
        <div className="text-xs opacity-80 mb-1">Available Balance</div>
        <div className="text-2xl font-bold">$4,823.50</div>
        <div className="flex items-center gap-4 mt-3 text-xs opacity-80">
          <div>
            <div className="opacity-70">Pending</div>
            <div className="font-semibold">$1,200.00</div>
          </div>
          <div>
            <div className="opacity-70">This Month</div>
            <div className="font-semibold">+$3,450.00</div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-gray-500 mb-2">
          Recent Transactions
        </div>
        {transactions.map((tx, i) => (
          <div
            key={i}
            className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0 animate-transaction-slide"
            style={{ animationDelay: `${i * 0.15}s` }}
          >
            <div className="flex items-center gap-2">
              <div
                className={`h-7 w-7 rounded-full flex items-center justify-center ${
                  tx.type === "income" ? "bg-green-100" : "bg-red-100"
                }`}
              >
                {tx.type === "income" ? (
                  <ArrowDownLeft className="h-3.5 w-3.5 text-green-600" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5 text-red-600" />
                )}
              </div>
              <span className="text-sm text-gray-800">{tx.name}</span>
            </div>
            <span
              className={`text-sm font-semibold ${
                tx.type === "income" ? "text-green-600" : "text-red-600"
              }`}
            >
              {tx.amount}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DriveDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-gray-800">Drive</span>
          <div className="flex items-center gap-1 text-[10px] text-gray-400">
            <div className="w-16 h-1 bg-gray-200 rounded-full overflow-hidden">
              <div className="w-1/6 h-full bg-blue-500 rounded-full" />
            </div>
            <span>5.2 MB / 30 GB</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="text-[10px] text-gray-600 bg-gray-100 px-2 py-1 rounded flex items-center gap-1">
            + New
          </button>
          <button className="text-[10px] text-white bg-blue-500 px-2 py-1 rounded flex items-center gap-1">
            ↑ Upload
          </button>
        </div>
      </div>

      {}
      <div className="mb-4">
        <div className="text-[10px] text-gray-500 mb-2">Folders</div>
        <div className="flex gap-3">
          <div className="w-16 h-16 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1.5 hover:bg-gray-100 cursor-pointer">
            <Folder className="h-6 w-6 text-blue-500 mb-1" />
            <span className="text-[8px] text-gray-600 truncate w-full text-center">
              Videos
            </span>
          </div>
          <div className="w-16 h-16 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1.5 hover:bg-gray-100 cursor-pointer">
            <Folder className="h-6 w-6 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-600 truncate w-full text-center">
              Brand Assets
            </span>
          </div>
        </div>
      </div>

      {}
      <div className="flex-1">
        <div className="text-[10px] text-gray-500 mb-3">Files</div>
        <div className="grid grid-cols-4 gap-3">
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100 relative">
            <Play className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Intro.mp4</span>
            <span className="absolute bottom-1 right-1 text-[6px] text-gray-400">
              2:34
            </span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100">
            <ImageIcon className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Cover.png</span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100">
            <FileText className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Script.doc</span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100 relative">
            <Play className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Ep_24.mp4</span>
            <span className="absolute bottom-1 right-1 text-[6px] text-gray-400">
              5:12
            </span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100">
            <ImageIcon className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Logo.svg</span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100 relative">
            <Play className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">BTS.mp4</span>
            <span className="absolute bottom-1 right-1 text-[6px] text-gray-400">
              1:45
            </span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100">
            <FileText className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Brief.doc</span>
          </div>
          {}
          <div className="h-20 bg-gray-50 rounded-lg border border-gray-200 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-gray-100">
            <ImageIcon className="h-5 w-5 text-blue-500 mb-1" />
            <span className="text-[7px] text-gray-500">Banner.png</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReviewDemo() {
  const [typingText, setTypingText] = useState("");
  const [showNewComment, setShowNewComment] = useState(false);
  const [isTyping, setIsTyping] = useState(true);
  const fullText = "Could you remove this section?";

  useEffect(() => {
    let i = 0;
    let phase: "typing" | "showing" = "typing";

    const animate = () => {
      if (phase === "typing") {
        if (i < fullText.length) {
          setTypingText(fullText.slice(0, i + 1));
          i++;
          return 60;
        } else {
          phase = "showing";
          setIsTyping(false);
          setTypingText("");
          setShowNewComment(true);
          return 3000;
        }
      } else {
        phase = "typing";
        i = 0;
        setShowNewComment(false);
        setIsTyping(true);
        setTypingText("");
        return 60;
      }
    };

    let timeoutId: NodeJS.Timeout;
    const runLoop = () => {
      const delay = animate();
      timeoutId = setTimeout(runLoop, delay);
    };

    runLoop();

    return () => clearTimeout(timeoutId);
  }, []);

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 overflow-hidden min-h-[380px] flex flex-col">
      {}
      <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between -mx-6 -mt-6">
        <div className="flex items-center gap-2">
          <X className="h-4 w-4 text-gray-400 cursor-pointer" />
          <div>
            <div className="text-xs font-medium text-gray-800">
              Episode_24_Final.mp4
            </div>
            <div className="text-[9px] text-gray-400">
              Video Review • Synced to Kanban
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[9px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
            Linked to Card #142
          </span>
        </div>
      </div>

      <div className="flex flex-1 -mx-6 -mb-6">
        {}
        <div className="flex-[2] bg-gray-50 flex flex-col">
          <div className="flex-1 flex items-center justify-center min-h-[200px] relative overflow-hidden">
            {}
            <div className="w-full h-full bg-gray-100 flex items-center justify-center relative border-r border-gray-200">
              {}
              <div className="text-center z-10">
                <div className="w-14 h-14 bg-white shadow-md rounded-full flex items-center justify-center mx-auto border border-gray-200">
                  <Play className="h-6 w-6 text-blue-500 ml-0.5" />
                </div>
                <p className="text-[10px] text-gray-400 mt-2">Video Preview</p>
              </div>

              {}
              {showNewComment && (
                <div className="absolute top-3 right-3 bg-amber-400 text-gray-900 text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm animate-in fade-in zoom-in duration-300">
                  0:12
                </div>
              )}
            </div>
          </div>

          {}
          <div className="px-3 py-2 bg-white border-t border-gray-200">
            <div className="flex items-center gap-2 text-[10px] text-gray-400">
              <span>0:00</span>
              <div className="flex-1 h-1 bg-gray-200 rounded-full relative">
                {}
                <div className="w-[40%] h-full bg-blue-500 rounded-full" />
                {}
                <div className="absolute left-[40%] w-2.5 h-2.5 bg-blue-500 rounded-full -top-[3px] border-2 border-white shadow-sm" />
                {}
                {showNewComment && (
                  <div className="absolute left-[45%] w-2 h-2 bg-amber-400 rounded-full -top-0.5 border border-white shadow-sm animate-in fade-in duration-300" />
                )}
              </div>
              <span>0:28</span>
            </div>
          </div>
        </div>

        {}
        <div className="flex-1 bg-gray-100 flex flex-col border-l border-gray-200">
          <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-800">
              Comments
            </span>
            <span className="text-[9px] text-blue-600">
              {showNewComment ? "2" : "1"} total
            </span>
          </div>

          {}
          <div className="p-2 flex-1 space-y-2 overflow-y-auto">
            {}
            <div className="bg-white border border-gray-200 rounded-lg p-2 shadow-sm">
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center text-[8px] font-bold text-white">
                  S
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-medium text-gray-800">
                    Sarah
                  </div>
                  <div className="text-[8px] text-gray-400">@ 0:04</div>
                </div>
              </div>
              <p className="text-[10px] text-gray-600">
                Love the intro animation!
              </p>
            </div>

            {}
            {showNewComment && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 shadow-sm animate-in slide-in-from-bottom fade-in duration-500">
                <div className="flex items-center gap-1.5 mb-1">
                  <div className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center text-[8px] font-bold text-white">
                    Y
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-medium text-gray-800">
                      You
                    </div>
                    <div className="text-[8px] text-amber-600 font-medium">
                      @ 0:12
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-gray-700">{fullText}</p>
              </div>
            )}
          </div>

          {}
          <div className="px-2 py-2 border-t border-gray-200 bg-white">
            <div className="flex items-center gap-1.5 bg-gray-50 rounded-lg px-2 py-1.5 border border-gray-200">
              <MessageSquare className="h-3 w-3 text-gray-400" />
              <div className="flex-1 min-w-0">
                {isTyping ? (
                  <span className="text-[10px] text-gray-800">
                    {typingText}
                    <span className="animate-pulse text-blue-500">|</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-gray-400">
                    Add comment...
                  </span>
                )}
              </div>
              {isTyping && typingText.length > 0 && (
                <Send className="h-3 w-3 text-blue-500" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DocumentDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-blue-100 rounded-lg flex items-center justify-center">
            <FileText className="h-4 w-4 text-blue-600" />
          </div>
          <span className="font-semibold text-gray-800">Script Editor</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex -space-x-1.5">
            <div className="h-6 w-6 rounded-full bg-green-100 border-2 border-white" />
            <div className="h-6 w-6 rounded-full bg-blue-100 border-2 border-white" />
          </div>
          <span className="text-[10px] text-gray-500">2 editing</span>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-4 font-mono text-sm">
        {}
        <div className="space-y-3">
          <div className="text-lg font-bold text-gray-800">
            Episode 24: The Future of AI
          </div>
          <div className="h-px bg-gray-200" />

          <div className="space-y-2 text-gray-700">
            <div className="flex items-start gap-2">
              <span className="text-[10px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded font-semibold">
                INTRO
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              Hey everyone, welcome back to the channel! Today we're diving into
              something that's been
              <span className="bg-yellow-100 px-0.5">
                completely changing the game
              </span>
              ...
            </p>

            <div className="flex items-start gap-2 mt-3">
              <span className="text-[10px] bg-green-100 text-green-600 px-1.5 py-0.5 rounded font-semibold">
                HOOK
              </span>
            </div>
            <p className="text-xs leading-relaxed text-gray-600">
              What if I told you that by the end of this video
              <span className="inline-block w-0.5 h-3.5 bg-blue-500 ml-0.5 animate-cursor-blink" />
            </p>
          </div>
        </div>

        {}
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-gray-200">
          <div className="flex items-center gap-1 text-gray-400">
            <span className="text-[10px] font-bold px-1.5 py-0.5 bg-gray-100 rounded">
              B
            </span>
            <span className="text-[10px] italic px-1.5 py-0.5 bg-gray-100 rounded">
              I
            </span>
            <span className="text-[10px] underline px-1.5 py-0.5 bg-gray-100 rounded">
              U
            </span>
          </div>
          <span className="text-[10px] text-gray-400">|</span>
          <span className="text-[10px] text-gray-400">
            Lists, headers, and more...
          </span>
        </div>
      </div>
    </div>
  );
}

export function ChatDemo() {
  const messages = [
    {
      user: "Sarah",
      avatar: "S",
      color: "bg-pink-100 text-pink-600",
      message: "Just uploaded the new intro! Check it out 🎬",
      time: "2m ago",
    },
    {
      user: "Marcus",
      avatar: "M",
      color: "bg-blue-100 text-blue-600",
      message: "Looks great! Can we make the logo bigger?",
      time: "1m ago",
    },
    {
      user: "You",
      avatar: "Y",
      color: "bg-green-100 text-green-600",
      message: "On it! Will update in 10 mins",
      time: "Just now",
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-indigo-100 rounded-lg flex items-center justify-center">
            <MessageSquare className="h-4 w-4 text-indigo-600" />
          </div>
          <div>
            <span className="font-semibold text-gray-800"># team-general</span>
            <div className="flex items-center gap-1 text-[10px] text-gray-500">
              <span className="h-1.5 w-1.5 bg-green-500 rounded-full" />
              <span>12 online</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Hash className="h-4 w-4 text-gray-400" />
          <Users className="h-4 w-4 text-gray-400" />
        </div>
      </div>

      {}
      <div className="flex gap-4 flex-1">
        <div className="flex flex-col gap-1 text-[10px] text-gray-500 w-24">
          {}
          <div className="font-semibold text-gray-700 mb-1">Channels</div>
          <div className="flex items-center gap-1 text-indigo-600 font-medium bg-indigo-50 px-2 py-1 rounded">
            <Hash className="h-3 w-3" />
            general
          </div>
          <div className="flex items-center gap-1 px-2 py-1 hover:bg-gray-50 rounded">
            <Hash className="h-3 w-3" />
            creative
          </div>
          <div className="flex items-center gap-1 px-2 py-1 hover:bg-gray-50 rounded">
            <Hash className="h-3 w-3" />
            uploads
          </div>

          {}
          <div className="font-semibold text-gray-700 mt-3 mb-1">
            Direct Messages
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 rounded">
            <div className="relative">
              <div className="h-4 w-4 rounded-full bg-pink-100 flex items-center justify-center text-[8px] font-bold text-pink-600">
                S
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 h-2 w-2 bg-green-500 rounded-full border border-white" />
            </div>
            <span>Sarah</span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 rounded">
            <div className="relative">
              <div className="h-4 w-4 rounded-full bg-blue-100 flex items-center justify-center text-[8px] font-bold text-blue-600">
                M
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 h-2 w-2 bg-green-500 rounded-full border border-white" />
            </div>
            <span>Marcus</span>
          </div>
        </div>

        {}
        <div className="flex-1 flex flex-col justify-evenly">
          {messages.map((msg, i) => (
            <div
              key={i}
              className="flex gap-2 animate-message-slide"
              style={{ animationDelay: `${i * 0.2}s` }}
            >
              <div
                className={`h-7 w-7 rounded-full ${msg.color} flex items-center justify-center text-xs font-bold flex-shrink-0`}
              >
                {msg.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-800">
                    {msg.user}
                  </span>
                  <span className="text-[10px] text-gray-400">{msg.time}</span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">{msg.message}</p>
              </div>
            </div>
          ))}

          {}
          <div className="flex items-center gap-2 pt-2">
            <div className="flex gap-1">
              <div className="h-1.5 w-1.5 bg-gray-400 rounded-full animate-typing-dot" />
              <div
                className="h-1.5 w-1.5 bg-gray-400 rounded-full animate-typing-dot"
                style={{ animationDelay: "0.2s" }}
              />
              <div
                className="h-1.5 w-1.5 bg-gray-400 rounded-full animate-typing-dot"
                style={{ animationDelay: "0.4s" }}
              />
            </div>
            <span className="text-[10px] text-gray-400">
              Sarah is typing...
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CalendarDemo() {
  const weekDays = [
    { day: "SUN", date: 30 },
    { day: "MON", date: 1, isToday: true },
    { day: "TUE", date: 2 },
    { day: "WED", date: 3 },
    { day: "THU", date: 4 },
    { day: "FRI", date: 5 },
    { day: "SAT", date: 6 },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 overflow-hidden min-h-[380px] flex flex-col">
      {}
      <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between -mx-6 -mt-6">
        <div className="flex items-center gap-2">
          <button className="text-[10px] text-gray-600 bg-gray-100 px-2 py-1 rounded">
            Today
          </button>
          <div className="flex items-center gap-1 text-gray-400">
            <span className="cursor-pointer">‹</span>
            <span className="cursor-pointer">›</span>
          </div>
          <span className="text-sm font-semibold text-gray-800">
            December 2025
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button className="text-[9px] text-gray-600 bg-gray-100 px-2 py-1 rounded flex items-center gap-1">
            <svg
              className="h-3 w-3"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Connect Google
          </button>
          <button className="text-[9px] text-white bg-blue-500 px-2 py-1 rounded">
            + Create Event
          </button>
        </div>
      </div>

      <div className="flex flex-1 -mx-6 -mb-6">
        {}
        <div className="w-28 border-r border-gray-100 p-3">
          {}
          <div className="text-[9px] mb-2">
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-gray-700">December 2025</span>
              <div className="flex gap-0.5 text-gray-400">
                <span className="cursor-pointer">‹</span>
                <span className="cursor-pointer">›</span>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-[7px] text-gray-400 mb-0.5">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <div key={i} className="text-center">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-[7px]">
              {[...Array(31)].map((_, i) => (
                <div
                  key={i}
                  className={`text-center py-0.5 rounded ${i === 0 ? "bg-blue-500 text-white" : "text-gray-600 hover:bg-gray-100"}`}
                >
                  {i + 1}
                </div>
              ))}
            </div>
          </div>

          {}
          <div className="text-[9px] mt-3">
            <div className="font-medium text-gray-700 mb-1.5">My Calendars</div>
            <div className="space-y-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-2.5 h-2.5 rounded text-blue-500"
                />
                <span className="w-2 h-2 bg-blue-500 rounded-sm" />
                <span className="text-gray-600">Projects</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-2.5 h-2.5 rounded text-green-500"
                />
                <span className="w-2 h-2 bg-green-500 rounded-sm" />
                <span className="text-gray-600">Meetings</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-2.5 h-2.5 rounded text-purple-500"
                />
                <span className="w-2 h-2 bg-purple-500 rounded-sm" />
                <span className="text-gray-600">Events</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-2.5 h-2.5 rounded text-amber-500"
                />
                <span className="w-2 h-2 bg-amber-500 rounded-sm" />
                <span className="text-gray-600">Expenses</span>
              </label>
            </div>
          </div>
        </div>

        {}
        <div className="flex-1 flex flex-col min-h-0">
          {}
          <div className="flex border-b border-gray-100">
            {}
            <div className="w-8" />
            {}
            <div className="flex-1 grid grid-cols-7">
              {weekDays.map((d, i) => (
                <div
                  key={i}
                  className="text-center py-2 border-l border-gray-100"
                >
                  <div className="text-[8px] text-gray-400">{d.day}</div>
                  <div
                    className={`text-sm font-medium ${d.isToday ? "w-6 h-6 bg-blue-500 text-white rounded-full mx-auto flex items-center justify-center" : "text-gray-700"}`}
                  >
                    {d.date}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {}
          <div className="flex flex-1">
            {}
            <div className="w-8 text-[7px] text-gray-400">
              <div className="h-8 flex items-start justify-end pr-1">9 AM</div>
              <div className="h-8 flex items-start justify-end pr-1">10 AM</div>
              <div className="h-8 flex items-start justify-end pr-1">11 AM</div>
              <div className="h-8 flex items-start justify-end pr-1">12 PM</div>
              <div className="h-8 flex items-start justify-end pr-1">1 PM</div>
              <div className="h-8 flex items-start justify-end pr-1">2 PM</div>
            </div>

            {}
            <div className="flex-1 grid grid-cols-7">
              {weekDays.map((_, i) => (
                <div key={i} className="border-l border-gray-100 relative">
                  {}
                  {i === 1 && (
                    <div className="absolute top-2 left-0.5 right-0.5 bg-green-100 border-l-2 border-green-500 rounded-r text-[7px] p-0.5 text-green-700">
                      Publish Video
                    </div>
                  )}
                  {i === 3 && (
                    <div className="absolute top-10 left-0.5 right-0.5 bg-blue-100 border-l-2 border-blue-500 rounded-r text-[7px] p-0.5 text-blue-700">
                      Content Review
                    </div>
                  )}
                  {i === 4 && (
                    <div className="absolute top-4 left-0.5 right-0.5 bg-amber-100 border-l-2 border-amber-500 rounded-r text-[7px] p-0.5 text-amber-700">
                      Expense Due
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-cyan-100 rounded-lg flex items-center justify-center">
            <BarChart3 className="h-4 w-4 text-cyan-600" />
          </div>
          <span className="font-semibold text-gray-800">
            Analytics Overview
          </span>
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className="px-2 py-1 bg-gray-100 rounded text-gray-600">
            YouTube
          </span>
          <span className="px-2 py-1 bg-gray-100 rounded text-gray-600">
            TikTok
          </span>
          <span className="px-2 py-1 bg-blue-100 rounded text-blue-600 font-medium">
            All
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="text-center p-2 bg-gray-50 rounded-lg">
          <Eye className="h-4 w-4 text-gray-400 mx-auto mb-1" />
          <div className="text-lg font-bold text-gray-800 animate-number-count">
            2.4M
          </div>
          <div className="text-[10px] text-gray-500">Views</div>
        </div>
        <div className="text-center p-2 bg-gray-50 rounded-lg">
          <Users className="h-4 w-4 text-gray-400 mx-auto mb-1" />
          <div
            className="text-lg font-bold text-gray-800 animate-number-count"
            style={{ animationDelay: "0.1s" }}
          >
            156K
          </div>
          <div className="text-[10px] text-gray-500">Subscribers</div>
        </div>
        <div className="text-center p-2 bg-gray-50 rounded-lg">
          <TrendingUp className="h-4 w-4 text-green-500 mx-auto mb-1" />
          <div
            className="text-lg font-bold text-green-600 animate-number-count"
            style={{ animationDelay: "0.2s" }}
          >
            +24%
          </div>
          <div className="text-[10px] text-gray-500">Growth</div>
        </div>
      </div>

      {}
      <div className="h-24 bg-gradient-to-t from-blue-50 to-transparent rounded-lg relative overflow-hidden mb-3">
        <svg
          className="w-full h-full"
          viewBox="0 0 300 80"
          preserveAspectRatio="none"
        >
          <path
            d="M0,60 Q30,55 60,50 T120,40 T180,45 T240,25 T300,30"
            fill="none"
            stroke="rgb(59, 130, 246)"
            strokeWidth="2"
            className="animate-data-refresh"
          />
          <path
            d="M0,60 Q30,55 60,50 T120,40 T180,45 T240,25 T300,30 L300,80 L0,80 Z"
            fill="rgba(59, 130, 246, 0.1)"
          />
        </svg>
      </div>

      {}
      <div className="flex items-center justify-between text-[10px] pt-2 border-t border-gray-100">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1">
            <div className="h-2 w-2 bg-red-500 rounded-full" />
            <span className="text-gray-600">YouTube: 65%</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2 w-2 bg-black rounded-full" />
            <span className="text-gray-600">TikTok: 35%</span>
          </div>
        </div>
        <button className="text-blue-600 font-medium">View details →</button>
      </div>
    </div>
  );
}

export function AIToolsDemo() {
  return (
    <div className="bg-white rounded-xl shadow-lg p-6 max-w-2xl w-full border border-gray-100 min-h-[380px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-violet-100 rounded-lg flex items-center justify-center">
            <Bot className="h-4 w-4 text-violet-600" />
          </div>
          <div>
            <span className="font-semibold text-gray-800">AI Assistant</span>
            <div className="text-[10px] text-amber-600 flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Coming Soon
            </div>
          </div>
        </div>
        <div className="px-2 py-1 bg-violet-100 text-violet-700 text-[10px] rounded-full font-medium">
          Beta Preview
        </div>
      </div>

      <div className="space-y-3">
        {}
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="text-xs text-gray-500 mb-2">Try asking:</div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg border border-gray-200">
              <Sparkles className="h-4 w-4 text-violet-500" />
              "Generate 10 video title ideas for..."
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg border border-gray-200">
              <Sparkles className="h-4 w-4 text-violet-500" />
              "Write a script hook about..."
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-700 bg-white px-3 py-2 rounded-lg border border-gray-200">
              <Sparkles className="h-4 w-4 text-violet-500" />
              "Summarize feedback from..."
            </div>
          </div>
        </div>

        {}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 bg-violet-50 rounded-lg text-center">
            <div className="text-[10px] font-medium text-violet-700">
              Custom Prompts
            </div>
          </div>
          <div className="p-2 bg-violet-50 rounded-lg text-center">
            <div className="text-[10px] font-medium text-violet-700">
              Team Shared
            </div>
          </div>
          <div className="p-2 bg-violet-50 rounded-lg text-center">
            <div className="text-[10px] font-medium text-violet-700">
              Workflow Integration
            </div>
          </div>
          <div className="p-2 bg-violet-50 rounded-lg text-center">
            <div className="text-[10px] font-medium text-violet-700">
              Context Aware
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { AnimatedKanbanDemo as BoardDemo } from "@/components/auth/animated-kanban-demo";
