import { initSchema } from './db.mjs';
import { seedIfEmpty } from './seed.mjs';

initSchema();
const seeded = seedIfEmpty();
console.log(seeded ? 'Seeded KisanSetu v2.0 database.' : 'Database already contains data.');
