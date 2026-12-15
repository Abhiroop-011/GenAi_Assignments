import assert from "node:assert/strict";
import { test } from "node:test";
import { createExpenseService, tools } from "../src/tools.js";
import { expenses } from "../src/data.js";
import { toolData } from "../src/runtime.js";

test("calculates all reference amounts and highest category", () => {
  const service = createExpenseService();
  assert.equal(service.total().total, 13500);
  const expected = { food: 2200, travel: 1800, shopping: 5500, entertainment: 2200, utilities: 1800 };
  for (const [category, value] of Object.entries(expected)) assert.equal(service.category(" " + category.toUpperCase() + " ").total, value);
  assert.deepEqual(service.breakdown().highestCategories, ["shopping"]);
  assert.equal(service.status().remaining, 6500);
  assert.equal(service.category("rent").found, false);
});

test("calculates purchase overage and supports exact budget boundary", () => {
  const service = createExpenseService();
  assert.equal(service.status(8000).exceedsBudgetBy, 1500);
  assert.equal(service.status(8000).remainingAfterPurchase, -1500);
  assert.equal(service.status(6500).withinBudget, true);
  assert.equal(service.status(6500).remainingAfterPurchase, 0);
  for (const value of [-1, NaN, Infinity]) assert.throws(() => service.status(value));
});

test("handles empty data, decimal sums and an exceeded budget without mutation", () => {
  const before = JSON.stringify(expenses);
  createExpenseService().breakdown();
  assert.equal(JSON.stringify(expenses), before);
  assert.deepEqual(createExpenseService([]).breakdown().categories, []);
  assert.equal(createExpenseService([]).total().total, 0);
  assert.equal(createExpenseService([], 0).status().remaining, 0);
  const decimal = createExpenseService([{ category: "food", amount: 0.1 }, { category: "food", amount: 0.2 }], 0.2);
  assert.equal(decimal.total().total, 0.3);
  assert.equal(decimal.status().remaining, -0.1);
  assert.equal(decimal.status().overBudget, true);
});

test("all four tools execute and validate their schemas", async () => {
  const byName = Object.fromEntries(tools.map(item => [item.name, item]));
  assert.equal(toolData(await byName.get_total_expenses.invoke({})).total, 13500);
  assert.equal(toolData(await byName.get_category_expenses.invoke({ category: "food" })).total, 2200);
  assert.equal(toolData(await byName.get_expense_breakdown.invoke({})).categories.length, 5);
  assert.equal(toolData(await byName.get_budget_status.invoke({ proposedAmount: 8000 })).exceedsBudgetBy, 1500);
  await assert.rejects(byName.get_category_expenses.invoke({ category: 1 }));
  await assert.rejects(byName.get_budget_status.invoke({ proposedAmount: -1 }));
});
