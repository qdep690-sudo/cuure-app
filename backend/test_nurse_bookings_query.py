import sqlite3

conn = sqlite3.connect('hospital.db')
cursor = conn.cursor()

# Test the query that the backend will use
phone = '8904613730'
cursor.execute('SELECT * FROM nurse_bookings WHERE patient_phone = ?', (phone,))
cols = [description[0] for description in cursor.description]
rows = cursor.fetchall()

print(f'Nurse bookings columns: {cols}')
print(f'Nurse bookings for phone {phone}:')
for r in rows:
    print(f'  {r}')

# Also get nurse name
cursor.execute('''
SELECT nb.*, n.name as nurse_name 
FROM nurse_bookings nb
LEFT JOIN nurses n ON nb.nurse_id = n.id
WHERE nb.patient_phone = ?
''', (phone,))

cols = [description[0] for description in cursor.description]
rows = cursor.fetchall()
print(f'\nWith nurse names:')
print(f'Columns: {cols}')
for r in rows:
    print(f'  {r}')

conn.close()
