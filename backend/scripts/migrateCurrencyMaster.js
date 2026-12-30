import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Currency from '../models/Currency.js';

async function migrateCurrencyIndexes() {
  if (process.env.ALLOW_CURRENCY_MASTER_INDEX_MIGRATION !== 'true') {
    throw new Error('Set ALLOW_CURRENCY_MASTER_INDEX_MIGRATION=true after backing up the database.');
  }
  try {
    await connectDatabase();
    let indexes = [];
    try {
      indexes = await Currency.collection.indexes();
    } catch (error) {
      if (error.code !== 26 && error.codeName !== 'NamespaceNotFound') throw error;
    }
    for (const index of indexes) {
      const keys = Object.entries(index.key || {});
      if (index.unique && keys.length === 1 && keys[0][0] === 'code' && keys[0][1] === 1) {
        await Currency.collection.dropIndex(index.name);
        console.log(`Dropped legacy unique currency-code index "${index.name}".`);
      }
    }
    await Currency.createIndexes();
    console.log('Created currency-code and unique country-currency indexes. Currency documents and Purchase Order references were not changed.');
  } finally {
    await mongoose.disconnect();
  }
}

migrateCurrencyIndexes().catch((error) => {
  console.error(`Currency master index migration failed: ${error.message}`);
  process.exitCode = 1;
});
