import * as migration_20261127_185956_initial from './20261127_185956_initial';
import * as migration_20261128_060947_blob_object_key from './20261128_060947_blob_object_key';

export const migrations = [
  {
    up: migration_20261127_185956_initial.up,
    down: migration_20261127_185956_initial.down,
    name: '20261127_185956_initial',
  },
  {
    up: migration_20261128_060947_blob_object_key.up,
    down: migration_20261128_060947_blob_object_key.down,
    name: '20261128_060947_blob_object_key'
  },
];
