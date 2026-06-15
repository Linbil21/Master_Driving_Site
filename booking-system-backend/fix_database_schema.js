/**
 * fix_database_schema.js
 * 
 * Fixes the following missing DB schema elements:
 *  1. schedule_enrollments.booking_id  — required by getAllBookings query
 *  2. feedbacks table                  — required by feedbackController
 *  3. users.permissions (JSONB)        — required by admin user management
 */

const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function fixDatabaseSchema() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    console.log('🔧 Starting database schema fix...\n');

    // -----------------------------------------------------------
    // FIX 1: Add booking_id column to schedule_enrollments
    // -----------------------------------------------------------
    const bookingIdExists = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'schedule_enrollments'
        AND table_schema = 'public'
        AND column_name = 'booking_id'
    `);

    if (bookingIdExists.rows.length === 0) {
      await client.query(`
        ALTER TABLE schedule_enrollments
        ADD COLUMN booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE
      `);
      console.log('✅ FIX 1: Added booking_id column to schedule_enrollments');
    } else {
      console.log('✔️  FIX 1: booking_id column already exists in schedule_enrollments');
    }

    // -----------------------------------------------------------
    // FIX 2: Create feedbacks table
    // -----------------------------------------------------------
    const feedbacksExists = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'feedbacks' AND table_schema = 'public'
    `);

    if (feedbacksExists.rows.length === 0) {
      await client.query(`
        CREATE TABLE feedbacks (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
          rating INTEGER CHECK (rating >= 1 AND rating <= 5),
          comment TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log('✅ FIX 2: Created feedbacks table');
    } else {
      console.log('✔️  FIX 2: feedbacks table already exists');
    }

    // -----------------------------------------------------------
    // FIX 3: Add permissions column to users table
    // -----------------------------------------------------------
    const permissionsExists = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'users'
        AND table_schema = 'public'
        AND column_name = 'permissions'
    `);

    if (permissionsExists.rows.length === 0) {
      await client.query(`
        ALTER TABLE users
        ADD COLUMN permissions JSONB DEFAULT '[]'::jsonb
      `);
      await client.query(`
        UPDATE users SET permissions = '[]'::jsonb WHERE permissions IS NULL
      `);
      console.log('✅ FIX 3: Added permissions column to users table');
    } else {
      console.log('✔️  FIX 3: permissions column already exists in users');
    }

    // -----------------------------------------------------------
    // FIX 4: Ensure avatar column exists on users (used by updateUser)
    // -----------------------------------------------------------
    const avatarExists = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'users'
        AND table_schema = 'public'
        AND column_name = 'avatar'
    `);

    if (avatarExists.rows.length === 0) {
      await client.query(`ALTER TABLE users ADD COLUMN avatar TEXT`);
      console.log('✅ FIX 4: Added avatar column to users table');
    } else {
      console.log('✔️  FIX 4: avatar column already exists in users');
    }

    // -----------------------------------------------------------
    // FIX 5: Ensure branch_prices column exists on courses
    // -----------------------------------------------------------
    const branchPricesExists = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'courses'
        AND table_schema = 'public'
        AND column_name = 'branch_prices'
    `);

    if (branchPricesExists.rows.length === 0) {
      await client.query(`ALTER TABLE courses ADD COLUMN branch_prices JSONB`);
      console.log('✅ FIX 5: Added branch_prices column to courses table');
    } else {
      console.log('✔️  FIX 5: branch_prices column already exists in courses');
    }

    // -----------------------------------------------------------
    // FIX 6: Ensure users.role CHECK constraint includes super_admin
    // -----------------------------------------------------------
    await client.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`);
    await client.query(`
      ALTER TABLE users ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin', 'staff', 'student', 'walkin_student', 'super_admin'))
    `);
    console.log('✅ FIX 6: Updated users role CHECK constraint to include super_admin');

    await client.query('COMMIT');
    console.log('\n🎉 All database fixes applied successfully!');

    // -----------------------------------------------------------
    // Verify fixes
    // -----------------------------------------------------------
    console.log('\n📋 Verification:\n');

    const verifySE = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'schedule_enrollments' AND table_schema = 'public'
      ORDER BY ordinal_position
    `);
    console.log('schedule_enrollments columns:', verifySE.rows.map(r => r.column_name).join(', '));

    const verifyUsers = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'users' AND table_schema = 'public'
        AND column_name IN ('permissions', 'avatar')
    `);
    console.log('users extra columns:', verifyUsers.rows.map(r => r.column_name).join(', '));

    const verifyFeedbacks = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_name = 'feedbacks' AND table_schema = 'public'
    `);
    console.log('feedbacks table exists:', verifyFeedbacks.rows.length > 0 ? 'YES ✅' : 'NO ❌');

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('\n❌ Migration FAILED — rolled back!');
    console.error('Error:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

fixDatabaseSchema().catch(() => process.exit(1));
