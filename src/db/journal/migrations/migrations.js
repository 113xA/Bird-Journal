// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_abandoned_matthew_murdock.sql';
import m0001 from './0001_concerned_roland_deschain.sql';
import m0002 from './0002_name_mapping_time.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002
    }
  }
  