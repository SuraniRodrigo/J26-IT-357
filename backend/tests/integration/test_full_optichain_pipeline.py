from app.integration.pipeline import run_optichain_pipeline
from app.schemas.integration import OptiChainPipelineRequest
from app.schemas.supply import SupplyPredictionRequest


def test_full_optichain_pipeline():
    request = OptiChainPipelineRequest(
        product_ids=['SKU-001', 'SKU-002'],
        forecast_horizon_days=2,
        lead_time_days=7,
    )
    result = run_optichain_pipeline(request)
    assert result.summary['product_count'] == 2
    assert result.summary['status'] == 'not_available'
    assert len(result.demand_forecast) == 4
    assert len(result.production_schedule) == 2


def test_optichain_pipeline_with_live_supply_prediction():
    request = OptiChainPipelineRequest(
        product_ids=['SKU-001'],
        forecast_horizon_days=2,
        lead_time_days=7,
        supply_input=SupplyPredictionRequest(
            product_name='Organic Cotton Denim Fabric',
            category_name='Knitted Fabric',
            supplier_name='TexLanka Mills',
            year=2026,
            month=5,
            scheduled_shipping_days=4,
            expected_delay_days=3,
            shipping_mode='Standard Class',
            order_region='Western Europe',
        ),
    )
    result = run_optichain_pipeline(request)
    assert result.summary['supply_status'] == 'available'
    assert result.summary['valid_upstream_risk_signal'] is True
    assert len(result.supply_risk) == 1
    supply_item = result.supply_risk[0]
    assert supply_item.valid_upstream_risk_signal is True
    assert supply_item.is_predicted is True
    assert supply_item.model_version == 'xgboost-v1.0'
    assert 0 <= supply_item.disruption_probability <= 1
    assert 'Upstream supply risk signal active' in result.inventory_policy[0].reorder_recommendation
