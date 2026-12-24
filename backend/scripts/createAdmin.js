require('dotenv').config();
const mongoose = require('mongoose');
const Admin = require('../models/Admin');

async function createAdmin() {
  const { MONGODB_URI, INITIAL_ADMIN_PASSWORD } = process.env;
  if (!MONGODB_URI || !INITIAL_ADMIN_PASSWORD || INITIAL_ADMIN_PASSWORD.length < 12) {
    throw new Error('Set MONGODB_URI and a private INITIAL_ADMIN_PASSWORD of at least 12 characters.');
  }

  await mongoose.connect(MONGODB_URI);
  if (await Admin.exists({ username: 'admin' })) {
    console.log('The admin account already exists.');
    return;
  }
  await Admin.create({
    username: 'admin',
    email: 'admin@jayambeconstruction.com',
    password: INITIAL_ADMIN_PASSWORD,
    role: 'super-admin'
  });
  console.log('Admin account created.');
}

createAdmin().catch(() => {
  console.error('Admin setup failed. Check the database connection and initial password configuration.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
