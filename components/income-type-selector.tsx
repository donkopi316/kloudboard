"use client";

import { DollarSign, Users, TrendingUp, Sparkles } from "lucide-react";

interface IncomeTypeSelectorProps {
  onSelect: (type: 'ad_revenue' | 'sponsorship' | 'membership' | 'other') => void;
}

export function IncomeTypeSelector({ onSelect }: IncomeTypeSelectorProps) {
  const incomeTypes = [
    {
      type: 'ad_revenue' as const,
      icon: DollarSign,
      title: 'Ad Revenue',
      description: 'YouTube ads, display ads, etc.',
    },
    {
      type: 'sponsorship' as const,
      icon: Users,
      title: 'Sponsorship',
      description: 'Brand deals and partnerships',
    },
    {
      type: 'membership' as const,
      icon: TrendingUp,
      title: 'Membership',
      description: 'Patreon, channel memberships',
    },
    {
      type: 'other' as const,
      icon: Sparkles,
      title: 'Other Income',
      description: 'Affiliate, merchandise, etc.',
    },
  ];

  return (
    <div className="space-y-6 py-6 px-4">
      <div className="text-center space-y-2">
        <h3 className="text-2xl font-bold text-[#1A202C]">What type of income is this?</h3>
        <p className="text-sm text-[#6B7280]">
          Select the category that best describes your income
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {incomeTypes.map(({ type, icon: Icon, title, description }) => (
          <button
            key={type}
            onClick={() => onSelect(type)}
            className="group bg-white rounded-[5px] p-5 text-left transition-all duration-200 border border-[#E0E7ED] hover:bg-[#F9FAFB] hover:border-[#D1D5DB] active:bg-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <div className="bg-[#EFF6FF] h-12 w-12 rounded-[5px] flex items-center justify-center mb-3.5 transition-colors duration-200">
              <Icon className="h-6 w-6 text-[#2563EB]" />
            </div>
            <h4 className="text-base font-bold mb-1 text-[#1A202C]">{title}</h4>
            <p className="text-xs text-[#6B7280] leading-relaxed">{description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
