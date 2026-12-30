import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

process.chdir(process.argv[2] || "public");
const read = file => readFileSync(file, "utf8");
const cookbook = read("cooking/index.html");
const recipes = [...cookbook.matchAll(/href="(\/cooking\/[^/]+\/)" data-tags/g)];
assert(recipes.length > 0);
for (const [, path] of recipes) {
  const page = read("." + path + "index.html");
  assert(page.includes("<h1>"), path);
  const schema = page.match(/application\/ld\+json">(.*?)<\/script>/s);
  if (path === "/cooking/summer-rolls/") {
    assert(!schema && !page.includes("<h2>Instructions"));
    continue;
  }
  assert(schema, path);
  const data = JSON.parse(schema[1]);
  assert(data.recipeIngredient.length && data.recipeInstructions.length, path);
  assert(!data.recipeInstructions.some(step => step.text.includes("Recipe source:")), path);
}
for (const file of readdirSync(".", {recursive: true})) {
  if (!/\.(html|xml)$/.test(file)) continue;
  const page = read(file);
  assert(!/Playing The Credit Card Game|\/2026\/01\/07\/hello-world\/|\/post\/2026-01-0[89]_/.test(page), file);
  for (const [, path] of page.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const target = "." + path + (path.endsWith("/") ? "index.html" : "");
    assert(existsSync(target), file + " links to missing " + target);
  }
}
console.log("Checked internal links, drafts and " + recipes.length + " cookbook entries.");
