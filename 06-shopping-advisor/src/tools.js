import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { products } from "./data.js";

const nameSchema = z.string().trim().min(1);
const budgetSchema = z.number().finite().nonnegative();
const filterSchema = z.object({ category: nameSchema, maxPrice: budgetSchema.optional(), minRamGB: z.number().finite().positive().optional() });
const bundleSchema = z.object({ items: z.array(z.object({ productName: nameSchema, quantity: z.number().int().positive() })).min(1), maxPrice: budgetSchema.optional() });
const normalize = value => value.trim().toLowerCase().replace(/\s+/g, " ");

export function searchProduct(productName, data = products) {
  const query = normalize(productName);
  const exact = data.find(item => normalize(item.name) === query);
  const matches = exact ? [exact] : data.filter(item => normalize(item.name).includes(query));
  if (matches.length === 1) return { found: true, currency: "INR", product: { ...matches[0] } };
  return { found: false, reason: matches.length ? "ambiguous" : "not_found", matches: matches.map(item => item.name) };
}

export function filterProducts(input, data = products) {
  const { category, maxPrice, minRamGB } = filterSchema.parse(input);
  const normalized = normalize(category);
  const key = { laptops: "laptop", accessory: "accessories" }[normalized] ?? normalized;
  return { currency: "INR", products: data.filter(item => item.category === key && (maxPrice === undefined || item.price <= maxPrice) && (minRamGB === undefined || Number.parseFloat(item.ram) >= minRamGB)).map(item => ({ ...item })) };
}

export function checkStock(productName, data = products) {
  const result = searchProduct(productName, data);
  if (!result.found) return result;
  return { found: true, productName: result.product.name, stock: result.product.stock, available: result.product.stock > 0 };
}

export function calculateBundle(input, data = products) {
  const { items, maxPrice } = bundleSchema.parse(input);
  const grouped = new Map();
  for (const item of items) {
    const result = searchProduct(item.productName, data);
    if (!result.found) return { found: false, productName: item.productName, reason: result.reason, matches: result.matches };
    const product = result.product;
    const quantity = (grouped.get(product.id)?.quantity ?? 0) + item.quantity;
    grouped.set(product.id, { ...product, quantity, subtotal: product.price * quantity, available: product.stock >= quantity });
  }
  const selected = [...grouped.values()];
  const total = selected.reduce((sum, item) => sum + item.subtotal, 0);
  const result = { found: true, currency: "INR", items: selected, total, available: selected.every(item => item.available) };
  if (maxPrice !== undefined) Object.assign(result, { budget: maxPrice, withinBudget: total <= maxPrice, remaining: maxPrice - total });
  return result;
}

export const customTools = [
  tool(async ({ productName }) => searchProduct(productName), { name: "search_product", description: "Look up a product in the internal fictional store catalogue. Returns price in INR, RAM if recorded, and stock. Unknown or ambiguous names are explicit.", schema: z.object({ productName: nameSchema }) }),
  tool(async input => filterProducts(input), { name: "filter_products", description: "Find internal store products by category (laptop or accessories), inclusive maximum price in INR, and optional minimum RAM in GB. Results include out-of-stock products with their stock values.", schema: filterSchema }),
  tool(async ({ productName }) => checkStock(productName), { name: "check_stock", description: "Check internal stock and availability for a product.", schema: z.object({ productName: nameSchema }) }),
  tool(async input => calculateBundle(input), { name: "calculate_bundle", description: "Calculate the total of selected products and quantities in JavaScript, check combined stock, and optionally compare with an INR budget. Use for bundles; never calculate exact bundle totals yourself.", schema: bundleSchema }),
];
