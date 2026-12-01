from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


EMPLOYEE_CSV = """employee_id,employee_name,job_role,department,skills,assigned_area,shift,shift_time,availability_status,experience_years,joining_date
TEST-EMP-001,Sample Operator,Sewing Operator,Sewing,Lockstitch,Line A,A,07:00-16:00,Available,5,2024-01-15
TEST-EMP-002,Second Operator,Sewing Operator,Sewing,Overlock,Line A,B,16:00-00:00,Available,3,2023-08-20
"""

MACHINE_CSV = """machine_id,machine_code,machine_type,department,assigned_area,machine_status,rated_capacity_units_per_shift,actual_output_units_last_shift,installation_date,last_maintenance_date,maintenance_priority
TEST-MCH-001,TEST-LOCK-01,Lockstitch,Sewing,Line A,Available,4500,3800,2025-08-12,2026-10-28,Low
"""


def test_employee_csv_preview_import_and_list():
    preview = client.post(
        "/api/resources/employees/preview",
        content=EMPLOYEE_CSV,
        headers={"Content-Type": "text/csv"},
    )

    assert preview.status_code == 200
    data = preview.json()
    assert len(data["records"]) == 2
    assert data["records"][0]["employee_id"] == "TEST-EMP-001"
    assert data["records"][0]["joining_date"] == "2024-01-15"
    assert data["errors"] == []

    imported = client.post(
        "/api/resources/employees/import",
        json={"records": data["records"]},
    )
    assert imported.status_code == 200
    assert imported.json() == {"imported_count": 2, "skipped_ids": []}

    listed = client.get("/api/resources/employees")
    assert listed.status_code == 200
    assert {record["employee_id"] for record in listed.json()} >= {
        "TEST-EMP-001",
        "TEST-EMP-002",
    }

    duplicate = client.post(
        "/api/resources/employees/import",
        json={"records": [data["records"][0]]},
    )
    assert duplicate.status_code == 200
    assert duplicate.json() == {
        "imported_count": 0,
        "skipped_ids": ["TEST-EMP-001"],
    }


def test_machine_csv_preview_and_import():
    preview = client.post(
        "/api/resources/machines/preview",
        content=MACHINE_CSV,
        headers={"Content-Type": "text/csv"},
    )

    assert preview.status_code == 200
    data = preview.json()
    assert data["errors"] == []
    assert data["records"][0]["rated_capacity_units_per_shift"] == 4500

    imported = client.post(
        "/api/resources/machines/import",
        json={"records": data["records"]},
    )
    assert imported.status_code == 200
    assert imported.json()["imported_count"] == 1
    assert client.get("/api/resources/machines").json()[0]["machine_id"] == (
        "TEST-MCH-001"
    )


def test_csv_preview_reports_row_validation_and_missing_columns():
    invalid_row = (
        EMPLOYEE_CSV.replace("TEST-EMP-001", "VALIDATION-EMP-001")
        .replace("TEST-EMP-002", "VALIDATION-EMP-002")
        .replace(",5,2024-01-15", ",-1,not-a-date", 1)
    )
    response = client.post(
        "/api/resources/employees/preview",
        content=invalid_row,
        headers={"Content-Type": "text/csv"},
    )

    assert response.status_code == 200
    result = response.json()
    assert len(result["records"]) == 1
    assert result["errors"][0]["row"] == 2
    assert "experience_years" in result["errors"][0]["message"]
    assert "joining_date" in result["errors"][0]["message"]

    response = client.post(
        "/api/resources/employees/preview",
        content="employee_id,employee_name\nTEST-EMP-003,Missing fields\n",
        headers={"Content-Type": "text/csv"},
    )
    assert response.status_code == 422
    assert "Missing required columns" in response.json()["detail"]
