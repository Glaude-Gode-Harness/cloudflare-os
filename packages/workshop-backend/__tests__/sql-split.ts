// Splits a D1 migration file into statements the way a SQL parser does, not by naive `;` splitting.
//
// Why this exists (b10ccc7b): a splitter that cut on every `;` mishandled the real migration SQL
// (a `;` in a `--` comment, and later the `;` inside a CREATE TRIGGER body), so the test setup
// executed fragments silently instead of the statements it claimed to apply. The defect was the
// tool between the code and the proof. This scanner ignores line comments and quoted text, and
// keeps a trigger's BEGIN ... END body together until its terminating `;`.

/** Split migration SQL into complete statements (line comments removed). */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inTrigger = false;
  let triggerBodyDepth = 0;
  let i = 0;

  const isWordChar = (char: string | undefined) => char !== undefined && /[A-Za-z0-9_]/.test(char);
  const emitWord = (word: string): void => {
    const upper = word.toUpperCase();
    if (upper === "BEGIN" && /^\s*CREATE\s+TRIGGER\b/i.test(current) && !inTrigger) {
      inTrigger = true;
      triggerBodyDepth = 1;
    } else if (inTrigger && upper === "BEGIN") {
      triggerBodyDepth++;
    } else if (inTrigger && upper === "END") {
      triggerBodyDepth--;
      if (triggerBodyDepth <= 0) inTrigger = false;
    }
  };

  while (i < sql.length) {
    const char = sql[i];
    const next = sql[i + 1];
    // A `--` line comment runs to the end of the line; drop it (its `;` is not a separator).
    if (char === "-" && next === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }
    // Quoted SQL text (string literals and quoted identifiers): keep it verbatim, including `;`
    // and doubled quotes.
    if (char === "'" || char === '"' || char === "`") {
      const quote = char;
      current += char;
      i++;
      while (i < sql.length) {
        current += sql[i];
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            current += sql[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (char === ";") {
      if (inTrigger) {
        current += char;
      } else {
        const statement = current.trim();
        if (statement !== "") statements.push(statement);
        current = "";
      }
      i++;
      continue;
    }
    if (isWordChar(char) && !isWordChar(sql[i - 1])) {
      let word = "";
      let j = i;
      while (j < sql.length && isWordChar(sql[j])) word += sql[j++];
      emitWord(word);
      current += word;
      i = j;
      continue;
    }
    current += char;
    i++;
  }
  const trailing = current.trim();
  if (trailing !== "") statements.push(trailing);
  return statements;
}
