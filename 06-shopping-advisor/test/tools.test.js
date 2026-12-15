import assert from "node:assert/strict";
import { test } from "node:test";
import { searchProduct, filterProducts, checkStock, calculateBundle, customTools } from "../src/tools.js";
import { toolData } from "../src/runtime.js";

test("looks up known, unknown, normalized and ambiguous product names", () => {
  assert.equal(searchProduct(" macbook AIR ").product.price, 90000);
  assert.equal(searchProduct("unknown").found, false);
  assert.equal(searchProduct("book").reason, "ambiguous");
  assert.equal(checkStock("Dell Inspiron").available, false);
  assert.equal(checkStock("Dell Inspiron").stock, 0);
  assert.equal(checkStock("ASUS Vivobook").available, true);
});

test("filters inclusive price and RAM limits while retaining stock information", () => {
  assert.deepEqual(filterProducts({ category: "Laptops", maxPrice: 60000 }).products.map(item => item.id), [1, 2, 4]);
  assert.deepEqual(filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 }).products.map(item => item.id), [2, 4]);
  assert.equal(filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 }).products[1].stock, 0);
  assert.equal(filterProducts({ category: "laptop", minRamGB: 32 }).products.length, 0);
  assert.equal(filterProducts({ category: "accessories", minRamGB: 1 }).products.length, 0);
  assert.equal(filterProducts({ category: "accessories", maxPrice: 0 }).products.length, 0);
  for (const maxPrice of [-1, NaN, Infinity]) assert.throws(() => filterProducts({ category: "laptop", maxPrice }));
});

test("calculates bundles, budget boundaries and aggregate stock deterministically", () => {
  const bundle = calculateBundle({ items: [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 1 }, { productName: "Mechanical Keyboard", quantity: 1 }], maxPrice: 60000 });
  assert.equal(bundle.total, 60000);
  assert.equal(bundle.withinBudget, true);
  assert.equal(bundle.available, true);
  assert.equal(calculateBundle({ items: [{ productName: "Dell Inspiron", quantity: 1 }] }).available, false);
  assert.equal(calculateBundle({ items: [{ productName: "unknown", quantity: 1 }] }).found, false);
  const duplicate = calculateBundle({ items: [{ productName: "ASUS Vivobook", quantity: 3 }, { productName: "ASUS Vivobook", quantity: 3 }] });
  assert.equal(duplicate.items[0].quantity, 6);
  assert.equal(duplicate.available, false);
  assert.throws(() => calculateBundle({ items: [{ productName: "ASUS Vivobook", quantity: 0 }] }));
});

test("custom tool schemas reject invalid arguments and return catalogue data", async () => {
  const byName = Object.fromEntries(customTools.map(item => [item.name, item]));
  assert.equal(toolData(await byName.search_product.invoke({ productName: "MacBook Air" })).product.price, 90000);
  assert.equal(toolData(await byName.check_stock.invoke({ productName: "Dell Inspiron" })).available, false);
  assert.equal(toolData(await byName.filter_products.invoke({ category: "laptop", maxPrice: 60000 })).products.length, 3);
  assert.equal(toolData(await byName.calculate_bundle.invoke({ items: [{ productName: "Logitech Mouse", quantity: 2 }] })).total, 3000);
  await assert.rejects(byName.filter_products.invoke({ category: "laptop", maxPrice: "60000" }));
  await assert.rejects(byName.filter_products.invoke({ category: "laptop", minRamGB: 0 }));
  await assert.rejects(byName.search_product.invoke({ productName: " " }));
});
