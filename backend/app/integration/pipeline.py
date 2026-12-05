from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import SupplyRiskRecord
from app.repositories.supply_repository import SupplyRepository
from app.schemas.integration import OptiChainPipelineRequest, OptiChainPipelineResponse
from app.schemas.inventory import InventoryPolicySchema
from app.schemas.production import ProductionScheduleSchema
from app.schemas.supply import SupplyRiskSchema
from app.schemas.demand import DemandForecastSchema
from app.services.supply.supply_service import predict_supply_risk


def _demand_placeholder(product_id: str, horizon_days: int) -> list[DemandForecastSchema]:
    base_date = date.today()
    return [
        DemandForecastSchema(
            product_id=product_id,
            forecast_date=base_date + timedelta(days=idx + 1),
            forecasted_demand=None,
            forecast_horizon=horizon_days,
            model_version="not-available",
        )
        for idx in range(horizon_days)
    ]


def _resolve_supply_risk(
    request: OptiChainPipelineRequest,
    db: Session | None = None,
) -> SupplyRiskSchema:
    own_session = db is None
    session = SessionLocal() if own_session else db
    try:
        repo = SupplyRepository(session)
        if request.supply_input is not None:
            pred = predict_supply_risk(request.supply_input)
            prob = round(pred.risk_score / 100.0, 4)
            record = SupplyRiskRecord(
                supplier_id=request.supply_input.supplier_name,
                vendor_id=request.supply_input.product_name,
                disruption_probability=prob,
                risk_level=pred.risk_level,
                model_version="xgboost-v1.0",
                product_name=request.supply_input.product_name,
                category_name=request.supply_input.category_name,
                supplier_name=request.supply_input.supplier_name,
                year=request.supply_input.year,
                month=request.supply_input.month,
                expected_delay_days=request.supply_input.expected_delay_days,
                shipping_mode=request.supply_input.shipping_mode,
                order_region=request.supply_input.order_region,
                risk_score=pred.risk_score,
                trust_score=pred.trust_score,
            )
            repo.create(record)
            return SupplyRiskSchema(
                supplier_id=pred.supplier_name,
                vendor_id=pred.product_name,
                disruption_probability=prob,
                disruption_probability_percent=pred.risk_score,
                supplier_trust_score=pred.trust_score,
                risk_level=pred.risk_level,
                early_warning_alert=pred.early_warning_alert,
                valid_upstream_risk_signal=True,
                product_name=pred.product_name,
                supplier_name=pred.supplier_name,
                risk_signal=(
                    f"{pred.risk_level.upper()} disruption risk ({pred.risk_score:.1f}%)"
                ),
                model_version="xgboost-v1.0",
                is_predicted=True,
            )

        latest = repo.get_latest()
        if latest is not None:
            prob = float(latest.disruption_probability)
            risk_pct = round(
                latest.risk_score if latest.risk_score is not None else prob * 100.0,
                2,
            )
            trust_pct = round(
                latest.trust_score if latest.trust_score is not None else 100.0 - risk_pct,
                2,
            )
            return SupplyRiskSchema(
                supplier_id=latest.supplier_id or latest.supplier_name,
                vendor_id=latest.vendor_id or latest.product_name,
                disruption_probability=prob,
                disruption_probability_percent=risk_pct,
                supplier_trust_score=trust_pct,
                risk_level=latest.risk_level,
                early_warning_alert=prob >= 0.5 or risk_pct >= 50.0,
                valid_upstream_risk_signal=True,
                product_name=latest.product_name or latest.vendor_id,
                supplier_name=latest.supplier_name or latest.supplier_id,
                risk_signal=f"{latest.risk_level.upper()} disruption risk ({risk_pct:.1f}%)",
                model_version=latest.model_version,
                is_predicted=True,
            )
    finally:
        if own_session and session is not None:
            session.close()

    return SupplyRiskSchema(
        supplier_id=None,
        vendor_id=None,
        disruption_probability=None,
        disruption_probability_percent=None,
        supplier_trust_score=None,
        risk_level=None,
        early_warning_alert=False,
        valid_upstream_risk_signal=False,
        risk_signal="No trained artifact loaded. Supply risk is unavailable in the current repository.",
        model_version="not-available",
        is_predicted=False,
    )


def _inventory_placeholder(
    product_id: str,
    forecast_horizon_days: int,
    disruption_probability: float | None = None,
    valid_upstream_risk_signal: bool = False,
) -> list[InventoryPolicySchema]:
    signal_note = (
        f"Upstream supply risk signal active ({round(disruption_probability * 100, 1)}%). "
        if valid_upstream_risk_signal and disruption_probability is not None
        else ""
    )
    return [
        InventoryPolicySchema(
            product_id=product_id,
            order_date=date.today() + timedelta(days=idx + 1),
            forecasted_demand=None,
            inventory_before_demand=None,
            inventory_position=None,
            selected_lead_time=7,
            selected_reorder_point=None,
            selected_reorder_quantity=None,
            safety_stock=None,
            material_requirement=None,
            material_shortage=None,
            material_availability_flag=None,
            reorder_recommendation=(
                f"{signal_note}No trained inventory model available. Not available in the current repository."
            ),
        )
        for idx in range(min(forecast_horizon_days, 1))
    ]


def _production_placeholder(product_id: str) -> list[ProductionScheduleSchema]:
    return [
        ProductionScheduleSchema(
            product_id=product_id,
            schedule_date=date.today(),
            planned_quantity=0.0,
            production_line="line-unassigned",
            due_date=date.today(),
            priority_level=1,
            reschedule_required=False,
        )
    ]


def run_optichain_pipeline(
    request: OptiChainPipelineRequest,
    db: Session | None = None,
) -> OptiChainPipelineResponse:
    demand = []
    for product_id in request.product_ids:
        demand.extend(_demand_placeholder(product_id, request.forecast_horizon_days))

    resolved_supply = _resolve_supply_risk(request, db=db)
    supply = [resolved_supply for _ in request.product_ids]

    upstream_prob = (
        resolved_supply.disruption_probability
        if resolved_supply.valid_upstream_risk_signal
        else request.disruption_probability
    )

    inventory = []
    for product_id in request.product_ids:
        inventory.extend(
            _inventory_placeholder(
                product_id,
                request.forecast_horizon_days,
                disruption_probability=upstream_prob,
                valid_upstream_risk_signal=resolved_supply.valid_upstream_risk_signal,
            )
        )

    production = []
    for product_id in request.product_ids:
        production.extend(_production_placeholder(product_id))

    return OptiChainPipelineResponse(
        demand_forecast=demand,
        supply_risk=supply,
        inventory_policy=inventory,
        production_schedule=production,
        summary={
            "status": "not_available",
            "supply_status": "available" if resolved_supply.valid_upstream_risk_signal else "not_available",
            "valid_upstream_risk_signal": resolved_supply.valid_upstream_risk_signal,
            "disruption_probability": upstream_prob,
            "supplier_trust_score": resolved_supply.supplier_trust_score,
            "message": "Module 2 (Procurement Guardian) is active; remaining modules await trained artifacts.",
            "product_count": len(request.product_ids),
            "forecast_horizon_days": request.forecast_horizon_days,
        },
    )
