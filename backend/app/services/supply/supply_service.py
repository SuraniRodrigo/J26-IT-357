from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import re

import joblib
import pandas as pd

from app.schemas.supply import MitigationOption, SupplyPredictionRequest, SupplyPredictionResponse


MODEL_PATH = (
    Path(__file__).resolve().parents[3]
    / "models_artifacts"
    / "supply"
    / "xgboost_supplier_risk_model.pkl"
)


@lru_cache(maxsize=1)
def _load_model():
    if not MODEL_PATH.is_file():
        raise RuntimeError(f"Supply risk model artifact not found: {MODEL_PATH}")
    return joblib.load(MODEL_PATH)


def _normalize_feature_name(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


def _expected_feature_names(model) -> list[str]:
    feature_names = getattr(model, "feature_names_in_", None)
    if feature_names is not None:
        return [str(name) for name in feature_names]

    get_booster = getattr(model, "get_booster", None)
    if get_booster is not None:
        feature_names = get_booster().feature_names
        if feature_names is not None:
            return [str(name) for name in feature_names]

    raise RuntimeError("Supply risk model does not expose its trained feature names")


CATEGORY_NAME_MAP: dict[str, int] = {
    "knitted fabric": 17,
    "organic cotton denim fabric": 17,
    "cotton": 17,
    "denim": 18,
    "woven fabric": 24,
    "accessories": 34,
    "trims": 12,
    "yarn": 12,
    "apparel": 17,
    "dresses": 17,
}


def _resolve_category_id(request: SupplyPredictionRequest) -> int:
    if request.category_id is not None:
        return request.category_id
    cat_lower = request.category_name.strip().lower()
    if cat_lower in CATEGORY_NAME_MAP:
        return CATEGORY_NAME_MAP[cat_lower]
    return (abs(hash(cat_lower)) % 45) + 1


def _build_model_input(
    request: SupplyPredictionRequest, model
) -> tuple[pd.DataFrame, int, int]:
    actual_shipping_days = request.scheduled_shipping_days + request.expected_delay_days
    shipping_variance = request.expected_delay_days
    category_id = _resolve_category_id(request)

    raw_features = pd.DataFrame(
        [
            {
                "Days for shipping (real)": actual_shipping_days,
                "Days for shipment (scheduled)": request.scheduled_shipping_days,
                "Shipping_Variance": shipping_variance,
                "Category Id": category_id,
                "Shipping Mode": request.shipping_mode,
                "Order Region": request.order_region,
            }
        ]
    )
    encoded_features = pd.get_dummies(
        raw_features,
        columns=["Shipping Mode", "Order Region"],
        dtype=int,
    )

    expected_names = _expected_feature_names(model)
    normalized_features = {
        _normalize_feature_name(str(name)): name
        for name in encoded_features.columns
    }
    aligned_features = pd.DataFrame(
        0,
        index=[0],
        columns=expected_names,
        dtype=int,
    )
    for expected_name in expected_names:
        feature_name = normalized_features.get(_normalize_feature_name(expected_name))
        if feature_name is not None:
            aligned_features[expected_name] = encoded_features[feature_name].astype(int)

    return aligned_features, shipping_variance, actual_shipping_days


def _evaluate_risk_components(
    request: SupplyPredictionRequest,
) -> tuple[float, float, float, float, float, int, int, bool]:
    model = _load_model()
    model_input, shipping_variance, actual_shipping_days = _build_model_input(request, model)
    probabilities = model.predict_proba(model_input)[0]

    classes = getattr(model, "classes_", None)
    positive_class_index = list(classes).index(1) if classes is not None and 1 in classes else -1
    raw_disruption_prob = float(probabilities[positive_class_index])
    raw_risk_score = raw_disruption_prob * 100.0

    # 1. Weighted base ML component so high base probabilities don't immediately saturate
    base_component = raw_risk_score * 0.45

    # 2. Delay penalty: +8.5% risk per day of expected delay, capped at +55%
    delay_days = request.expected_delay_days
    delay_penalty = min(55.0, delay_days * 8.5)

    # 3. Monsoon/Seasonal penalty: +20% flat during high-disruption months (5, 6, 10, 11)
    is_monsoon_month = request.month in (5, 6, 10, 11)
    monsoon_penalty = 20.0 if is_monsoon_month else 0.0

    # 4. Final risk: clamp to [3.5, 98.5] so it's never trivially 0% or 100%
    calculated_risk = min(98.5, max(3.5, base_component + delay_penalty + monsoon_penalty))
    risk_score = round(calculated_risk, 2)

    # 4. Strict inverse trust score
    trust_score = round(100.0 - risk_score, 2)

    return (
        risk_score,
        trust_score,
        base_component,
        delay_penalty,
        monsoon_penalty,
        shipping_variance,
        actual_shipping_days,
        is_monsoon_month,
    )


def _risk_level_for_score(score: float) -> str:
    if score >= 70.0:
        return "high"
    if score >= 35.0:
        return "medium"
    return "low"


def _find_best_mitigation(
    request: SupplyPredictionRequest,
    current_risk_score: float,
) -> dict:
    if current_risk_score < 50.0:
        return {}

    candidates: list[tuple[str, str, str, str, int, int]] = []
    can_upgrade_mode = request.shipping_mode not in ("First Class", "Same Day")
    halved_delay = request.expected_delay_days // 2
    can_reduce_delay = request.expected_delay_days > 0 and halved_delay < request.expected_delay_days
    is_monsoon_month = request.month in (5, 6, 10, 11)
    shifted_month = 4 if request.month in (5, 6) else 9 if request.month in (10, 11) else request.month

    if can_reduce_delay:
        candidates.append(
            (
                "expedite_delay",
                "Expedite Transit Logistics",
                f"Expedite freight to reduce expected delay from {request.expected_delay_days}d to {halved_delay}d",
                request.shipping_mode,
                halved_delay,
                request.month,
            )
        )
    if can_upgrade_mode:
        candidates.append(
            (
                "upgrade_shipping_mode",
                "Upgrade Shipping Mode",
                f"Upgrade shipping mode from {request.shipping_mode} to First Class",
                "First Class",
                request.expected_delay_days,
                request.month,
            )
        )
    if is_monsoon_month:
        candidates.append(
            (
                "pre_monsoon_shift",
                "Pre-Monsoon Dispatch Shift",
                f"Shift delivery from month {request.month} to month {shifted_month} to avoid peak monsoon",
                request.shipping_mode,
                request.expected_delay_days,
                shifted_month,
            )
        )
    if can_upgrade_mode and can_reduce_delay:
        candidates.append(
            (
                "combined_logistics",
                "Combined Logistics Intervention",
                f"Upgrade to First Class & expedite transit delay from {request.expected_delay_days}d to {halved_delay}d",
                "First Class",
                halved_delay,
                request.month,
            )
        )

    options: list[MitigationOption] = []
    for opt_id, title, description, mode, delay_days, month in candidates:
        cf_request = request.model_copy(
            update={
                "shipping_mode": mode,
                "expected_delay_days": delay_days,
                "month": month,
            }
        )
        cf_risk, cf_trust, *_ = _evaluate_risk_components(cf_request)
        if cf_risk < current_risk_score:
            options.append(
                MitigationOption(
                    id=opt_id,
                    title=title,
                    description=description,
                    recommended_shipping_mode=mode,
                    recommended_delay_days=delay_days,
                    recommended_month=month,
                    mitigated_risk_score=cf_risk,
                    mitigated_trust_score=cf_trust,
                    risk_reduction_percent=round(current_risk_score - cf_risk, 2),
                    resulting_risk_level=_risk_level_for_score(cf_risk),
                    is_best_option=False,
                )
            )

    if not options:
        return {}

    options.sort(key=lambda o: o.risk_reduction_percent, reverse=True)
    options[0].is_best_option = True
    top = options[0]

    return {
        "mitigation_available": True,
        "recommended_action": top.description,
        "recommended_shipping_mode": top.recommended_shipping_mode,
        "recommended_delay_days": top.recommended_delay_days,
        "mitigated_risk_score": top.mitigated_risk_score,
        "risk_reduction_percent": top.risk_reduction_percent,
        "mitigation_options": options,
    }


def predict_supply_risk(
    request: SupplyPredictionRequest,
) -> SupplyPredictionResponse:
    (
        risk_score,
        trust_score,
        base_component,
        delay_penalty,
        monsoon_penalty,
        shipping_variance,
        actual_shipping_days,
        is_monsoon_month,
    ) = _evaluate_risk_components(request)
    delay_days = request.expected_delay_days

    if risk_score >= 70.0:
        risk_level = "high"
    elif risk_score >= 35.0:
        risk_level = "medium"
    else:
        risk_level = "low"

    early_warning_alert = risk_score >= 50.0

    if delay_days > 0:
        delay_impact_description = (
            f"{delay_days} day(s) expected delay detected. "
            f"Real transit time extends from {request.scheduled_shipping_days} to {actual_shipping_days} days "
            f"(+{round(delay_penalty, 1)}% disruption penalty applied)."
        )
    else:
        delay_impact_description = (
            f"On-time schedule ({request.scheduled_shipping_days} days). No delay penalty applied."
        )

    mitigation = _find_best_mitigation(request, risk_score)

    return SupplyPredictionResponse(
        status="success",
        product_name=request.product_name,
        supplier_name=request.supplier_name,
        category_name=request.category_name,
        year=request.year,
        month=request.month,
        scheduled_shipping_days=request.scheduled_shipping_days,
        expected_delay_days=request.expected_delay_days,
        actual_shipping_days=actual_shipping_days,
        shipping_variance=shipping_variance,
        risk_score=risk_score,
        trust_score=trust_score,
        risk_level=risk_level,
        disruption_probability_percent=risk_score,
        supplier_trust_score=trust_score,
        early_warning_alert=early_warning_alert,
        seasonal_risk_applied=is_monsoon_month,
        delay_impact_description=delay_impact_description,
        base_ml_risk_component=round(base_component, 2),
        delay_penalty_component=round(delay_penalty, 2),
        monsoon_penalty_component=round(monsoon_penalty, 2),
        **mitigation,
    )