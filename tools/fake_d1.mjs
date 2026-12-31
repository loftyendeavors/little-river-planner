// A stand-in for a Cloudflare D1 database, backed by Node's built-in SQLite (`node:sqlite`), for running the sync Worker
// in Node. Enforces real Cloudflare D1 constraints that SQLite alone does not: no `undefined` or boolean bind values,
// no non-finite numbers, and at most 100 bound parameters per statement. Supports fault modes (`full`, `fail`, `slow`,
// `failWrites`, `returnFailure`) so tests can prove that a broken or slow database never disrupts the plan or clocks.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const MAX_PARAMS = 100;
const MIGRATIONS = ['0001_waterings.sql', '0002_water_records.sql'].map(name => new URL('../worker/migrations/' + name, import.meta.url));

function checkParam(value, index) {
  if (value === undefined) {
    throw new TypeError(`D1_TYPE_ERROR: Type 'undefined' not supported for value at bind index ${index}`);
  }
  if (typeof value === 'boolean') {
    throw new TypeError(`D1_TYPE_ERROR: Type 'boolean' not supported for value at bind index ${index}`);
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new TypeError(`D1_TYPE_ERROR: Non-finite number not supported at bind index ${index}`);
  }
  if (value !== null && typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Uint8Array) && !(value instanceof ArrayBuffer)) {
    throw new TypeError(`D1_TYPE_ERROR: Unsupported bind value type at index ${index}`);
  }
}

function isWriteSql(sql) {
  return /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER)\b/i.test(sql);
}

/**
 * Create an in-memory D1 database stand-in.
 * @param {object} [options]
 * @param {boolean} [options.migrate=true]  Apply the tables in worker/migrations/ automatically. A number applies only that many files.
 */
export function fakeD1(options = {}) {
  const sqlite = new DatabaseSync(':memory:');
  const queries = [];
  const state = {
    mode: 'ok',
    delayMs: 0
  };
  if (options.migrate !== false) {
    for (const file of MIGRATIONS.slice(0, typeof options.migrate === 'number' ? options.migrate : undefined)) {
      sqlite.exec(readFileSync(file, 'utf8'));
    }
  }

  async function maybeFault(sql) {
    if (state.mode === 'slow') {
      if (state.delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, state.delayMs));
      } else {
        await new Promise(() => {});
      }
    }
    if (state.mode === 'fail') {
      throw new Error('D1_ERROR: internal error (simulated)');
    }
    if (state.mode === 'full' && isWriteSql(sql)) {
      throw new Error('D1_ERROR: database or disk is full: SQLITE_FULL');
    }
    if (state.mode === 'failWrites' && isWriteSql(sql)) {
      throw new Error('D1_ERROR: write failed (simulated)');
    }
  }

  function runOne(sql, params, kind) {
    if (params.length > MAX_PARAMS) {
      throw new Error(`D1_ERROR: too many SQL variables (got ${params.length}, max ${MAX_PARAMS})`);
    }
    for (let i = 0; i < params.length; i++) {
      checkParam(params[i], i);
    }
    queries.push({ sql, params: params.slice(), kind });
    if (state.mode === 'returnFailure') {
      return { results: [], success: false, meta: { changes: 0 } };
    }
    const stmt = sqlite.prepare(sql);
    if (kind === 'run') {
      const info = stmt.run(...params);
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes || 0),
          last_row_id: Number(info.lastInsertRowid || 0),
          changed_db: Number(info.changes || 0) > 0
        }
      };
    }
    const rows = stmt.all(...params).map(r => ({ ...r }));
    return {
      results: rows,
      success: true,
      meta: {
        changes: 0,
        rows_read: rows.length
      }
    };
  }

  function makeStatement(sql, bound = []) {
    return {
      _sql: sql,
      _params: bound,
      bind(...args) {
        return makeStatement(sql, args);
      },
      async all() {
        await maybeFault(sql);
        return runOne(sql, bound, 'all');
      },
      async first(col) {
        await maybeFault(sql);
        const out = runOne(sql, bound, 'all');
        if (!out.results.length) {
          return null;
        }
        return col ? out.results[0][col] : out.results[0];
      },
      async run() {
        await maybeFault(sql);
        return runOne(sql, bound, 'run');
      }
    };
  }

  const db = {
    prepare(sql) {
      return makeStatement(sql, []);
    },
    async batch(statements) {
      if (!Array.isArray(statements) || !statements.length) {
        return [];
      }
      for (const s of statements) {
        await maybeFault(s._sql);
      }
      const results = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of statements) {
          const kind = isWriteSql(s._sql) ? 'run' : 'all';
          results.push(runOne(s._sql, s._params, kind));
        }
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
      return results;
    },
    async exec(sql) {
      await maybeFault(sql);
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    }
  };

  return {
    db,
    sqlite,
    queries,
    state,
    setMode(mode, delayMs = 0) {
      state.mode = mode;
      state.delayMs = delayMs;
    },
    allRows(table = 'waterings') {
      return sqlite.prepare(`SELECT * FROM ${table}`).all().map(r => ({ ...r }));
    }
  };
}
