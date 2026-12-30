import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';

async function migrateLegacyUsers() {
  if (process.env.RUN_USER_SCHEMA_MIGRATION !== 'true') {
    throw new Error('Set RUN_USER_SCHEMA_MIGRATION=true to run this one-time user migration.');
  }
  try {
    await connectDatabase();
    await User.init();
    const users = await User.collection.find({})
      .project({ userId: 1, username: 1, department: 1, section: 1, assignedSystems: 1, assignedSubSystems: 1, designation: 1, phone: 1, isActive: 1 })
      .toArray();
    const usernames = new Map();
    for (const user of users) {
      const username = String(user.username || user.userId || '').trim().toLowerCase();
      if (!username || (usernames.has(username) && String(usernames.get(username)) !== String(user._id))) {
        throw new Error('Existing accounts contain missing or duplicate usernames; no records were changed.');
      }
      usernames.set(username, user._id);
    }

    const operations = users.map((user) => {
      const department = user.department || user.section || '';
      return {
        updateOne: {
          filter: { _id: user._id },
          update: {
            $set: {
              username: String(user.username || user.userId).trim().toLowerCase(),
              department,
              section: department,
              assignedSystems: Array.isArray(user.assignedSystems) ? user.assignedSystems : [],
              assignedSubSystems: Array.isArray(user.assignedSubSystems) ? user.assignedSubSystems : [],
              designation: user.designation || '',
              phone: user.phone || '',
              isActive: user.isActive !== false,
            },
          },
        },
      };
    });
    if (operations.length) await User.collection.bulkWrite(operations, { ordered: true });
    console.log(`Migrated ${operations.length} user record(s).`);
  } finally {
    await mongoose.disconnect();
  }
}

migrateLegacyUsers().catch((error) => {
  console.error(`User migration failed: ${error.message}`);
  process.exitCode = 1;
});
