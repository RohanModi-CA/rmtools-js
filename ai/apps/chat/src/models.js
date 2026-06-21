import { MODEL_CATALOG_SEED } from "../data/model-catalog-seed.js";
import { loadModelCache, saveModelCache } from "./storage.js";

export function loadModelCatalog(storage = localStorage) {
  return loadModelCache(storage) || MODEL_CATALOG_SEED;
}

export async function refreshModelCatalog(storage = localStorage) {
  const response = await fetch("https://openrouter.ai/api/v1/models");
  if (!response.ok) {
    throw new Error(`rmAI chat: Could not fetch models (${response.status}).`);
  }

  const body = await response.json();
  const catalog = {
    fetched_at: new Date().toISOString(),
    source: "openrouter",
    models: Array.isArray(body.data) ? body.data : [],
  };
  saveModelCache(catalog, storage);
  return catalog;
}

export function modelOptions(catalog) {
  return (catalog.models || []).map((model) => ({
    id: model.id,
    label: model.name ? `${model.name} (${model.id})` : model.id,
    prompt_price: model.pricing?.prompt || "",
    completion_price: model.pricing?.completion || "",
  }));
}
