export interface ForexPositionInput {
  accountBalance: number;
  riskPercent: number;
  stopLossPips: number;
  takeProfitPips: number;
  pipValuePerStandardLotUsd: number; // e.g., 10 for EUR/USD, ~6.5 for USD/JPY, 10 for XAU/USD (0.10 move = $10/lot)
}

export interface ForexPositionResult {
  riskAmount: number;
  standardLots: number;
  miniLots: number;
  microLots: number;
  units: number;
  actualPipValue: number;
  potentialProfit: number;
  riskRewardRatio: number;
}

export function calculateForexPosition(input: ForexPositionInput): ForexPositionResult {
  const balance = Math.max(0, input.accountBalance);
  const riskPct = Math.max(0, input.riskPercent);
  const slPips = Math.max(0.1, input.stopLossPips);
  const tpPips = Math.max(0, input.takeProfitPips);
  const pipValPerStd = Math.max(0.01, input.pipValuePerStandardLotUsd);

  const riskAmount = (balance * riskPct) / 100;
  const standardLots = riskAmount / (slPips * pipValPerStd);
  const miniLots = standardLots * 10;
  const microLots = standardLots * 100;
  const units = Math.round(standardLots * 100000);
  const actualPipValue = standardLots * pipValPerStd;
  const riskRewardRatio = slPips > 0 ? tpPips / slPips : 0;
  const potentialProfit = riskAmount * riskRewardRatio;

  return {
    riskAmount,
    standardLots,
    miniLots,
    microLots,
    units,
    actualPipValue,
    potentialProfit,
    riskRewardRatio,
  };
}

export interface LoanScheduleYear {
  year: number;
  principalPaid: number;
  interestPaid: number;
  endingBalance: number;
}

export interface LoanCalculationResult {
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
  principalPercentage: number;
  interestPercentage: number;
  yearlySchedule: LoanScheduleYear[];
}

export function calculateLoan(
  principal: number,
  annualRatePercent: number,
  termMonths: number
): LoanCalculationResult {
  const P = Math.max(0, principal);
  const n = Math.max(1, Math.round(termMonths));
  const r = Math.max(0, annualRatePercent) / 100 / 12;

  let monthlyPayment: number;
  if (r === 0) {
    monthlyPayment = P / n;
  } else {
    const factor = Math.pow(1 + r, n);
    monthlyPayment = (P * (r * factor)) / (factor - 1);
  }

  const totalPayment = monthlyPayment * n;
  const totalInterest = Math.max(0, totalPayment - P);
  const principalPercentage = totalPayment > 0 ? (P / totalPayment) * 100 : 100;
  const interestPercentage = totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0;

  const yearlySchedule: LoanScheduleYear[] = [];
  let balance = P;
  let yearPrincipal = 0;
  let yearInterest = 0;

  for (let month = 1; month <= n; month++) {
    const interestForMonth = balance * r;
    let principalForMonth = monthlyPayment - interestForMonth;
    if (principalForMonth > balance) {
      principalForMonth = balance;
    }
    balance = Math.max(0, balance - principalForMonth);
    yearPrincipal += principalForMonth;
    yearInterest += interestForMonth;

    if (month % 12 === 0 || month === n) {
      yearlySchedule.push({
        year: Math.ceil(month / 12),
        principalPaid: yearPrincipal,
        interestPaid: yearInterest,
        endingBalance: balance,
      });
      yearPrincipal = 0;
      yearInterest = 0;
    }
  }

  return {
    monthlyPayment,
    totalPayment,
    totalInterest,
    principalPercentage,
    interestPercentage,
    yearlySchedule,
  };
}

export interface CompoundYearPoint {
  year: number;
  totalContributions: number;
  totalInterest: number;
  balance: number;
}

export interface CompoundResult {
  finalBalance: number;
  totalContributions: number;
  totalInterest: number;
  contributionPct: number;
  interestPct: number;
  yearlyPoints: CompoundYearPoint[];
}

