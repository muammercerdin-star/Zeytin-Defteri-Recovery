// Testler için Cloudflare D1 benzeri: Node 22'nin içindeki SQLite (node:sqlite) üstünde prepare/bind/first/all/run/batch.
// Gerçek schema.sql uygulanır; SQL'ler D1'e gidenlerle aynıdır.
import { DatabaseSync } from "node:sqlite";

class Statement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new Statement(this.db, this.sql, params);
  }
  _stmt() {
    return this.db.prepare(this.sql);
  }
  async first() {
    const row = this._stmt().get(...this.params);
    return row === undefined ? null : { ...row };
  }
  async all() {
    const rows = this._stmt().all(...this.params).map((r) => ({ ...r }));
    return { results: rows, success: true, meta: { rows_read: rows.length, rows_written: 0 } };
  }
  _runSync() {
    const r = this._stmt().run(...this.params);
    const changes = Number(r.changes);
    return {
      success: true,
      meta: { changes, last_row_id: Number(r.lastInsertRowid), rows_read: 0, rows_written: changes > 0 ? changes : 0 },
    };
  }
  async run() {
    return this._runSync();
  }
}

/**
 * Yalnız baştan sona yorum olan satırları atar (satır sonundaki yorumlara ve metinlere dokunmaz). Neden: SQLite 3.46.x
 * (Node 22.22), tablo tanımında silinen sütundan önce virgüllü/parantezli bir yorum satırı varsa DROP COLUMN'da
 * "incomplete input" verir; göçsüz şemayı taklit eden testler (gocsuz.mjs) bu yüzden çöküyordu. Canlı D1 etkilenmez.
 */
export function yorumsuz(sql) {
  return String(sql).replace(/^[ \t]*--[^\n]*$/gm, "");
}

export class D1 {
  constructor() {
    this.db = new DatabaseSync(":memory:");
    this.db.exec("PRAGMA foreign_keys = ON");
  }
  exec(sql) {
    this.db.exec(yorumsuz(sql));
  }
  prepare(sql) {
    return new Statement(this.db, sql);
  }
  async batch(stmts) {
    this.db.exec("BEGIN");
    try {
      const out = stmts.map((s) => s._runSync());
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
}
