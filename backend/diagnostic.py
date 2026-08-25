#!/usr/bin/env python3
"""
CUURE App Backend Diagnostic Script
Checks backend configuration, database status, and API endpoints
Run this on EC2 to diagnose the issue
"""

import subprocess
import sys
import json
from pathlib import Path

def run_cmd(cmd, shell=False):
    """Run command and return output"""
    try:
        result = subprocess.run(
            cmd if shell else cmd.split(),
            capture_output=True,
            text=True,
            shell=shell,
            timeout=5
        )
        return result.stdout.strip(), result.returncode
    except Exception as e:
        return str(e), 1

def check_env():
    """Check .env configuration"""
    print("\n=== 1. CHECKING .ENV CONFIGURATION ===")
    env_path = Path(".env")
    if not env_path.exists():
        print("❌ .env file NOT FOUND")
        return False
    
    with open(env_path) as f:
        content = f.read()
    
    if "DATABASE_URL" in content:
        db_url = [line for line in content.split("\n") if line.startswith("DATABASE_URL")][0]
        print(f"✓ {db_url}")
    else:
        print("❌ DATABASE_URL not configured in .env")
        return False
    
    return True

def check_database():
    """Check if SQLite database exists and has data"""
    print("\n=== 2. CHECKING DATABASE ===")
    
    db_path = Path("hospital.db")
    if not db_path.exists():
        print("❌ hospital.db NOT FOUND in current directory")
        return False
    
    print(f"✓ Database file exists: {db_path.absolute()}")
    print(f"  Size: {db_path.stat().st_size} bytes")
    
    # Check tables
    cmd = f'sqlite3 hospital.db ".tables"'
    output, code = run_cmd(cmd, shell=True)
    if code == 0:
        tables = output.split()
        print(f"✓ Database tables: {', '.join(sorted(tables))}")
    else:
        print(f"❌ Could not read database: {output}")
        return False
    
    # Count doctors
    cmd = 'sqlite3 hospital.db "SELECT COUNT(*) FROM doctors;"'
    count_output, code = run_cmd(cmd, shell=True)
    if code == 0:
        count = int(count_output.strip())
        if count == 0:
            print(f"❌ NO DOCTORS in database (count=0)")
            print("   → Run: python seed_doctors.py")
            return False
        else:
            print(f"✓ Doctors in database: {count}")
            # Show first 2 doctors
            cmd = 'sqlite3 hospital.db "SELECT id, name, specialization FROM doctors LIMIT 2;"'
            names, _ = run_cmd(cmd, shell=True)
            for line in names.split("\n"):
                if line:
                    print(f"  - {line}")
    
    # Count nurses
    cmd = 'sqlite3 hospital.db "SELECT COUNT(*) FROM nurses;"'
    count_output, code = run_cmd(cmd, shell=True)
    if code == 0:
        count = int(count_output.strip())
        if count == 0:
            print(f"❌ NO NURSES in database (count=0)")
        else:
            print(f"✓ Nurses in database: {count}")
    
    return True

def check_fastapi():
    """Check if FastAPI backend is running"""
    print("\n=== 3. CHECKING FASTAPI ===")
    
    try:
        import requests
        
        # Check health endpoint
        print("Testing: GET http://localhost:8000/health")
        response = requests.get("http://localhost:8000/health", timeout=3)
        if response.status_code == 200:
            print(f"✓ Health endpoint works: {response.json()}")
        else:
            print(f"❌ Health endpoint returned {response.status_code}")
            return False
        
        # Check doctors endpoint
        print("\nTesting: GET http://localhost:8000/api/doctors")
        response = requests.get("http://localhost:8000/api/doctors", timeout=3)
        if response.status_code == 200:
            data = response.json()
            doctors_count = len(data.get("doctors", []))
            if doctors_count == 0:
                print(f"❌ Doctors endpoint returned empty list")
                print("   → Database is likely empty, run: python seed_doctors.py")
                return False
            else:
                print(f"✓ Doctors endpoint returned {doctors_count} doctors")
                return True
        else:
            print(f"❌ Doctors endpoint returned {response.status_code}")
            print(f"   Response: {response.text[:200]}")
            return False
            
    except requests.exceptions.ConnectionError:
        print("❌ Cannot connect to FastAPI (http://localhost:8000)")
        print("   → Is FastAPI running? Check: systemctl status cuure-backend.service")
        return False
    except ImportError:
        print("⚠️  requests module not installed, skipping FastAPI checks")
        print("   → Install: pip install requests")
        return None

def check_nginx():
    """Check if Nginx is properly configured"""
    print("\n=== 4. CHECKING NGINX (via public IP) ===")
    
    try:
        import requests
        
        # Get EC2 public IP from instance metadata (if available)
        # This is a fallback check
        print("⚠️  Note: Run this on EC2 machine for accurate Nginx check")
        print("   From remote machine, test: curl https://api.cuurehealth.co.in/api/doctors")
        print("   Should return: {\"doctors\": [list of doctors]}")
        
        return None
        
    except ImportError:
        pass

def main():
    """Run all diagnostic checks"""
    print("=" * 60)
    print("CUURE APP - BACKEND DIAGNOSTIC SCRIPT")
    print("=" * 60)
    
    # Check current directory
    if not Path("seed_doctors.py").exists():
        print("\n❌ ERROR: seed_doctors.py not found in current directory")
        print("Please run this script from the backend directory:")
        print("  cd /path/to/cuure-app/backend")
        print("  python diagnostic.py")
        sys.exit(1)
    
    results = {
        "env": check_env(),
        "database": check_database(),
        "fastapi": check_fastapi(),
    }
    
    check_nginx()
    
    print("\n" + "=" * 60)
    print("DIAGNOSIS SUMMARY")
    print("=" * 60)
    
    # Determine issue
    if results["database"] is False:
        print("\n🔴 DATABASE IS EMPTY")
        print("\nFIX: Run the seed script")
        print("  python seed_doctors.py")
        print("\nThen restart the backend:")
        print("  sudo systemctl restart cuure-backend.service")
        
    elif results["fastapi"] is False:
        print("\n🔴 FASTAPI NOT RESPONDING")
        print("\nFIX: Start the backend service")
        print("  sudo systemctl start cuure-backend.service")
        print("\nOr run manually:")
        print("  python -m uvicorn main:app --host 0.0.0.0 --port 8000")
        
    elif all(results.values()):
        print("\n🟢 ALL CHECKS PASSED")
        print("\nYour backend is working correctly!")
        print("If frontend still shows no data:")
        print("  1. Check frontend .env: EXPO_PUBLIC_API_BASE_URL=https://api.cuurehealth.co.in/api")
        print("  2. Restart the Expo app or rebuild it")
        print("  3. Check browser console for any API errors")
    else:
        print("\n🟡 SOME CHECKS FAILED")
        print("\nPlease fix the issues above and re-run this diagnostic")

if __name__ == "__main__":
    main()
