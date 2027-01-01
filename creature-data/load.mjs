import { loadContract } from './validate.mjs'

const dataDir = new URL('.', import.meta.url).pathname
const id = process.argv[2]
const { catalog, recipes } = loadContract(dataDir)

if (!id) {
  console.log(JSON.stringify({
    schema_version: catalog.schema_version,
    bodies: Object.keys(catalog.bodies),
    organs: Object.keys(catalog.organs),
    materials: Object.keys(catalog.materials),
    recipes: Object.keys(recipes),
  }, null, 2))
  process.exit(0)
}

const recipe = recipes[id]
if (!recipe) {
  console.error(`unknown recipe ${id}`)
  process.exit(1)
}

const resolved = {
  schema_version: recipe.schema_version,
  body: catalog.bodies[recipe.body],
  material: catalog.materials[recipe.material],
  organs: Object.fromEntries(
    Object.entries(recipe.organs).map(([slot, equipped]) => [
      slot,
      equipped ? { ...equipped, def: catalog.organs[equipped.id] } : null,
    ]),
  ),
}
console.log(JSON.stringify(resolved, null, 2))
