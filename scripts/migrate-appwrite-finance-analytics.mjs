import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ANALYTICS_TABLE_ID = '6b04881e00088a054f27';
const schema = [
  { key: 'event_type', type: 'string', size: 32 },
  { key: 'created_at', type: 'datetime' },
  { key: 'product_id', type: 'string', size: 128 },
  { key: 'product_name', type: 'string', size: 256 },
  // TablesDB creates Float columns at /float but reports their type as double.
  { key: 'quantity', type: 'double', route: 'float' },
  { key: 'kind', type: 'string', size: 24 },
  { key: 'description', type: 'string', size: 4096 },
  { key: 'category', type: 'string', size: 128 },
  { key: 'supplier', type: 'string', size: 256 },
  { key: 'unit_price', type: 'double', route: 'float' },
  { key: 'amount', type: 'double', route: 'float' },
  { key: 'analytics_event_id', type: 'string', size: 128 }
];

function loadEnvironment() {
  const env = { ...process.env };
  const envPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '.env'
  );

  if (!fs.existsSync(envPath)) return env;

  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;

    const separator = trimmed.indexOf('=');
    if (separator < 1) return;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!env[key]) env[key] = value;
  });

  return env;
}

function createRequest(env) {
  const endpoint = (
    env.APPWRITE_ENDPOINT || 'https://sfo.cloud.appwrite.io/v1'
  ).replace(/\/$/, '');
  const tableId = env.APPWRITE_ANALYTICS_TABLE_ID || DEFAULT_ANALYTICS_TABLE_ID;
  const baseUrl =
    `${endpoint}/tablesdb/${encodeURIComponent(env.APPWRITE_DATABASE_ID)}` +
    `/tables/${encodeURIComponent(tableId)}`;

  return async (route, options = {}) => {
    const response = await fetch(`${baseUrl}${route}`, {
      method: options.method || 'GET',
      headers: {
        'X-Appwrite-Project': env.APPWRITE_PROJECT_ID,
        'X-Appwrite-Key': env.APPWRITE_API_KEY,
        'Content-Type': 'application/json'
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(body.message || `Appwrite respondió HTTP ${response.status}.`);
    }

    return body;
  };
}

async function ensureSchema(request) {
  const columns = await request('/columns');
  const existing = new Map((columns.columns || []).map(column => [column.key, column]));
  const created = [];

  for (const column of schema) {
    const current = existing.get(column.key);
    if (current) {
      if (current.type !== column.type) {
        throw new Error(
          `La columna "${column.key}" existe con tipo "${current.type}", se esperaba "${column.type}".`
        );
      }
      if (column.key !== 'created_at' && current.required) {
        throw new Error(`La columna "${column.key}" debe ser opcional para compartir tabla.`);
      }
      continue;
    }

    const body = {
      key: column.key,
      required: false,
      array: false
    };
    if (column.size) body.size = column.size;

    try {
      await request(`/columns/${column.route || column.type}`, {
        method: 'POST',
        body
      });
    } catch (error) {
      const refreshed = await request('/columns');
      const concurrentColumn = (refreshed.columns || []).find(
        item => item.key === column.key
      );
      if (!concurrentColumn) {
        throw new Error(
          `No se pudo crear "${column.key}". Verifica que la API Key permita administrar columnas de TablesDB. ${error.message}`
        );
      }
      if (concurrentColumn.type !== column.type) {
        throw new Error(
          `La columna "${column.key}" existe con tipo "${concurrentColumn.type}", se esperaba "${column.type}".`
        );
      }
    }

    created.push(column.key);
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    const refreshed = await request('/columns');
    const currentColumns = new Map(
      (refreshed.columns || []).map(column => [column.key, column])
    );
    const pending = schema.filter(column => {
      const current = currentColumns.get(column.key);
      if (!current) return true;
      if (current.type !== column.type) {
        throw new Error(
          `La columna "${column.key}" existe con tipo "${current.type}", se esperaba "${column.type}".`
        );
      }
      if (current.status === 'failed' || current.status === 'stuck') {
        throw new Error(`Appwrite no pudo completar la columna "${column.key}".`);
      }
      return current.status && current.status !== 'available';
    });

    if (!pending.length) return created;
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  throw new Error('Appwrite tardó demasiado en activar las columnas de la tabla.');
}

const env = loadEnvironment();
const required = [
  'APPWRITE_PROJECT_ID',
  'APPWRITE_API_KEY',
  'APPWRITE_DATABASE_ID'
];
const missing = required.filter(key => !env[key]);

if (missing.length) {
  throw new Error(`Falta configurar en .env o el entorno: ${missing.join(', ')}.`);
}

const createRequestForTable = createRequest(env);
const created = await ensureSchema(createRequestForTable);
console.log(
  created.length
    ? `Columnas Appwrite creadas: ${created.join(', ')}.`
    : 'El esquema Appwrite ya estaba completo.'
);
