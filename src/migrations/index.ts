import * as migration_20261106_101026_foundation from './20261106_101026_foundation';
import * as migration_20261106_220538_newsroom_workflow from './20261106_220538_newsroom_workflow';
import * as migration_20261106_221546_public_media_eligibility from './20261106_221546_public_media_eligibility';
import * as migration_20261113_112619 from './20261113_112619';
import * as migration_20261126_111253_index_magazine from './20261126_111253_index_magazine';
import * as migration_20261126_231117_writer_applications from './20261126_231117_writer_applications';
import * as migration_20261127_010513_index_page from './20261127_010513_index_page';
import * as migration_20261201_003603_call_it from './20261201_003603_call_it';
import * as migration_20261201_074213_call_it_scenes from './20261201_074213_call_it_scenes';
import * as migration_20261209_140000_the_grid from './20261209_140000_the_grid';
import * as migration_20261216_120000_the_index_people from './20261216_120000_the_index_people';
import * as migration_20261216_130000_index_photos from './20261216_130000_index_photos';

export const migrations = [
  {
    up: migration_20261106_101026_foundation.up,
    down: migration_20261106_101026_foundation.down,
    name: '20261106_101026_foundation',
  },
  {
    up: migration_20261106_220538_newsroom_workflow.up,
    down: migration_20261106_220538_newsroom_workflow.down,
    name: '20261106_220538_newsroom_workflow',
  },
  {
    up: migration_20261106_221546_public_media_eligibility.up,
    down: migration_20261106_221546_public_media_eligibility.down,
    name: '20261106_221546_public_media_eligibility',
  },
  {
    up: migration_20261113_112619.up,
    down: migration_20261113_112619.down,
    name: '20261113_112619',
  },
  {
    up: migration_20261126_111253_index_magazine.up,
    down: migration_20261126_111253_index_magazine.down,
    name: '20261126_111253_index_magazine',
  },
  {
    up: migration_20261126_231117_writer_applications.up,
    down: migration_20261126_231117_writer_applications.down,
    name: '20261126_231117_writer_applications',
  },
  {
    up: migration_20261127_010513_index_page.up,
    down: migration_20261127_010513_index_page.down,
    name: '20261127_010513_index_page',
  },
  {
    up: migration_20261201_003603_call_it.up,
    down: migration_20261201_003603_call_it.down,
    name: '20261201_003603_call_it',
  },
  {
    up: migration_20261201_074213_call_it_scenes.up,
    down: migration_20261201_074213_call_it_scenes.down,
    name: '20261201_074213_call_it_scenes'
  },
  {
    up: migration_20261209_140000_the_grid.up,
    down: migration_20261209_140000_the_grid.down,
    name: '20261209_140000_the_grid'
  },
  {
    up: migration_20261216_120000_the_index_people.up,
    down: migration_20261216_120000_the_index_people.down,
    name: '20261216_120000_the_index_people'
  },
  {
    up: migration_20261216_130000_index_photos.up,
    down: migration_20261216_130000_index_photos.down,
    name: '20261216_130000_index_photos'
  },
];
