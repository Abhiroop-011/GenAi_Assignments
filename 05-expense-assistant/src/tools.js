import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { expenses, monthlyBudget } from "./data.js";

const amount = z.number().finite().nonnegative();
const cents = value => Math.round(value * 100);
export function createExpenseService(data = expenses, budget = monthlyBudget) {
  const totalCents = () => data.reduce((sum, expense) => sum + cents(expense.amount), 0);
  const total = () => ({ currency: "INR", total: totalCents() / 100 });
  const category = value => {
    const name = value.trim().toLowerCase();
    const matches = data.filter(expense => expense.category.toLowerCase() === name);
    return matches.length ? { found: true, category: name, currency: "INR", total: matches.reduce((sum, expense) => sum + cents(expense.amount), 0) / 100 }
      : { found: false, category: name, message: "No expenses are recorded for this category." };
  };
  const breakdown = () => {
    const grouped = {};
    for (const expense of data) grouped[expense.category] = (grouped[expense.category] ?? 0) + cents(expense.amount);
    const categories = Object.entries(grouped).map(([category, value]) => ({ category, total: value / 100 })).sort((a, b) => b.total - a.total);
    return { currency: "INR", categories, highestCategories: categories.filter(item => item.total === categories[0]?.total).map(item => item.category), total: totalCents() / 100 };
  };
  const status = proposedAmount => {
    if (proposedAmount !== undefined) amount.parse(proposedAmount);
    const remaining = cents(budget) - totalCents();
    const result = { currency: "INR", budget, total: totalCents() / 100, remaining: remaining / 100, overBudget: remaining < 0 };
    if (proposedAmount !== undefined) Object.assign(result, {
      proposedAmount, remainingAfterPurchase: (remaining - cents(proposedAmount)) / 100,
      exceedsBudgetBy: Math.max(0, cents(proposedAmount) - remaining) / 100,
      withinBudget: cents(proposedAmount) <= remaining,
    });
    return result;
  };
  return { total, category, breakdown, status };
}

export function createExpenseTools(service = createExpenseService()) {
  return [
    tool(async () => service.total(), { name: "get_total_expenses", description: "Get total expenditure for the simulated month in INR.", schema: z.object({}) }),
    tool(async ({ category }) => service.category(category), { name: "get_category_expenses", description: "Get spending on one category: food, travel, shopping, entertainment, utilities, or an unknown category.", schema: z.object({ category: z.string().trim().min(1).describe("Expense category") }) }),
    tool(async () => service.breakdown(), { name: "get_expense_breakdown", description: "Get spending grouped and sorted by category, including the highest category, for comparisons and savings suggestions.", schema: z.object({}) }),
    tool(async ({ proposedAmount }) => service.status(proposedAmount), { name: "get_budget_status", description: "Get monthly budget, spending, remaining balance, and whether an optional proposed purchase fits. Always pass proposedAmount for a purchase question so JavaScript calculates the exact overage.", schema: z.object({ proposedAmount: amount.optional().describe("Optional proposed purchase amount in INR") }) }),
  ];
}
export const tools = createExpenseTools();
