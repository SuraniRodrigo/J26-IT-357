from __future__ import annotations

from datetime import datetime

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SupplyPredictionRequest(BaseModel):
    product_name: str = Field(default="Organic Cotton Denim Fabric", min_length=1)
    category_name: str = Field(default="Knitted Fabric", min_length=1)
    supplier_name: str = Field(default="TexLanka Mills", min_length=1)
    year: int = Field(default=2026, ge=2000, le=2100)
    month: int = Field(default=5, ge=1, le=12)
    scheduled_shipping_days: int = Field(default=4, ge=0)
    expected_delay_days: int = Field(default=0, ge=0)
    shipping_mode: str = Field(default="Standard Class", min_length=1)
    order_region: str = Field(default="Western Europe", min_length=1)

    # Legacy compatibility fields
    days_for_shipping_real: int | None = Field(default=None, ge=0)
    days_for_shipment_scheduled: int | None = Field(default=None, ge=0)
    category_id: int | None = Field(default=None, ge=0)

    @model_validator(mode="before")
    @classmethod
    def populate_defaults_and_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "scheduled_shipping_days" not in data and "days_for_shipment_scheduled" in data:
                data["scheduled_shipping_days"] = data["days_for_shipment_scheduled"]
            if "expected_delay_days" not in data:
                if "days_for_shipping_real" in data and "days_for_shipment_scheduled" in data:
                    real = data.get("days_for_shipping_real", 0) or 0
                    sched = data.get("days_for_shipment_scheduled", 0) or 0
                    data["expected_delay_days"] = max(0, real - sched)
        return data


class MitigationOption(BaseModel):
    id: str
    title: str
    description: str
    recommended_shipping_mode: str
    recommended_delay_days: int
    recommended_month: int
    mitigated_risk_score: float = Field(ge=0, le=100)
    mitigated_trust_score: float = Field(ge=0, le=100)
    risk_reduction_percent: float
    resulting_risk_level: str
    is_best_option: bool = False


class SupplyPredictionResponse(BaseModel):
    status: str = "success"
    product_name: str
    supplier_name: str
    category_name: str | None = None
    year: int | None = None
    month: int | None = None
    scheduled_shipping_days: int | None = None
    expected_delay_days: int | None = None
    actual_shipping_days: int | None = None
    shipping_variance: int
    risk_score: float = Field(ge=0, le=100)
    trust_score: float = Field(ge=0, le=100)
    risk_level: str
    disruption_probability_percent: float = Field(ge=0, le=100)
    supplier_trust_score: float = Field(ge=0, le=100)
    early_warning_alert: bool
    seasonal_risk_applied: bool = False
    delay_impact_description: str | None = None
    base_ml_risk_component: float = 0.0
    delay_penalty_component: float = 0.0
    monsoon_penalty_component: float = 0.0
    mitigation_available: bool = False
    recommended_action: str | None = None
    recommended_shipping_mode: str | None = None
    recommended_delay_days: int | None = None
    mitigated_risk_score: float | None = None
    risk_reduction_percent: float | None = None
    mitigation_options: list[MitigationOption] = Field(default_factory=list)


class SupplyRiskRequest(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    supplier_id: str | None = Field(default=None, description="Observed supplier identifier when available")
    vendor_id: str | None = Field(default=None, description="Observed vendor identifier when available")
    raw_features: dict[str, float | int | str] = Field(default_factory=dict)
    model_version: str | None = None


class SupplyRiskSchema(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    supplier_id: str | None = Field(default=None, description="Observed supplier identifier when available")
    vendor_id: str | None = Field(default=None, description="Observed vendor identifier when available")
    disruption_probability: float | None = Field(default=None, ge=0, le=1)
    disruption_probability_percent: float | None = Field(default=None, ge=0, le=100)
    supplier_trust_score: float | None = Field(default=None, ge=0, le=100)
    risk_level: str | None = Field(default=None, description="Disruption severity level")
    early_warning_alert: bool = False
    valid_upstream_risk_signal: bool = False
    product_name: str | None = None
    supplier_name: str | None = None
    risk_signal: str = Field(..., description="Derived or predicted risk signal")
    model_version: str | None = Field(default=None)
    is_predicted: bool = True


class SupplyRiskHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

    id: int
    supplier_id: str | None = None
    vendor_id: str | None = None
    disruption_probability: float
    risk_level: str
    model_version: str
    created_at: datetime | str | None = None


class LatestSupplyRiskResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    supplier_id: str | None = Field(default=None, description="Observed supplier identifier")
    vendor_id: str | None = Field(default=None, description="Observed vendor identifier")
    disruption_probability: float = Field(..., ge=0, le=1, description="Disruption risk factor [0, 1]")
    disruption_probability_percent: float = Field(..., ge=0, le=100, description="Disruption probability percent")
    supplier_trust_score: float = Field(..., ge=0, le=100, description="Supplier trust score [0, 100]")
    risk_level: str = Field(..., description="Risk level: low, medium, high")
    early_warning_alert: bool = Field(..., description="Alert flag when disruption probability >= 50%")
    model_version: str = Field(default="xgboost-v1.0")
    valid_upstream_risk_signal: bool = Field(
        default=True,
        description="Flag indicating an active upstream risk signal for Inventory Guardian",
    )
    created_at: datetime | str | None = Field(default=None, description="Inference timestamp")
    product_name: str | None = Field(default=None, description="Target product name")
    category_name: str | None = Field(default=None, description="Product category name")
    supplier_name: str | None = Field(default=None, description="Observed supplier name")
    month: int | None = Field(default=None, ge=1, le=12, description="Target delivery month (1-12)")
    year: int | None = Field(default=None, description="Target year")
    expected_delay_days: int | None = Field(default=None, description="Expected delay days")
    risk_score: float | None = Field(default=None, ge=0, le=100, description="Dynamic risk score (%)")
    trust_score: float | None = Field(default=None, ge=0, le=100, description="Dynamic trust score (0-100)")


class PortWeatherRisk(BaseModel):
    """Telemetry snapshot for a single shipping port / trade lane."""

    port_name: str
    country: str
    weather_condition: str
    typhoon_monsoon_risk_score: int = Field(ge=0, le=100, description="Composite weather hazard score 0-100")
    port_congestion_level: str = Field(description="Low / Medium / High")
    estimated_delay_hours: int = Field(ge=0)
    status_badge: str = Field(description="Operational status label, e.g. DISRUPTED / WATCH / CLEAR")


class RouteWeatherRiskResponse(BaseModel):
    """Aggregated real-time shipping route weather risk payload."""

    generated_at: datetime
    overall_risk_level: str = Field(description="Worst-case level across all ports: LOW / MEDIUM / HIGH")
    ports: list[PortWeatherRisk]


class BatchSupplyPredictionItem(BaseModel):
    row_number: int
    product_name: str
    supplier_name: str
    year: int
    month: int
    shipping_mode: str
    order_region: str
    expected_delay_days: int
    risk_score: float = Field(ge=0, le=100)
    trust_score: float = Field(ge=0, le=100)
    risk_level: str
    early_warning_alert: bool
    recommended_action: str | None = None


class BatchSupplyPredictionResponse(BaseModel):
    total_shipments: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    early_warnings_triggered: int
    average_risk_score: float
    results: list[BatchSupplyPredictionItem]
