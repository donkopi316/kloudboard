"use client";

interface EconomySummaryCardsProps {
  totalIncome: number;
  totalExpenses: number;
  payoutExpenses: number;
  netProfit: number;
  formatCurrency: (amount: number) => string;
}

export function EconomySummaryCards({
  totalIncome,
  totalExpenses,
  payoutExpenses,
  netProfit,
  formatCurrency,
}: EconomySummaryCardsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
      <div>
        <p className="text-sm font-medium text-muted-foreground">Total Income</p>
        <p className="text-3xl font-semibold text-foreground mt-1">{formatCurrency(totalIncome)}</p>
      </div>
      
      <div>
        <p className="text-sm font-medium text-muted-foreground">Total Expenses</p>
        <p className="text-3xl font-semibold text-foreground mt-1">{formatCurrency(totalExpenses)}</p>
      </div>
      
      <div>
        <p className="text-sm font-medium text-muted-foreground">Member Payouts</p>
        <p className="text-3xl font-semibold text-foreground mt-1">{formatCurrency(payoutExpenses)}</p>
      </div>
      
      <div>
        <p className="text-sm font-medium text-muted-foreground">Net Profit</p>
        <p className={`text-3xl font-semibold mt-1 ${netProfit >= 0 ? 'text-foreground' : 'text-destructive'}`}>
          {formatCurrency(netProfit)}
        </p>
      </div>
    </div>
  );
}