export function calculateCompoundInterest(
  initialDeposit: number,
  monthlyContribution: number,
  annualRatePercent: number,
  years: number,
  compoundingPerYear = 12
): CompoundResult {
  const start = Math.max(0, initialDeposit);
  const monthly = Math.max(0, monthlyContribution);
  const rate = Math.max(0, annualRatePercent) / 100;
  const totalYears = Math.max(1, Math.round(years));
  const freq = Math.max(1, compoundingPerYear);

  let balance = start;
  let totalContributions = start;
  const yearlyPoints: CompoundYearPoint[] = [];

  for (let y = 1; y <= totalYears; y++) {
    if (freq === 12) {
      const monthlyRate = rate / 12;
      for (let m = 0; m < 12; m++) {
        balance = (balance + monthly) * (1 + monthlyRate);
        totalContributions += monthly;
      }
    } else {
      // Simulate monthly deposits while compounding at specified frequency
      const monthsPerCompound = 12 / freq;
      let pendingInterestBase = 0;
      for (let m = 1; m <= 12; m++) {
        balance += monthly;
        totalContributions += monthly;
        pendingInterestBase += balance;
        if (m % monthsPerCompound === 0) {
          const avgBase = pendingInterestBase / monthsPerCompound;
          balance += avgBase * (rate / freq);
          pendingInterestBase = 0;
        }
      }
    }

    yearlyPoints.push({
      year: y,
      totalContributions,
      totalInterest: Math.max(0, balance - totalContributions),
      balance,
    });
  }

  const totalInterest = Math.max(0, balance - totalContributions);
  const contributionPct = balance > 0 ? (totalContributions / balance) * 100 : 100;
  const interestPct = balance > 0 ? (totalInterest / balance) * 100 : 0;

  return {
    finalBalance: balance,
    totalContributions,
    totalInterest,
    contributionPct,
    interestPct,
    yearlyPoints,
  };
}

export interface BusinessMarginResult {
  discountedPrice: number;
  taxAmount: number;
  finalCustomerPrice: number;
  grossProfit: number;
  marginPercent: number;
  markupPercent: number;
}

export function calculateBusinessMargin(
  costPrice: number,
  sellingPriceExclTax: number,
  discountPercent: number,
  vatPercent: number
): BusinessMarginResult {
  const cost = Math.max(0, costPrice);
  const sell = Math.max(0, sellingPriceExclTax);
  const disc = Math.min(100, Math.max(0, discountPercent));
  const vat = Math.max(0, vatPercent);

  const discountedPrice = sell * (1 - disc / 100);
  const taxAmount = discountedPrice * (vat / 100);
  const finalCustomerPrice = discountedPrice + taxAmount;
  const grossProfit = discountedPrice - cost;
  const marginPercent = discountedPrice > 0 ? (grossProfit / discountedPrice) * 100 : 0;
  const markupPercent = cost > 0 ? (grossProfit / cost) * 100 : 0;

  return {
    discountedPrice,
    taxAmount,
    finalCustomerPrice,
    grossProfit,
    marginPercent,
    markupPercent,
  };
}

export interface MobileMoneyFeeResult {
  feeAmount: number;
  taxOnFee: number;
  totalCharge: number;
  totalDeducted: number;
  netReceived: number;
  effectiveFeePct: number;
}

export function calculateTransferFee(
  amount: number,
  percentageFee: number,
  flatFee: number,
  exciseDutyOnFeePct = 0,
  senderAbsorbsFee = true
): MobileMoneyFeeResult {
  const amt = Math.max(0, amount);
  const pctFee = Math.max(0, percentageFee);
  const flat = Math.max(0, flatFee);
  const dutyPct = Math.max(0, exciseDutyOnFeePct);

  const feeAmount = amt * (pctFee / 100) + flat;
  const taxOnFee = feeAmount * (dutyPct / 100);
  const totalCharge = feeAmount + taxOnFee;
  const totalDeducted = senderAbsorbsFee ? amt + totalCharge : amt;
  const netReceived = senderAbsorbsFee ? amt : Math.max(0, amt - totalCharge);
  const effectiveFeePct = amt > 0 ? (totalCharge / amt) * 100 : 0;

  return {
    feeAmount,
    taxOnFee,
    totalCharge,
    totalDeducted,
    netReceived,
    effectiveFeePct,
  };
}

export function convertCurrencyValue(
  amount: number,
  fromUsdPerUnit: number,
  toUsdPerUnit: number
): number {
  if (fromUsdPerUnit <= 0 || toUsdPerUnit <= 0) return 0;
  const usdValue = amount * fromUsdPerUnit;
  return usdValue / toUsdPerUnit;
}
