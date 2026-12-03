import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from '../../../playwright';
import {
  buildRunnerLocators,
  closeAllCollections,
  openCollectionFromDialog,
  openRunnerTab,
  resetCollectionRunnerResults,
  selectRunnerDataFile
} from '../../../pages';

const COLLECTION_NAME = 'runner-iterations';

// The fixture's request echoes its JSON body, and its test is named after the iteration and the
// row it ran with, so a passed row proves the row reached both the request and the script.
test.describe('Runner iterations', () => {
  test.beforeAll(async ({ page, electronApp, collectionFixturePath }) => {
    await openCollectionFromDialog(page, electronApp, collectionFixturePath!);
  });

  test.afterEach(async ({ page }) => {
    if (await buildRunnerLocators(page).runAgainButton().isVisible()) {
      await resetCollectionRunnerResults(page);
    }
  });

  test.afterAll(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('Runs the collection once per row of a CSV data file, with the row as variables', async ({
    page,
    electronApp,
    createTmpDir,
    collectionFixturePath
  }) => {
    const runner = buildRunnerLocators(page);
    const dataFilePath = path.join(await createTmpDir('runner-data-file'), 'users.csv');
    await fs.promises.copyFile(path.join(collectionFixturePath!, 'users.csv'), dataFilePath);

    await openRunnerTab(page, COLLECTION_NAME);

    await test.step('Select the data file', async () => {
      await selectRunnerDataFile(page, electronApp, dataFilePath);
      await expect(runner.dataFile()).toContainText('users.csv');
      await expect(runner.dataFile()).toContainText('3 rows');
    });

    await test.step('Run the collection', async () => {
      await runner.runCollectionButton().click();
      await runner.runAgainButton().waitFor();
    });

    await test.step('Verify each iteration ran with its own row', async () => {
      await expect(runner.iterationTitles()).toHaveText(['Iteration 1 of 3', 'Iteration 2 of 3', 'Iteration 3 of 3']);
      await expect(runner.resultItems()).toHaveCount(3);
      await expect(runner.passedTestRows()).toHaveText([
        'iteration 1 of 3: John Doe',
        'iteration 2 of 3: Smith, Jane',
        'iteration 3 of 3: Mark Lee'
      ]);
      await expect(runner.failedTestRows()).toHaveCount(0);
    });

    await test.step('Run again after editing the data file, and verify the run uses the edited rows', async () => {
      await fs.promises.writeFile(dataFilePath, 'name,job\nAda Lovelace,Mathematician\nAlan Turing,Logician\n');
      await runner.runAgainButton().click();

      await expect(runner.passedTestRows()).toHaveText([
        'iteration 1 of 2: Ada Lovelace',
        'iteration 2 of 2: Alan Turing'
      ]);
      await expect(runner.iterationTitles()).toHaveText(['Iteration 1 of 2', 'Iteration 2 of 2']);
      await runner.runAgainButton().waitFor();
    });
  });

  test('Runs the requested number of iterations without a data file', async ({ page }) => {
    const runner = buildRunnerLocators(page);

    await openRunnerTab(page, COLLECTION_NAME);

    await test.step('Run two iterations', async () => {
      await runner.iterationCountInput().fill('2');
      await runner.runCollectionButton().click();
      await runner.runAgainButton().waitFor();
    });

    await test.step('Verify the requests ran twice, with no iteration data', async () => {
      await expect(runner.iterationTitles()).toHaveText(['Iteration 1 of 2', 'Iteration 2 of 2']);
      await expect(runner.resultItems()).toHaveCount(2);
      await expect(runner.passedTestRows()).toHaveText(['iteration 1 of 2: no data', 'iteration 2 of 2: no data']);
      await expect(runner.failedTestRows()).toHaveCount(0);
    });
  });
});
