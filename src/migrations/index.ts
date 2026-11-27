import * as migration_20261127_185956_initial from './20261127_185956_initial';

export const migrations = [
  {
    up: migration_20261127_185956_initial.up,
    down: migration_20261127_185956_initial.down,
    name: '20261127_185956_initial'
  },
];
