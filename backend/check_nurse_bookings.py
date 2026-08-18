import sqlite3

conn = sqlite3.connect('hospital.db')
cursor = conn.cursor()

# Check nurse_bookings table (correct name)
try:
    cursor.execute('SELECT * FROM nurse_bookings LIMIT 10')
    cols = [description[0] for description in cursor.description]
    rows = cursor.fetchall()
    print(f'nurse_bookings table columns: {cols}')
    print(f'nurse_bookings count: {len(rows)}')
    if rows:
        print('\nSample records:')
        for r in rows:
            print(f'  {r}')
    else:
        print('No nursing bookings found!')
except Exception as e:
    print(f'Error: {e}')

conn.close()
