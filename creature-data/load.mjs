import { loadContract } from './validate.mjs'

const dataDir = new URL('.', import.meta.url).pathname
const id = process.argv[2]
const { catalog, styles, recipes } = loadContract(dataDir)

if (!id) {
  console.log(JSON.stringify({
    schema_version: catalog.schema_version,
    skeletons: Object.keys(catalog.skeletons),
    organs: Object.keys(catalog.organs),
    styles: Object.keys(styles),
    recipes: Object.keys(recipes),
  }, null, 2))
  process.exit(0)
}

const recipe = recipes[id]
if (!recipe) {
  console.error(`unknown recipe ${id}`)
  process.exit(1)
}

console.log(JSON.stringify({
  schema_version: recipe.schema_version,
  skeleton: catalog.skeletons[recipe.skeleton],
  style: styles[recipe.style].id,
  material: recipe.material,
  organs: recipe.organs,
}, null, 2))
