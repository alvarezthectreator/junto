function replaceQuestionPlaceholders(sql) {
  let output = '';
  let parameterIndex = 0;
  let quote = null;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const nextCharacter = sql[index + 1];

    if (lineComment) {
      output += character;
      if (character === '\n') lineComment = false;
      continue;
    }

    if (blockComment) {
      output += character;
      if (character === '*' && nextCharacter === '/') {
        output += nextCharacter;
        index += 1;
        blockComment = false;
      }
      continue;
    }

    if (quote) {
      output += character;
      if (character === quote) {
        if (nextCharacter === quote) {
          output += nextCharacter;
          index += 1;
        } else {
          quote = null;
        }
      } else if (character === '\\' && quote === "'" && nextCharacter) {
        output += nextCharacter;
        index += 1;
      }
      continue;
    }

    if (character === '-' && nextCharacter === '-') {
      output += character + nextCharacter;
      index += 1;
      lineComment = true;
    } else if (character === '/' && nextCharacter === '*') {
      output += character + nextCharacter;
      index += 1;
      blockComment = true;
    } else if (character === "'" || character === '"' || character === '`') {
      output += character;
      quote = character;
    } else if (character === '?') {
      parameterIndex += 1;
      output += `$${parameterIndex}`;
    } else {
      output += character;
    }
  }

  return output;
}

const BOOLEAN_COLUMNS = new Set([
  'email_verified',
  'phone_verified',
  'is_active',
  'is_squad_event',
  'financial_agreement_signed',
  'reminder_sent',
  'followup_sent',
  'is_read',
  'is_primary',
  'is_public',
  'is_private',
  'is_visible_to_travelers',
  'is_tour_guide',
  'travel_mode_enabled',
  'reviewed',
  'resolved',
  'interests_enabled',
  'messages_enabled',
  'reminders_enabled',
  'promotions_enabled',
  'push_enabled',
  'email_enabled',
  'sms_enabled',
  'quiet_hours_enabled',
]);

function isBooleanColumn(column) {
  const name = column.trim().replaceAll('"', '').split('.').pop().toLowerCase();
  return BOOLEAN_COLUMNS.has(name) || /(?:_enabled|_verified|_sent)$/.test(name);
}

function splitSqlList(source) {
  const items = [];
  let start = 0;
  let depth = 0;
  let quote = null;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];
    if (quote) {
      if (character === quote) {
        if (nextCharacter === quote) index += 1;
        else quote = null;
      } else if (character === '\\' && quote === "'" && nextCharacter) {
        index += 1;
      }
    } else if (character === "'" || character === '"' || character === '`') {
      quote = character;
    } else if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    } else if (character === ',' && depth === 0) {
      items.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }

  items.push(source.slice(start).trim());
  return items;
}

function readParenthesized(source, openIndex) {
  let depth = 0;
  let quote = null;

  for (let index = openIndex; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];
    if (quote) {
      if (character === quote) {
        if (nextCharacter === quote) index += 1;
        else quote = null;
      } else if (character === '\\' && quote === "'" && nextCharacter) {
        index += 1;
      }
    } else if (character === "'" || character === '"' || character === '`') {
      quote = character;
    } else if (character === '(') {
      depth += 1;
    } else if (character === ')' && --depth === 0) {
      return { value: source.slice(openIndex + 1, index), end: index + 1 };
    }
  }

  return null;
}

