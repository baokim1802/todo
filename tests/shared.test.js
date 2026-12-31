// The diary has copies of some files from here, and the other way round. This finds copies that were changed or forgotten.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { DIARY, isDifferent, sharedFiles } from '../scripts/share.js';

test('the files that the diary and this app share are the same', { skip: existsSync(DIARY) ? false : 'the diary is not in the folder next to this one' }, () => {
  assert.deepEqual(sharedFiles().filter(isDifferent).map(({ to }) => to), [], 'run: npm run share');
});
