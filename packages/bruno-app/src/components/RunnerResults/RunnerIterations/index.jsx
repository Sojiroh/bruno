import React from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { IconX } from '@tabler/icons';
import { browseFiles, loadRunnerDataFile } from 'providers/ReduxStore/slices/collections/actions';
import { formatIpcError } from 'utils/common/error';
import path from 'utils/common/path';
import Button from 'ui/Button/index';

const DATA_FILE_FILTERS = [{ name: 'Data Files', extensions: ['csv', 'json'] }];

const RunnerIterations = ({ iterationCount, onIterationCountChange, dataFile, onDataFileChange }) => {
  const dispatch = useDispatch();

  const selectDataFile = async () => {
    try {
      const filePaths = await dispatch(browseFiles(DATA_FILE_FILTERS, []));
      if (!filePaths || !filePaths.length) {
        return;
      }

      const rows = await dispatch(loadRunnerDataFile(filePaths[0]));
      onDataFileChange({ path: filePaths[0], rowCount: rows.length });
    } catch (error) {
      toast.error(formatIpcError(error) || 'Failed to read the data file');
    }
  };

  return (
    <>
      <label>Number of iterations</label>
      <input
        type="number"
        min="1"
        className="block textbox w-full mt-2"
        placeholder={dataFile ? `${dataFile.rowCount} (one per row of the data file)` : '1'}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck="false"
        data-testid="runner-iteration-count-input"
        value={iterationCount}
        onChange={(e) => onIterationCountChange(e.target.value)}
      />

      <label className="block mt-4">Data file (CSV or JSON)</label>
      {dataFile ? (
        <div className="flex items-center gap-2 mt-2" data-testid="runner-data-file">
          <span className="truncate" title={dataFile.path}>
            {path.basename(dataFile.path)}
          </span>
          <span className="text-muted flex-shrink-0">
            {dataFile.rowCount} {dataFile.rowCount === 1 ? 'row' : 'rows'}
          </span>
          <button
            type="button"
            className="p-1 rounded hover-bg-surface cursor-pointer flex items-center justify-center flex-shrink-0"
            title="Remove data file"
            aria-label="Remove data file"
            onClick={() => onDataFileChange(null)}
          >
            <IconX size={14} strokeWidth={1.5} />
          </button>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="filled"
          color="secondary"
          className="mt-2"
          data-testid="runner-data-file-select"
          onClick={selectDataFile}
        >
          Select file
        </Button>
      )}
      <div className="text-muted mt-2">
        Each row is one iteration. Use its columns as {'{{variables}}'} in requests, or read them in scripts
        with bru.runner.iterationData.
      </div>
    </>
  );
};

export default RunnerIterations;
