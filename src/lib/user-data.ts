/** "Export my data": every record of one user. Stored broker keys are never exported. */

import { prisma } from "./prisma";

type Finder = { findMany: (args: { where: { userId: string } }) => Promise<unknown[]> };

export async function exportUserData(userId: string) {
  const tables: Record<string, Finder> = {
    financialAccounts: prisma.financialAccount,
    portfolioHoldings: prisma.portfolioHolding,
    transactions: prisma.transaction,
    dividends: prisma.dividend,
    goals: prisma.financialGoal,
    budgetCategories: prisma.budgetCategory,
    budgetItems: prisma.budgetItem,
    cashFlowItems: prisma.cashFlowItem,
    scenarios: prisma.scenario,
    monteCarloSimulations: prisma.monteCarloSimulation,
    pensions: prisma.pensionTracking,
    germanPensions: prisma.germanPension,
    ukPensions: prisma.uKPension,
    gapAnalyses: prisma.pensionGapAnalysis,
    retirementDestinations: prisma.retirementDestination,
    healthcareExpenses: prisma.healthcareExpense,
    estatePlans: prisma.estatePlan,
    estateBeneficiaries: prisma.estateBeneficiary,
    properties: prisma.property,
    mortgages: prisma.mortgage,
    aiConversations: prisma.aIConversation,
    aiInsights: prisma.aIInsight,
    advisorSettings: prisma.advisorSettings,
    currencyPreference: prisma.currencyPreference,
  };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), user };
  for (const [name, table] of Object.entries(tables)) {
    data[name] = await table.findMany({ where: { userId } });
  }
  const germanIds = (data.germanPensions as Array<{ id: string }>).map((p) => p.id);
  data.germanPensionContributions = await prisma.germanPensionContribution.findMany({
    where: { germanPensionId: { in: germanIds } },
  });
  const conversationIds = (data.aiConversations as Array<{ id: string }>).map((c) => c.id);
  data.aiMessages = await prisma.aIMessage.findMany({ where: { conversationId: { in: conversationIds } } });
  const goalIds = (data.goals as Array<{ id: string }>).map((g) => g.id);
  data.goalMilestones = await prisma.goalMilestone.findMany({ where: { goalId: { in: goalIds } } });
  return data;
}
