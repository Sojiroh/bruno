import { describe, it, expect } from '@jest/globals';
import { parseIterationData, resolveIterationCount, createRunnerIteration } from './iteration-data';

describe('parseIterationData', () => {
  describe('csv', () => {
    it('reads one row per line, keyed by the header and kept as text', () => {
      expect(parseIterationData('name,age\nJohn,30\nJane,25\n', 'csv')).toEqual([
        { name: 'John', age: '30' },
        { name: 'Jane', age: '25' }
      ]);
    });

    it('keeps commas, line breaks and doubled quotes of a quoted value', () => {
      const content = 'name,quote\n"Doe, John","said ""hi""\nand left"\n';

      expect(parseIterationData(content, 'csv')).toEqual([
        { name: 'Doe, John', quote: 'said "hi"\nand left' }
      ]);
    });

    it('reads Windows line endings and a leading byte order mark', () => {
      expect(parseIterationData('\ufeffname,job\r\nJohn,Engineer\r\nJane,Manager', 'csv')).toEqual([
        { name: 'John', job: 'Engineer' },
        { name: 'Jane', job: 'Manager' }
      ]);
    });

    it('skips blank lines and fills the columns a row leaves out with empty text', () => {
      expect(parseIterationData('name,job,city\n\nJohn,Engineer\n\nJane,,\n', 'csv')).toEqual([
        { name: 'John', job: 'Engineer', city: '' },
        { name: 'Jane', job: '', city: '' }
      ]);
    });

    it('keeps the empty last value of a file that ends on a comma', () => {
      expect(parseIterationData('name,job\nJohn,', 'csv')).toEqual([{ name: 'John', job: '' }]);
    });

    it('rejects a quoted value that is never closed', () => {
      expect(() => parseIterationData('name\n"John\n', 'csv')).toThrow('a quoted value is never closed');
    });

    it('rejects a file with a header and no rows', () => {
      expect(() => parseIterationData('name,job\n', 'csv')).toThrow('The data file has no rows');
    });
  });

  describe('json', () => {
    it('reads an array of objects and keeps the types of their values', () => {
      const content = '[{ "name": "John", "age": 30, "tags": ["a"] }, { "name": "Jane", "active": false }]';

      expect(parseIterationData(content, 'json')).toEqual([
        { name: 'John', age: 30, tags: ['a'] },
        { name: 'Jane', active: false }
      ]);
    });

    it('rejects text that is not JSON', () => {
      expect(() => parseIterationData('name,job', 'json')).toThrow('Invalid JSON data file');
    });

    it.each(['{ "name": "John" }', '["John", "Jane"]', '[null]'])('rejects %s, which is not an array of objects', (content) => {
      expect(() => parseIterationData(content, 'json')).toThrow('expected an array of objects');
    });

    it('rejects an empty array', () => {
      expect(() => parseIterationData('[]', 'json')).toThrow('The data file has no rows');
    });
  });
});

describe('resolveIterationCount', () => {
  it('uses the requested count over the number of rows', () => {
    expect(resolveIterationCount(5, 3)).toBe(5);
    expect(resolveIterationCount('2', 3)).toBe(2);
  });

  it('runs once per row when no count is requested', () => {
    expect(resolveIterationCount(null, 3)).toBe(3);
    expect(resolveIterationCount(undefined, 3)).toBe(3);
  });

  it('runs once without a count and without rows', () => {
    expect(resolveIterationCount(null, 0)).toBe(1);
  });

  it.each([0, -2, 1.5, 'abc', NaN])('ignores %s, which is not a positive whole number', (requestedCount) => {
    expect(resolveIterationCount(requestedCount, 3)).toBe(3);
  });
});

describe('createRunnerIteration', () => {
  const rows = [{ name: 'John' }, { name: 'Jane' }];

  it('pairs each iteration with its row and repeats the last row once they run out', () => {
    expect(createRunnerIteration(rows, 1, 4)).toEqual({ index: 1, total: 4, data: { name: 'Jane' } });
    expect(createRunnerIteration(rows, 3, 4)).toEqual({ index: 3, total: 4, data: { name: 'Jane' } });
  });

  it('has no data when the run has no data file', () => {
    expect(createRunnerIteration([], 2, 3)).toEqual({ index: 2, total: 3, data: {} });
  });

  it('copies the row, so removing a value changes that iteration only', () => {
    const iteration = createRunnerIteration(rows, 0, 2);
    delete iteration.data.name;

    expect(createRunnerIteration(rows, 0, 2).data).toEqual({ name: 'John' });
  });
});
