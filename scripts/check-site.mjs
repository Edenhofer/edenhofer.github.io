import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

process.chdir(process.argv[2] || "public");
const read = file => readFileSync(file, "utf8");
const files = new Set(readdirSync(".", { recursive: true }));
const courses = ["Appetizers", "Soups", "Mains", "Sides & Sauces", "Desserts", "Cakes & Loaves", "Christmas Baking"];
function checkCatalog(page, recipes) {
  const values = pattern => Array.from(page.matchAll(pattern), m => m[1].replaceAll("&amp;", "&"));
  assert.deepEqual(values(/data-course="([^"]+)"/g), courses, "Cookbook section order");
  assert.deepEqual(values(/name="course" value="([^"]+)"/g), courses, "Course filter order");
  const links = values(/href="(\/cooking\/[^/]+\/)" data-tags/g);
  assert(recipes.length > 0, "Empty cookbook");
  assert.deepEqual(links.sort(), recipes.sort(),
    "Each published recipe must appear exactly once in the catalog");
}

function checkRecipe(path, page) {
  assert(page.includes("<h1>"), path);
  const schema = page.match(/application\/ld\+json">(.*?)<\/script>/s);
  if (path === "/cooking/summer-rolls/") {
    assert(!schema && !page.includes("<h2>Instructions"));
    return;
  }
  assert(schema, path);
  const data = JSON.parse(schema[1]);
  assert(data.recipeIngredient.length && data.recipeInstructions.length, path);
  assert(!data.recipeInstructions.some(step => step.text.includes("Recipe source:")), path);
}
const recipes = [];
let cookbook;
for (const file of files) {
  if (!/\.(html|xml)$/.test(file)) continue;
  const page = read(file);
  if (file === "cooking/index.html") cookbook = page;
  const recipe = file.match(/^(cooking\/[^/]+\/)index\.html$/);
  if (recipe) {
    const path = "/" + recipe[1];
    recipes.push(path);
    checkRecipe(path, page);
  }
  assert(!/Playing The Credit Card Game|\/2026\/01\/07\/hello-world\/|\/post\/2026-01-0[89]_/.test(page), file);
  for (const [, path] of page.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const target = path.slice(1) + (path.endsWith("/") ? "index.html" : "");
    assert(files.has(target), file + " links to missing " + target);
  }
}
assert(cookbook, "Missing cookbook");
checkCatalog(cookbook, recipes);
console.log("Checked internal links, drafts and " + recipes.length + " cookbook entries.");
