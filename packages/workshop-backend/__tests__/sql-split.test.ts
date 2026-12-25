// The migration SQL splitter's own tests: comments with `;`, string literals with `;`, and a
// CREATE TRIGGER body whose inner `;` must not split the statement.

import { describe, expect, it } from "vitest";
import { splitSqlStatements } from "./sql-split";

describe("the migration SQL splitter", () => {
  it("ignores semicolons in line comments and quoted text, and keeps trigger bodies whole", () => {
    const sql = `
      -- a comment; with a semicolon; and another
      CREATE TABLE a (id TEXT, note TEXT DEFAULT 'x;y');
      /* not a block comment in D1 migrations */
      CREATE TABLE "b;c" (id TEXT);
      -- The trigger below has an inner semicolon.
      CREATE TRIGGER t_no_delete
      BEFORE DELETE ON a
      BEGIN
        SELECT RAISE(ABORT, 'no; delete');
      END;
      SELECT 'it''s; fine';
    `;
    expect(splitSqlStatements(sql)).toEqual([
      `CREATE TABLE a (id TEXT, note TEXT DEFAULT 'x;y')`,
      `/* not a block comment in D1 migrations */\n      CREATE TABLE "b;c" (id TEXT)`,
      `CREATE TRIGGER t_no_delete\n      BEFORE DELETE ON a\n      BEGIN\n        SELECT RAISE(ABORT, 'no; delete');\n      END`,
      `SELECT 'it''s; fine'`,
    ]);
  });

  it("strips comment-only fragments rather than running them as SQL", () => {
    expect(splitSqlStatements("-- only a comment; nothing else\n")).toEqual([]);
    expect(splitSqlStatements("SELECT 1; -- trailing; comment\nSELECT 2;"))
      .toEqual(["SELECT 1", "SELECT 2"]);
  });
});
