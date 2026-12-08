import { neon } from '@neondatabase/serverless';

/**
 * Converts the SQLite subset currently used by the Hono API to PostgreSQL.
 * Positional parameters are rewritten only outside SQL quoted strings and
 * comments so all user-supplied values remain parameterised.
 */
export function toPostgresSql(source) {
  let sql = String(source)
    .replace(
      /datetime\(\s*'now'\s*,\s*'([+-]?\d+(?:\.\d+)?)\s+(seconds?|minutes?|hours?|days?)'\s*\)/gi,
      (_match, amount, unit) => `(CURRENT_TIMESTAMP + INTERVAL '${amount} ${unit}')`
    )
    .replace(/datetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP');

  let output = '';
  let parameter = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (inLineComment) {
      output += character;
      if (character === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      output += character;
      if (character === '*' && next === '/') {
        output += '/';
        index += 1;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && character === '-' && next === '-') {
      output += '--';
      index += 1;
      inLineComment = true;
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && character === '/' && next === '*') {
      output += '/*';
      index += 1;
      inBlockComment = true;
      continue;
    }
    if (character === "'" && !inDoubleQuote) {
      output += character;
      if (inSingleQuote && next === "'") {
        output += next;
        index += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (character === '"' && !inSingleQuote) {
      output += character;
      inDoubleQuote = !inDoubleQuote;
      continue;
    }
    if (character === '?' && !inSingleQuote && !inDoubleQuote) {
      parameter += 1;
      output += '$' + parameter;
      continue;
    }
    output += character;
  }

  return output;
}

function toNeonQuery(query, source, values) {
  const sql = toPostgresSql(source);
  const strings = [];
  let start = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  let parameterCount = 0;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (inLineComment) {
      if (character === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (character === '*' && next === '/') {
        index += 1;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && character === '-' && next === '-') {
      index += 1;
      inLineComment = true;
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && character === '/' && next === '*') {
      index += 1;
      inBlockComment = true;
      continue;
    }
    if (character === "'" && !inDoubleQuote) {
      if (inSingleQuote && next === "'") {
        index += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (character === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && character === '  constructor(query, source) {
    this.query = query;
    this.source = source;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  toQuery() {
    return toNeonQuery(this.query, this.source, this.values);
  }

  async execute(source = this.source) {
    return this.query.query(toPostgresSql(source), this.values);
  }

  async first(columnName) {
    const result = await this.execute();
    const row = result.rows?.[0] ?? null;
    if (row === null || columnName === undefined) return row;
    return row[columnName] ?? null;
  }

  async all() {
    const result = await this.execute();
    return {
      results: result.rows ?? [],
      success: true,
      meta: { changes: Number(result.rowCount ?? result.rows?.length ?? 0) }
    };
  }

  async run() {
    const trimmed = this.source.trim();
    const isInsert = /^INSERT\s+INTO\b/i.test(trimmed);
    const statement = isInsert && !/\bRETURNING\b/i.test(trimmed)
      ? trimmed.replace(/;\s*$/, '') + ' RETURNING id'
      : this.source;
    const result = await this.execute(statement);
    const returnedId = result.rows?.[0]?.id;
    return {
      success: true,
      meta: {
        changes: Number(result.rowCount ?? result.rows?.length ?? 0),
        last_row_id: returnedId === undefined ? 0 : Number(returnedId)
      }
    };
  }
}

export function createNeonAdapter(query) {
  if (!query || typeof query.query !== 'function') {
    throw new TypeError('A Neon query client is required.');
  }
  return {
    batch(statements) {
      if (!Array.isArray(statements) || statements.some(statement => !(statement instanceof NeonStatement))) {
        throw new TypeError('Neon batch expects prepared statements from this adapter.');
      }
      return query.transaction(statements.map(statement => statement.toQuery()), { fullResults: true });
    },
    prepare(sql) {
      if (typeof sql !== 'string' || !sql.trim()) {
        throw new TypeError('SQL query must be a non-empty string.');
      }
      return new NeonStatement(query, sql);
    }
  };
}

/**
 * Accepts either DATABASE_URL (Neon PostgreSQL) or a D1 binding.
 * The D1 path remains available for rollback during the cutover.
 */
export function createDb(database) {
  if (database && typeof database.prepare === 'function') return database;

  if (typeof database !== 'string' || !/^postgres(?:ql)?:\/\//i.test(database)) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection string.');
  }

  return createNeonAdapter(neon(database, { fullResults: true }));
}
 && /\d/.test(next || '')) {
      let end = index + 1;
      while (/\d/.test(sql[end] || '')) end += 1;
      const position = Number(sql.slice(index + 1, end));
      if (position !== parameterCount + 1) {
        throw new Error('Neon transaction placeholders must be sequential.');
      }
      strings.push(sql.slice(start, index));
      parameterCount += 1;
      index = end - 1;
      start = end;
    }
  }

  strings.push(sql.slice(start));
  if (parameterCount !== values.length) {
    throw new Error('Neon transaction parameter count does not match its SQL placeholders.');
  }
  strings.raw = [...strings];
  return query(strings, ...values);
}

class NeonStatement {
  constructor(query, source) {
    this.query = query;
    this.source = source;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async execute(source = this.source) {
    return this.query.query(toPostgresSql(source), this.values);
  }

  async first(columnName) {
    const result = await this.execute();
    const row = result.rows?.[0] ?? null;
    if (row === null || columnName === undefined) return row;
    return row[columnName] ?? null;
  }

  async all() {
    const result = await this.execute();
    return {
      results: result.rows ?? [],
      success: true,
      meta: { changes: Number(result.rowCount ?? result.rows?.length ?? 0) }
    };
  }

  async run() {
    const trimmed = this.source.trim();
    const isInsert = /^INSERT\s+INTO\b/i.test(trimmed);
    const statement = isInsert && !/\bRETURNING\b/i.test(trimmed)
      ? trimmed.replace(/;\s*$/, '') + ' RETURNING id'
      : this.source;
    const result = await this.execute(statement);
    const returnedId = result.rows?.[0]?.id;
    return {
      success: true,
      meta: {
        changes: Number(result.rowCount ?? result.rows?.length ?? 0),
        last_row_id: returnedId === undefined ? 0 : Number(returnedId)
      }
    };
  }
}

export function createNeonAdapter(query) {
  if (!query || typeof query.query !== 'function') {
    throw new TypeError('A Neon query client is required.');
  }
  return {
    prepare(sql) {
      if (typeof sql !== 'string' || !sql.trim()) {
        throw new TypeError('SQL query must be a non-empty string.');
      }
      return new NeonStatement(query, sql);
    }
  };
}

/**
 * Accepts either DATABASE_URL (Neon PostgreSQL) or a D1 binding.
 * The D1 path remains available for rollback during the cutover.
 */
export function createDb(database) {
  if (database && typeof database.prepare === 'function') return database;

  if (typeof database !== 'string' || !/^postgres(?:ql)?:\/\//i.test(database)) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection string.');
  }

  return createNeonAdapter(neon(database, { fullResults: true }));
}
