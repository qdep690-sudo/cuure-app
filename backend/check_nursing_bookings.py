import sqlite3

conn = sqlite3.connect('hospital.db')
cursor = conn.cursor()

# Get all tables
cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = cursor.fetchall()
print('All tables:')
for t in tables:
    print(f'  {t[0]}')

print('\n--- Checking for nursing bookings ---')
# Check for nursing_booking or similar table
cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%booking%' OR name LIKE '%nurse%'")
nursing_tables = cursor.fetchall()
print('Nursing-related tables:', nursing_tables)

# Try to get nursing bookings
try:
    cursor.execute('SELECT * FROM nursing_booking LIMIT 5')
    cols = [description[0] for description in cursor.description]
    rows = cursor.fetchall()
    print(f'\nNursing bookings table columns: {cols}')
    print(f'Nursing bookings count: {len(rows)}')
    if rows:
        print('Sample records:')
        for r in rows:
            print(f'  {r}')
except Exception as e:
    print(f'Error checking nursing_booking: {e}')

conn.close()
