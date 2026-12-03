export type T_IterationData = Record<string, unknown>;

export type T_IterationDataFormat = 'csv' | 'json';

export type T_RunnerIteration = {
  index: number;
  total: number;
  data: T_IterationData;
};

const CSV_FIELD_END = /[,\r\n]/g;

/**
 * Splits CSV text into records of fields, following RFC 4180: a quoted field may hold commas and
 * line breaks, and a quote inside it is written twice. Blank lines are left out.
 */
const parseCsvRecords = (content: string): string[][] => {
  const records: string[][] = [];
  let record: string[] = [];
  let position = 0;

  while (position < content.length) {
    let field = '';

    if (content[position] === '"') {
      let segmentStart = position + 1;
      let closingQuote = content.indexOf('"', segmentStart);
      // A doubled quote stands for one quote inside the value, not for its end.
      while (closingQuote !== -1 && content[closingQuote + 1] === '"') {
        field += content.slice(segmentStart, closingQuote + 1);
        segmentStart = closingQuote + 2;
        closingQuote = content.indexOf('"', segmentStart);
      }
      if (closingQuote === -1) {
        throw new Error('Invalid CSV data file: a quoted value is never closed');
      }
      field += content.slice(segmentStart, closingQuote);
      position = closingQuote + 1;
    }

    CSV_FIELD_END.lastIndex = position;
    const fieldEnd = CSV_FIELD_END.exec(content)?.index ?? content.length;
    field += content.slice(position, fieldEnd);
    record.push(field);
    position = fieldEnd + 1;

    if (content[fieldEnd] === ',') {
      continue;
    }
    if (content[fieldEnd] === '\r' && content[position] === '\n') {
      position++;
    }
    if (record.length > 1 || field !== '') {
      records.push(record);
    }
    record = [];
  }

  // The text ended right after a comma, so the last field of that record is empty.
  if (record.length) {
    record.push('');
    records.push(record);
  }

  return records;
};

const parseCsv = (content: string): T_IterationData[] => {
  const [header, ...records] = parseCsvRecords(content);
  if (!header) {
    return [];
  }

  const columns = header.map((column) => column.trim());
  return records.map((record) => Object.fromEntries(columns.map((column, index) => [column, record[index] ?? ''])));
};

const isRow = (value: unknown): value is T_IterationData => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const parseJson = (content: string): T_IterationData[] => {
  let rows: unknown;
  try {
    rows = JSON.parse(content);
  } catch (error) {
    throw new Error(`Invalid JSON data file: ${(error as Error).message}`);
  }

  if (!Array.isArray(rows) || !rows.every(isRow)) {
    throw new Error('Invalid JSON data file: expected an array of objects');
  }

  return rows;
};

/**
 * Parses the data file of a collection run into one row per iteration. A CSV file names its
 * columns in the first line and keeps every value as text; a JSON file is an array of objects.
 */
export const parseIterationData = (content: string, format: T_IterationDataFormat): T_IterationData[] => {
  const text = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const rows = format === 'json' ? parseJson(text) : parseCsv(text);

  if (!rows.length) {
    throw new Error('The data file has no rows');
  }

  return rows;
};

/**
 * The number of iterations of a collection run: the requested count when it is a positive integer,
 * otherwise one per row of the data file, and a single iteration without a data file.
 */
export const resolveIterationCount = (requestedCount: unknown, rowCount: number): number => {
  const count = Number(requestedCount);
  if (Number.isInteger(count) && count > 0) {
    return count;
  }

  return Math.max(rowCount, 1);
};

/**
 * Builds the iteration at `index`. Its data is a copy of the row, so a script that removes a value
 * changes that iteration only. A run with more iterations than rows repeats the last row.
 */
export const createRunnerIteration = (rows: T_IterationData[], index: number, total: number): T_RunnerIteration => {
  const row = rows.length ? rows[Math.min(index, rows.length - 1)] : {};
  return { index, total, data: { ...row } };
};
