import json
from app.db.database import SessionLocal
from app.models.doctor import Doctor

db = SessionLocal()
try:
    # Get only the 8 main seeded doctors
    main_doctor_ids = ["doc-1", "doc-2", "doc-3", "doc-4", "doc-5", "doc-6", "doc-7", "doc-8"]
    doctors = db.query(Doctor).filter(Doctor.id.in_(main_doctor_ids)).order_by(Doctor.id).all()

    # Service area display names (slug -> display name)
    area_display = {
        "mysuru-city-center": "Mysuru City Center",
        "mandi-mohalla": "Mandi Mohalla",
        "vijayanagar": "Vijayanagar",
        "vidyaranyapuram": "Vidyaranyapuram",
        "jp-nagar": "JP Nagar",
        "dattagalli": "Dattagalli",
        "kuvempu-nagar": "Kuvempu Nagar",
        "siddhartha-layout": "Siddhartha Layout",
        "jayalakshmipuram": "Jayalakshmipuram",
        "saraswathipuram": "Saraswathipuram",
        "hebbal": "Hebbal",
        "bannur-road": "Bannur Road",
        "bogadi": "Bogadi",
        "hootagalli": "Hootagalli",
        "hebbal-industrial-area": "Hebbal Industrial Area",
    }

    print("\n" + "="*100)
    print("DOCTOR SERVICE AREA ASSIGNMENTS")
    print("="*100 + "\n")

    # Print table header
    print(f"{'Doctor ID':<10} {'Doctor Name':<20} {'Specialization':<20} {'Service Areas':<50}")
    print("-" * 100)

    for doc in doctors:
        service_areas = json.loads(doc.service_areas)
        area_names = [area_display.get(area, area) for area in service_areas]
        areas_str = ", ".join(area_names)

        print(f"{doc.id:<10} {doc.name:<20} {doc.specialization:<20} {areas_str:<50}")

    print("\n" + "="*100)
    print("SERVICE AREA COVERAGE SUMMARY")
    print("="*100 + "\n")

    # Build area -> doctors mapping
    area_to_doctors = {}
    for doc in doctors:
        service_areas = json.loads(doc.service_areas)
        for area in service_areas:
            if area not in area_to_doctors:
                area_to_doctors[area] = []
            area_to_doctors[area].append(doc.id)

    # Print coverage
    print(f"{'Service Area':<30} {'Number of Doctors':<20} {'Doctors':<50}")
    print("-" * 100)

    for area_slug in sorted(area_to_doctors.keys()):
        doctors_in_area = area_to_doctors[area_slug]
        doctor_ids = ", ".join(doctors_in_area)
        area_name = area_display.get(area_slug, area_slug)
        print(f"{area_name:<30} {len(doctors_in_area):<20} {doctor_ids:<50}")

    print("\n" + "="*100)

finally:
    db.close()
