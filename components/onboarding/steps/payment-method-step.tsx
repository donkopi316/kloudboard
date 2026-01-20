

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_METHOD_OPTIONS, PAYMENT_APP_OPTIONS } from "../config";
import { getIcon } from "../utils";

interface PaymentMethodStepProps {
  paymentMethod: string;
  selectedPaymentApps: string[];
  automationDescription: string;
  onPaymentMethodChange: (method: string) => void;
  onTogglePaymentApp: (appId: string) => void;
  onAutomationDescriptionChange: (text: string) => void;
}

export function PaymentMethodStep({
  paymentMethod,
  selectedPaymentApps,
  automationDescription,
  onPaymentMethodChange,
  onTogglePaymentApp,
  onAutomationDescriptionChange,
}: PaymentMethodStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          How are you currently sending payments to team members?
        </h3>
        <p className="text-base text-gray-600">
          Help us understand your payment workflow
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const isSelected = paymentMethod === option.id;
          return (
            <button
              key={option.id}
              onClick={() => onPaymentMethodChange(option.id)}
              type="button"
              className={`
                h-auto p-4 rounded-lg text-left transition-all
                ${
                  isSelected
                    ? "bg-[#2463EB] border-0 text-white"
                    : "bg-white border border-gray-200 hover:border-gray-300 text-gray-900"
                }
              `}
            >
              <span className="text-base font-semibold">{option.name}</span>
            </button>
          );
        })}
      </div>

      {paymentMethod === "manual" && (
        <div className="space-y-3 mt-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Which payment apps do you use?
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {PAYMENT_APP_OPTIONS.map((app) => {
              const isSelected = selectedPaymentApps.includes(app.id);
              const icon = app.iconName ? getIcon(app.iconName, app.customIcon) : null;
              
              return (
                <button
                  key={app.id}
                  onClick={() => onTogglePaymentApp(app.id)}
                  type="button"
                  className={`
                    h-auto p-4 rounded-lg text-left transition-all flex items-center gap-2
                    ${
                      isSelected
                        ? "bg-[#2463EB] border-0 text-white"
                        : "bg-white border border-gray-200 hover:border-gray-300 text-gray-900"
                    }
                  `}
                >
                  {icon && (
                    <svg
                      role="img"
                      viewBox="0 0 24 24"
                      className="h-4 w-4 shrink-0"
                      fill="currentColor"
                    >
                      <path d={icon.path} />
                    </svg>
                  )}
                  {!icon && (
                    <svg
                      className="h-4 w-4 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <line x1="2" y1="10" x2="22" y2="10" />
                    </svg>
                  )}
                  <span className="text-base font-semibold truncate">{app.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {paymentMethod === "automated" && (
        <div className="space-y-2 mt-4">
          <Label htmlFor="automation-description" className="text-sm font-medium">
            How do you currently handle automated payments?{" "}
            <span className="text-muted-foreground">(Optional)</span>
          </Label>
          <Textarea
            id="automation-description"
            placeholder="e.g., Using Gusto for payroll, custom API integration, etc."
            value={automationDescription}
            onChange={(e) => onAutomationDescriptionChange(e.target.value)}
            className="min-h-[80px]"
          />
        </div>
      )}
    </div>
  );
}
