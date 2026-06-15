const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function deepCheck() {
  // Check if booking_id column exists in schedule_enrollments
  try {
    const r = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'schedule_enrollments' AND table_schema = 'public'
      ORDER BY ordinal_position
    `);
    console.log('=== schedule_enrollments columns ===');
    r.rows.forEach(c => console.log(` - ${c.column_name} (${c.data_type})`));
    const hasBookingId = r.rows.some(c => c.column_name === 'booking_id');
    console.log('\nbooking_id column EXISTS?', hasBookingId);
  } catch(e) {
    console.error('Error:', e.message);
  }

  // Test getAllBookings query with booking_id reference
  try {
    const r = await pool.query(`
      SELECT b.id
      FROM bookings b
      LEFT JOIN users u ON b.user_id = u.id
      LEFT JOIN courses c ON b.course_id = c.id
      LEFT JOIN branches br ON b.branch_id = br.id
      ORDER BY b.created_at DESC LIMIT 5
    `);
    console.log('\n✅ Basic bookings join query OK:', r.rows.length, 'rows');
  } catch(e) {
    console.error('\n❌ Basic bookings join query FAILED:', e.message);
  }

  // Test with schedule_enrollments join (booking_id reference)
  try {
    const r = await pool.query(`
      SELECT b.id,
        (
          SELECT json_agg(
            json_build_object('date', ss.date, 'end_date', ss.end_date, 'type', ss.type, 'time_range', ss.time_range)
            ORDER BY ss.date ASC
          )
          FROM schedule_enrollments se
          JOIN schedule_slots ss ON se.slot_id = ss.id
          WHERE 
            se.booking_id = b.id OR
            (se.booking_id IS NULL AND se.student_id = b.user_id AND se.enrollment_status NOT IN ('cancelled', 'no-show'))
        ) as schedule_details
      FROM bookings b
      LIMIT 5
    `);
    console.log('\n✅ schedule_enrollments booking_id reference query OK');
  } catch(e) {
    console.error('\n❌ schedule_enrollments booking_id reference FAILED:', e.message);
  }

  // Check if feedbacks table exists
  try {
    const r = await pool.query("SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'feedbacks' AND table_schema = 'public'");
    console.log('\nfeedbacks table exists?', r.rows[0].count > 0);
  } catch(e) {
    console.error('feedbacks check error:', e.message);
  }

  // Check users table for permissions column
  try {
    const r = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'permissions'");
    console.log('users.permissions column exists?', r.rows.length > 0);
  } catch(e) {
    console.error('permissions check error:', e.message);
  }

  await pool.end();
}

deepCheck();