export function toPostgresQuery(sql, parameters = []) {
  let query = toPostgresSql(sql);
  const values = [...parameters];

  query = query.replace(/\b([\w.]+)\s*=\s*([01])\b/g, (match, column, value) =>
    isBooleanColumn(column) ? `${column} = ${value === '1' ? 'TRUE' : 'FALSE'}` : match
  );

  query.replace(/\b([\w.]+)\s*=\s*\$(\d+)\b/g, (_match, column, parameter) => {
    const index = Number(parameter) - 1;
    if (isBooleanColumn(column) && (values[index] === 0 || values[index] === 1 || values[index] === '0' || values[index] === '1')) {
      values[index] = values[index] === 1 || values[index] === '1';
    }
    return _match;
  });

  const insertIndex = query.search(/\bINSERT\s+INTO\b/i);
  if (insertIndex >= 0) {
    const columnsOpen = query.indexOf('(', insertIndex);
    const columns = columnsOpen >= 0 ? readParenthesized(query, columnsOpen) : null;
    const valuesKeyword = columns ? /\bVALUES\s*\(/i.exec(query.slice(columns.end)) : null;
    if (columns && valuesKeyword) {
      const valuesOpen = columns.end + valuesKeyword.index + valuesKeyword[0].lastIndexOf('(');
      const insertedValues = readParenthesized(query, valuesOpen);
      if (insertedValues) {
        const columnNames = splitSqlList(columns.value);
        const valueExpressions = splitSqlList(insertedValues.value);
        if (columnNames.length === valueExpressions.length) {
          let changed = false;
          valueExpressions.forEach((expression, index) => {
            if (!isBooleanColumn(columnNames[index])) return;
            const parameterMatch = expression.match(/^\$(\d+)$/);
            if (parameterMatch) {
              const parameterIndex = Number(parameterMatch[1]) - 1;
              const value = values[parameterIndex];
              if (value === 0 || value === 1 || value === '0' || value === '1') {
                values[parameterIndex] = value === 1 || value === '1';
              }
              return;
            }
            if (/^[01]$/.test(expression)) {
              valueExpressions[index] = expression === '1' ? 'TRUE' : 'FALSE';
              changed = true;
            }
          });

          if (changed) {
            query = `${query.slice(0, valuesOpen + 1)}${valueExpressions.join(', ')}${query.slice(insertedValues.end - 1)}`;
          }
        }
      }
    }
  }

  return { text: query, values };
}

export function toPostgresSql(sql) {
  let query = replaceQuestionPlaceholders(String(sql));
  let ignoreConflicts = false;

  query = query.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i, () => {
    ignoreConflicts = true;
    return 'INSERT INTO';
  });
  query = query.replace(
    /\bdatetime\(\s*'now'\s*,\s*'([+-]\d+)\s+(seconds?|minutes?|hours?|days?|months?|years?)'\s*\)/gi,
    (_match, amount, unit) => `CURRENT_TIMESTAMP + INTERVAL '${amount} ${unit}'`
  );
  query = query.replace(
    /\bdatetime\(\s*'now'\s*,\s*([+-]?)\s*\|\|\s*COALESCE\(([^,]+),\s*(\d+)\)\s*\|\|\s*'\s*(seconds?|minutes?|hours?|days?)'\s*\)/gi,
    (_match, sign, expression, fallback, unit) => `CURRENT_TIMESTAMP + (('${sign}' || COALESCE(${expression}, ${fallback})::text || ' ${unit}')::interval)`
  );
  query = query.replace(
    /\bdatetime\(\s*'now'\s*,\s*\$(\d+)\s*\|\|\s*'\s*(seconds?|minutes?|hours?|days?)'\s*\)/gi,
    (_match, parameter, unit) => `CURRENT_TIMESTAMP + (($${parameter}::text || ' ${unit}')::interval)`
  );
  query = query.replace(
    /\bdatetime\(\s*([a-z_][\w.]*)\s*\|\|\s*' '\s*\|\|\s*([a-z_][\w.]*)\s*(?:,\s*'([+-]?\d+)\s+(seconds?|minutes?|hours?|days?)')?\s*\)/gi,
    (_match, date, time, amount, unit) => {
      const timestamp = `(${date} + ${time})`;
      return amount ? `${timestamp} + INTERVAL '${amount} ${unit}'` : timestamp;
    }
  );
  query = query.replace(
    /\bdatetime\(\s*([a-z_][\w.]*)\s*\|\|\s*' '\s*\|\|\s*([a-z_][\w.]*)\s*,\s*'\+'\s*\|\|\s*\$(\d+)\s*\|\|\s*'\s*(seconds?|minutes?|hours?|days?)'\s*\)/gi,
    (_match, date, time, parameter, unit) => `(${date} + ${time}) + (('+' || $${parameter}::text || ' ${unit}')::interval)`
  );
  query = query.replace(/\bdatetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP');
  query = query.replace(/\bdatetime\(\s*([a-z_][\w.]*)\s*\)/gi, '$1');
  query = query.replace(/\bdate\(\s*'now'\s*\)/gi, 'CURRENT_DATE');

  if (ignoreConflicts && !/\bON\s+CONFLICT\b/i.test(query)) {
    query = `${query.trim().replace(/;$/, '')} ON CONFLICT DO NOTHING`;
  }

  return query;
}