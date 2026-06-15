const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function checkDashboard() {
  console.log('Connecting to DB:', process.env.DB_HOST, process.env.DB_NAME);

  // Check tables
  try {
    const tables = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
    console.log('\n=== TABLES ===');
    tables.rows.forEach(r => console.log(' -', r.table_name));
  } catch(e) {
    console.error('Tables error:', e.message);
  }

  // Check bookings columns
  try {
    const cols = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'bookings' AND table_schema = 'public' ORDER BY ordinal_position");
    console.log('\n=== BOOKINGS COLUMNS ===');
    cols.rows.forEach(r => console.log(` - ${r.column_name} (${r.data_type})`));
  } catch(e) {
    console.error('Bookings columns error:', e.message);
  }

  // Check schedule_enrollments columns
  try {
    const cols = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'schedule_enrollments' AND table_schema = 'public' ORDER BY ordinal_position");
    console.log('\n=== SCHEDULE_ENROLLMENTS COLUMNS ===');
    cols.rows.forEach(r => console.log(` - ${r.column_name} (${r.data_type})`));
  } catch(e) {
    console.error('schedule_enrollments columns error:', e.message);
  }

  // Test the exact dashboard stats query
  console.log('\n=== TESTING getDashboardStats QUERIES ===');

  // Students query
  try {
    const r = await pool.query(`SELECT COUNT(DISTINCT student_id) as total FROM (
      SELECT user_id as student_id FROM bookings WHERE status IN ('confirmed', 'completed', 'paid', 'collectable')
      UNION
      SELECT student_id FROM schedule_enrollments WHERE enrollment_status IN ('enrolled', 'completed')
    ) combined`);
    console.log('✅ Students query OK:', r.rows[0].total);
  } catch(e) {
    console.error('❌ Students query FAILED:', e.message);
  }

  // Revenue query
  try {
    const r = await pool.query(`SELECT COALESCE(SUM(total_amount), 0) as total FROM bookings 
      WHERE status IN ('confirmed', 'completed', 'paid', 'collectable') 
      AND EXTRACT(MONTH FROM created_at) = EXTRACT(MONTH FROM CURRENT_DATE)
      AND EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM CURRENT_DATE)`);
    console.log('✅ Revenue query OK:', r.rows[0].total);
  } catch(e) {
    console.error('❌ Revenue query FAILED:', e.message);
  }

  // Pending query
  try {
    const r = await pool.query("SELECT COUNT(*) as total FROM bookings WHERE status = 'pending'");
    console.log('✅ Pending query OK:', r.rows[0].total);
  } catch(e) {
    console.error('❌ Pending query FAILED:', e.message);
  }

  // Today enrollments query
  try {
    const r = await pool.query(`SELECT COUNT(*) as total FROM (
      SELECT id FROM bookings WHERE created_at >= CURRENT_DATE AND created_at < CURRENT_DATE + INTERVAL '1 day'
      UNION ALL
      SELECT id FROM schedule_enrollments WHERE created_at >= CURRENT_DATE AND created_at < CURRENT_DATE + INTERVAL '1 day'
    ) combined`);
    console.log('✅ Today enrollments query OK:', r.rows[0].total);
  } catch(e) {
    console.error('❌ Today enrollments query FAILED:', e.message);
  }

  // Walk-ins query
  try {
    const r = await pool.query(`SELECT COUNT(*) as total FROM bookings 
      WHERE enrollment_type = 'walk-in'
      AND EXTRACT(MONTH FROM created_at) = EXTRACT(MONTH FROM CURRENT_DATE)
      AND EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM CURRENT_DATE)`);
    console.log('✅ Walk-ins query OK:', r.rows[0].total);
  } catch(e) {
    console.error('❌ Walk-ins query FAILED:', e.message);
  }

  await pool.end();
}

checkDashboard();
