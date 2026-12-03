const { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } = require('@jest/globals');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { runCli } = require('../helpers/run-cli');
const { copyFixtureToTmpDir, removeTmpDir } = require('../helpers/tmp-dir');
const { EXIT_STATUS } = require('../../../src/constants');

// A CLI run spawns a fresh node process and executes up to ten requests, which outruns jest's 5s
// default on a loaded CI box.
const RUN_TIMEOUT = 60000;

const CSV_ROWS = [
  { name: 'John Doe', job: 'Software Engineer' },
  { name: 'Smith, Jane', job: 'Product Manager' },
  { name: 'Mark Lee', job: 'Data Scientist' }
];

const JSON_ROWS = [
  { name: 'Ada Lovelace', job: 'Mathematician' },
  { name: 'Alan Turing', job: 'Logician' }
];

describe('CLI run — iterations and data files', () => {
  const fixtureDir = path.join(__dirname, 'fixtures', 'collection');

  let server;
  let baseUrl;
  let workDir;

  beforeAll(async () => {
    // Echoes the request back, so a report shows what each iteration put on the wire.
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ url: req.url, body: body ? JSON.parse(body) : null }));
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    workDir = copyFixtureToTmpDir(fixtureDir, 'iterations');
  });

  afterEach(() => {
    removeTmpDir(workDir);
    workDir = null;
  });

  const run = async (args) => {
    const result = await runCli(
      ['run', ...args, '--env-var', `host=${baseUrl}`, '--noproxy', '--reporter-json', 'report.json'],
      workDir
    );
    const reportPath = path.join(workDir, 'report.json');
    const report = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
    return { ...result, report };
  };

  const sentRows = (report) => report.results.map((result) => [result.iterationIndex, JSON.parse(result.request.data)]);

  const requestsRun = (report) => report.results.map((result) => `${result.iterationIndex}:${result.name}`);

  it.each(['safe', 'developer'])(
    'runs once per row of a CSV file, with the row as variables of the request, its assertions and its scripts (%s sandbox)',
    async (sandbox) => {
      const { code, stdout, report } = await run(['create-user.bru', '--csv-file-path', 'users.csv', '--sandbox', sandbox]);

      expect(code).toBe(0);
      expect(sentRows(report)).toEqual(CSV_ROWS.map((row, index) => [index, row]));
      expect(report.summary).toMatchObject({
        totalRequests: 3,
        passedRequests: 3,
        passedAssertions: 3,
        passedTests: 6,
        failedTests: 0
      });
      expect(stdout).toContain('Iteration 3 of 3');
    },
    RUN_TIMEOUT
  );

  it('runs once per object of a JSON file', async () => {
    const { code, report } = await run(['create-user.bru', '--json-file-path', 'users.json']);

    expect(code).toBe(0);
    expect(sentRows(report)).toEqual(JSON_ROWS.map((row, index) => [index, row]));
  }, RUN_TIMEOUT);

  it('repeats the last row when --iteration-count asks for more iterations than the file has rows', async () => {
    const { code, report } = await run(['create-user.bru', '--csv-file-path', 'users.csv', '--iteration-count', '5']);

    expect(code).toBe(0);
    expect(sentRows(report)).toEqual([...CSV_ROWS, CSV_ROWS[2], CSV_ROWS[2]].map((row, index) => [index, row]));
  }, RUN_TIMEOUT);

  it('runs --iteration-count times without a data file, telling scripts which iteration they are in', async () => {
    const { code, report } = await run(['flow/second.bru', '--iteration-count', '2']);

    expect(code).toBe(0);
    expect(requestsRun(report)).toEqual(['0:second', '1:second']);
    expect(report.results.map((result) => new URL(result.request.url).searchParams.get('iteration'))).toEqual([
      '1 of 2',
      '2 of 2'
    ]);
  }, RUN_TIMEOUT);

  it('ends only the current iteration when a script calls setNextRequest(null)', async () => {
    const { code, report } = await run(['flow', '--csv-file-path', 'users.csv']);

    expect(code).toBe(0);
    expect(requestsRun(report)).toEqual(['0:first', '0:second', '1:first', '2:first', '2:second']);
  }, RUN_TIMEOUT);

  it('names the suites of a JUnit report after their iteration', async () => {
    const { code } = await run(['flow/second.bru', '--iteration-count', '2', '--reporter-junit', 'report.xml']);

    expect(code).toBe(0);
    const junit = fs.readFileSync(path.join(workDir, 'report.xml'), 'utf8');
    expect(junit).toContain('name="second (iteration 1)"');
    expect(junit).toContain('name="second (iteration 2)"');
  }, RUN_TIMEOUT);

  it.each([
    ['both a CSV and a JSON file', ['--csv-file-path', 'users.csv', '--json-file-path', 'users.json'], EXIT_STATUS.ERROR_GENERIC],
    ['a data file that does not exist', ['--csv-file-path', 'missing.csv'], EXIT_STATUS.ERROR_FILE_NOT_FOUND],
    ['a data file that is not valid JSON', ['--json-file-path', 'users.csv'], EXIT_STATUS.ERROR_INVALID_FILE],
    ['an iteration count of zero', ['--iteration-count', '0'], EXIT_STATUS.ERROR_GENERIC]
  ])('refuses %s without sending a request', async (_label, args, exitCode) => {
    const { code, report } = await run(['create-user.bru', ...args]);

    expect(code).toBe(exitCode);
    expect(report).toBeNull();
  }, RUN_TIMEOUT);
});
