import { DatabaseSync } from 'node:sqlite'
import { readdirSync, readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

export function makeDB(filename = ':memory:') {
  if (filename !== ':memory:') mkdirSync('.duel', { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY);')
  for (const f of readdirSync('drizzle')
    .filter((x) => x.endsWith('.sql'))
    .sort()) {
    if (!db.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(f)) {
      db.exec('BEGIN')
      try {
        for (const sql of readFileSync(resolve('drizzle', f), 'utf8').split('--> statement-breakpoint'))
          if (sql.trim()) db.exec(sql)
        db.prepare('INSERT INTO local_migrations VALUES (?)').run(f)
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    }
  }
  function prepare(sql, bindings = []) {
    const s = db.prepare(sql)
    function invoke() {
      if (s.columns().length) return { results: s.all(...bindings), meta: { changes: 0 } }
      return { results: [], meta: s.run(...bindings) }
    }
    return {
      bind: (...args) => prepare(sql, args),
      first: () => s.get(...bindings) ?? null,
      all: invoke,
      run: invoke,
    }
  }
  return {
    prepare,
    batch: (stmts) => {
      db.exec('BEGIN')
      try {
        const data = stmts.map((s) => s.run())
        db.exec('COMMIT')
        return data
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    close: () => db.close(),
  }
}
