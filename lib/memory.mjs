import initSqlJs from 'sql.js'
// The preview lives entirely in this browser tab. It uses no persistent storage or platform login.
export async function memoryDB(sql, wasmBinary) {
  const SQL = await initSqlJs(wasmBinary ? { wasmBinary } : undefined)
  const db = new SQL.Database()
  db.exec(sql)
  function prepare(query, args = []) {
    function run() {
      const s = db.prepare(query)
      try {
        if (args.length) s.bind(args)
        const results = []
        while (s.step()) results.push(s.getAsObject())
        return { results, meta: { changes: db.getRowsModified() } }
      } finally {
        s.free()
      }
    }
    return {
      bind: (...params) => prepare(query, params),
      run,
      all: run,
      first: () => run().results[0] ?? null,
    }
  }
  return {
    prepare,
    batch(stmts) {
      db.run('BEGIN')
      try {
        const results = stmts.map((stmt) => stmt.run())
        db.run('COMMIT')
        return results
      } catch (error) {
        db.run('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}
export function localCalls(handler, env, marker) {
  return (key) =>
    async (op, body = {}) => {
      const token = crypto.randomUUID().replaceAll('-', '')
      // This local Request object is only passed as a function parameter, never sent.
      return handler(
        new Request('https://training.invalid/api', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            [marker]: '1',
            'oai-authenticated-user-id': 'training-' + key,
            'oai-authenticated-user-email': key + '@training.invalid',
          },
          body: JSON.stringify({ requestId: token, ...body, op }),
        }),
        env,
      )
    }
}
export function checked(caller) {
  return async (op, body) => {
    const response = await caller(op, body)
    const result = await response.json()
    if (!response.ok) throw Error('Demo ' + op + ': ' + result.message)
    return result
  }
}
