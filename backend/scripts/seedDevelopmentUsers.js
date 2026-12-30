import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { stdin, stdout } from 'node:process';
import { connectDatabase } from '../config/db.js';
import { ROLES } from '../config/roles.js';
import User from '../models/User.js';

const DEVELOPMENT_USERS = [
  { userId: 'ADM001', username: 'adm001', name: 'DSCMS Administrator', role: ROLES.ADMINISTRATIVE },
  { userId: 'SUP001', username: 'sup001', name: 'Control Systems Supervisor', role: ROLES.SUPERVISOR },
  { userId: 'ENG001', username: 'eng001', name: 'Control Systems Engineer 01', role: ROLES.ENGINEER },
  { userId: 'ENG002', username: 'eng002', name: 'Control Systems Engineer 02', role: ROLES.ENGINEER },
  { userId: 'APP001', username: 'app001', name: 'Control Systems Approver 01', role: ROLES.APPROVER },
  { userId: 'AUD001', username: 'aud001', name: 'DSCMS Auditor', role: ROLES.AUDITOR },
];

function assertDevelopmentDatabase() {
  const uri = process.env.MONGODB_URI;
  if (process.env.NODE_ENV !== 'development' || process.env.ALLOW_DEV_TEST_USERS !== 'true' || !uri) {
    throw new Error('Set NODE_ENV=development and ALLOW_DEV_TEST_USERS=true to run this script.');
  }
  const parsedUri = new URL(uri.replace(/^mongodb\+srv:/, 'https:').replace(/^mongodb:/, 'http:'));
  const databaseName = decodeURIComponent(parsedUri.pathname.split('/').filter(Boolean)[0] || '');
  if (!/(development|dev|test)/i.test(databaseName)) {
    throw new Error('Refusing to seed test users unless the MongoDB database name contains dev, development, or test.');
  }
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
      reject(new Error('Run this command in an interactive terminal so passwords can be entered privately.'));
      return;
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    function onData(key) {
      if (key === '\u0003') {
        cleanup();
        reject(new Error('Development user seeding cancelled.'));
      } else if (key === '\r' || key === '\n') {
        cleanup();
        stdout.write('\n');
        resolve(value);
      } else if (key === '\u0008' || key === '\u007f') {
        value = value.slice(0, -1);
      } else {
        value += key;
      }
    }
    function cleanup() {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    }
    stdin.on('data', onData);
  });
}

async function seedDevelopmentUsers() {
  assertDevelopmentDatabase();
  try {
    await connectDatabase();
    for (const testUser of DEVELOPMENT_USERS) {
      const email = `${testUser.username}@example.invalid`;
      const existing = await User.findOne({
        $or: [{ userId: testUser.userId }, { username: testUser.username }, { email }],
      });
      if (existing) {
        if (existing.userId === testUser.userId && existing.username === testUser.username && existing.role === testUser.role) {
          console.log(`Skipped existing development account ${testUser.userId}.`);
          continue;
        }
        throw new Error(`A different account conflicts with development User ID ${testUser.userId}.`);
      }

      const password = await askHidden(`Password for ${testUser.userId} (minimum 12 characters): `);
      if (password.length < 12 || password.length > 128) {
        throw new Error(`Password for ${testUser.userId} must contain between 12 and 128 characters.`);
      }
      await User.create({
        ...testUser,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        isActive: true,
        assignedSystems: [],
        assignedSubSystems: [],
      });
      console.log(`Created development account ${testUser.userId}.`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

seedDevelopmentUsers().catch((error) => {
  console.error(`Development user seeding failed: ${error.message}`);
  process.exitCode = 1;
});
