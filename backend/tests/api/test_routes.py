from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_dashboard_endpoint():
    response = client.get('/api/dashboard/summary')
    assert response.status_code == 200
    assert 'modules' in response.json()


def test_demand_endpoint():
    response = client.post('/api/demand/forecast', json={'product_id': 'SKU-001', 'forecast_horizon_days': 2})
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_optimizer_recalculate_reroutes_affected_batch():
    response = client.post(
        '/api/v1/optimizer/recalculate',
        json={
            'line_id': 'Line Alpha',
            'disruption_type': 'Machine Failure',
            'severity_minutes': 45,
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result['status'] == 'success'
    assert result['affected_line'] == 'Line Alpha'
    assert result['rerouted_target_line'] == 'Line Gamma'
    assert result['recovery_time_seconds'] == 14
    assert result['updated_sequences'][0]['line_status'] == 'disruption_detected'
    target_sequence = next(
        sequence
        for sequence in result['updated_sequences']
        if sequence['line_id'] == 'Line Gamma'
    )
    assert 'BATCH-1042' in target_sequence['current_active_batches']
    assert target_sequence['capacity_metrics']['rerouted_load_percent'] == 22


def test_optimizer_recalculate_rejects_negative_severity():
    response = client.post(
        '/api/v1/optimizer/recalculate',
        json={
            'line_id': 'Line Alpha',
            'disruption_type': 'Machine Failure',
            'severity_minutes': -1,
        },
    )

    assert response.status_code == 422


def test_production_optimize_uses_machine_capacity_and_detects_disruption():
    response = client.post(
        "/api/production/optimize",
        json={
            "product_id": "SKU-001",
            "material_requirement": 100,
            "material_shortage": 10,
            "material_availability_flag": True,
            "production_capacity": 120,
            "machines": [
                {
                    "machine_id": "LOOM-1",
                    "production_line": "Line Alpha",
                    "capacity": 80,
                    "availability": 0.5,
                    "status": "degraded",
                },
                {
                    "machine_id": "LOOM-3",
                    "production_line": "Line Alpha",
                    "capacity": 30,
                    "availability": 1,
                    "status": "operational",
                },
                {
                    "machine_id": "LOOM-2",
                    "production_line": "Line Beta",
                    "capacity": 60,
                    "availability": 1,
                    "status": "operational",
                },
            ],
        },
    )

    assert response.status_code == 200
    result = response.json()[0]
    assert result["production_line"] == "Line Alpha"
    assert result["assigned_machine_id"] == "LOOM-1"
    assert result["available_capacity"] == 70
    assert result["planned_quantity"] == 63
    assert result["disruption_detected"] is True
    assert result["capacity_constraint_detected"] is True
    assert result["reschedule_required"] is True


def test_production_optimize_does_not_require_employee_data():
    response = client.post(
        "/api/production/optimize",
        json={
            "product_id": "SKU-001",
            "material_requirement": 100,
            "material_shortage": 0,
            "material_availability_flag": True,
            "production_capacity": 120,
            "machines": [
                {
                    "machine_id": "CUT-1",
                    "production_line": "Line Alpha",
                    "capacity": 100,
                }
            ],
        },
    )

    assert response.status_code == 200
    result = response.json()[0]
    assert result["planned_quantity"] == 100
    assert result["disruption_detected"] is False
    assert result["capacity_constraint_detected"] is True
    assert result["reschedule_required"] is True


def test_production_schedule_endpoint_returns_gantt_schedule():
    response = client.post(
        "/api/production/schedule",
        json={
            "orders": [
                {
                    "order_id": "ORDER-1",
                    "product_id": "SKU-001",
                    "product_family": "shirt",
                    "cutting_minutes": 10,
                    "sewing_minutes": 20,
                    "finishing_minutes": 5,
                    "due_time_minutes": 60,
                }
            ],
            "sewing_lines": ["Line Alpha", "Line Beta"],
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["healing_triggered"] is False
    assert result["sewing_line_assignments"]["ORDER-1"] in {
        "Line Alpha",
        "Line Beta",
    }
    assert [operation["stage"] for operation in result["gantt_schedule"]] == [
        "cutting",
        "sewing",
        "finishing",
    ]


def test_optimizer_endpoint_allows_vite_frontend_cors():
    response = client.options(
        '/api/v1/optimizer/recalculate',
        headers={
            'Origin': 'http://localhost:5173',
            'Access-Control-Request-Method': 'POST',
        },
    )

    assert response.status_code == 200
    assert response.headers['access-control-allow-origin'] == 'http://localhost:5173'
