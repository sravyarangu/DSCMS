import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
      reject(new Error('Run this command in an interactive terminal so the password can be entered privately.'));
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
        reject(new Error('Admin creation cancelled.'));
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

async function createAdmin() {
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    await connectDatabase();
    const userId = (await prompt.question('Admin User ID: ')).trim();
    const name = (await prompt.question('Admin name: ')).trim();
    const enteredUsername = (await prompt.question('Admin username (blank to use User ID): ')).trim();
    const username = (enteredUsername || userId).toLowerCase();
    const email = (await prompt.question('Admin email: ')).trim().toLowerCase();
    const password = await askHidden('Password (minimum 12 characters): ');
    if (!userId || !name || !username || !email || password.length < 12) {
      throw new Error('User ID, name, username and email are required; password must be at least 12 characters.');
    }
    const existing = await User.findOne({ $or: [{ userId }, { username }, { email }] });
    if (existing) throw new Error('A user with that User ID, username or email already exists.');
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({ userId, username, name, email, passwordHash, role: 'Administrative', isActive: true });
    console.log('Administrative user created.');
  } finally {
    prompt.close();
    await mongoose.disconnect();
  }
}

createAdmin().catch((error) => {
  console.error(`Admin creation failed: ${error.message}`);
  process.exitCode = 1;
});
