import 'dotenv/config';
import app from './app.js';
import { connectDatabase } from './config/db.js';
import { startInventoryAlertMonitor } from './services/inventoryAlertService.js';

const port = Number(process.env.PORT || 5000);

async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('Set JWT_SECRET to a random value of at least 32 characters.');
  }
  await connectDatabase();
  startInventoryAlertMonitor();
  app.listen(port, () => console.log(`DSCMS API listening on port ${port}.`));
}

startServer().catch((error) => {
  console.error('Unable to start DSCMS API:', error.message);
  process.exitCode = 1;
});
