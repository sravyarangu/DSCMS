import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import SubsystemMaster from '../models/SubsystemMaster.js';
import SystemMaster from '../models/SystemMaster.js';
import { normalizeMasterValue } from '../utils/normalizeMasterValue.js';

function assertDevelopmentDatabase() {
  const uri = process.env.MONGODB_URI;
  if (process.env.NODE_ENV !== 'development'
    || process.env.ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA !== 'true'
    || !uri) {
    throw new Error('Set NODE_ENV=development and ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA=true to run this script.');
  }
  const parsedUri = new URL(uri.replace(/^mongodb\+srv:/, 'https:').replace(/^mongodb:/, 'http:'));
  const databaseName = decodeURIComponent(parsedUri.pathname.split('/').filter(Boolean)[0] || '');
  if (!/(development|dev|test)/i.test(databaseName)) {
    throw new Error('Refusing to seed Control Systems masters unless the MongoDB database name contains dev, development, or test.');
  }
}

async function seedControlSystemMasters() {
  assertDevelopmentDatabase();
  try {
    await connectDatabase();
    const systemName = 'Control system';
    const normalizedSystemName = normalizeMasterValue(systemName);
    let system = await SystemMaster.findOne({ normalizedName: normalizedSystemName });
    if (!system) {
      system = await SystemMaster.create({ name: systemName });
      console.log(`Created pending System master "${system.name}".`);
    } else {
      console.log(`Skipped existing System master "${system.name}" (${system.approvalStatus}).`);
    }

    const subsystemName = 'Cryo';
    const normalizedSubsystemName = normalizeMasterValue(subsystemName);
    const subsystem = await SubsystemMaster.findOne({
      system: system._id,
      normalizedName: normalizedSubsystemName,
    });
    if (!subsystem) {
      await SubsystemMaster.create({ system: system._id, name: subsystemName });
      console.log(`Created pending Subsystem master "${subsystemName}" under "${system.name}".`);
    } else {
      console.log(`Skipped existing Subsystem master "${subsystem.name}" under "${system.name}" (${subsystem.approvalStatus}).`);
    }
    console.log('Approve both master records through the Administrative master-data screen before importing against them.');
  } finally {
    await mongoose.disconnect();
  }
}

seedControlSystemMasters().catch((error) => {
  console.error(`Control Systems master seeding failed: ${error.message}`);
  process.exitCode = 1;
});
