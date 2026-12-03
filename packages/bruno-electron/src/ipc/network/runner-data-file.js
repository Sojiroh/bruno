const fs = require('node:fs/promises');
const path = require('node:path');
const { parseIterationData } = require('@usebruno/common/runner');

/**
 * Reads the data file of a collection run and returns its rows, one per iteration. A `.json` file
 * is read as JSON and any other file as CSV.
 */
const loadRunnerDataFile = async (filePath) => {
  if (typeof filePath !== 'string' || !filePath.length) {
    throw new Error('A data file path is required');
  }

  const format = path.extname(filePath).toLowerCase() === '.json' ? 'json' : 'csv';
  const content = await fs.readFile(filePath, 'utf8');
  return parseIterationData(content, format);
};

module.exports = { loadRunnerDataFile };
