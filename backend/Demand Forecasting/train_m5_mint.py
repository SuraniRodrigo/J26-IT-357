"""
M5 Hierarchical MinT Forecasting Pipeline & Model Trainer
=========================================================
This script:
  1. Loads processed M5 daily department-store demand (M5_Daily_Dept_Store_Demand.csv)
     and weekly average prices (M5_Weekly_Avg_Prices_By_Dept_Store.csv)
  2. Builds the 4-level time-series hierarchy across all stores and departments:
       - Level 0: Consolidated Total (TOTAL / LK-APPAREL-CLUSTER-ALL)
       - Level 1: Categories (FOODS, HOBBIES, HOUSEHOLD)
       - Level 2: Departments (FOODS_1..HOUSEHOLD_2)
       - Level 3: Department x Store bottom nodes (e.g. FOODS_1_CA_1 .. HOUSEHOLD_2_WI_3)
  3. Constructs the Summing Matrix S (m x k)
  4. Fits base time-series models (trend + weekly Fourier + monthly seasonality)
  5. Computes in-sample residual covariance matrix W with shrinkage
  6. Computes optimal MinT projection matrix P_mint = (S^T W^-1 S)^-1 S^T W^-1
  7. Validates mathematical coherence (y_tilde = S * y_bottom)
  8. Exports production artifact to backend/models_artifacts/demand/m5_mint_artifact.joblib
"""

from __future__ import annotations

import os
import sys
from datetime import date
from typing import Any

import joblib
import numpy as np
import pandas as pd

# Add backend directory to sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.ml.demand.hierarchical_mint import BaseTSForecaster, HierarchicalReconciler


def load_m5_data(
    demand_path: str,
    prices_path: str | None = None,
    store_filter: str | None = None,
) -> tuple[pd.DataFrame, list[str], list[str], dict[str, dict[str, Any]]]:
    """
    Load long-format M5 daily department-store demand and optionally join weekly average prices.
    Returns:
      - df_bottom: Wide DataFrame indexed by bottom dept-store node with metadata columns
                   ['node_id', 'cat_id', 'dept_id', 'store_id', 'state_id', ...date columns...]
      - date_cols: Chronologically sorted list of ISO date strings (T historical days)
      - d_cols: Corresponding M5 day identifiers ('d_1' .. 'd_T')
      - price_stats: Per-node price & revenue summary derived from M5 weekly prices
    """
    print(f"Loading M5 daily department-store demand dataset: {demand_path}")
    df = pd.read_csv(demand_path)

    if store_filter:
        df = df.loc[df["store_id"] == store_filter].copy()

    df["node_id"] = df["dept_id"].astype(str) + "_" + df["store_id"].astype(str)

    # Merge weekly average sell prices when available
    price_stats: dict[str, dict[str, Any]] = {}
    if prices_path and os.path.exists(prices_path):
        print(f"Loading M5 weekly average prices dataset: {prices_path}")
        df_prices = pd.read_csv(prices_path)
        join_cols = ["dept_id", "cat_id", "store_id", "state_id", "wm_yr_wk"]
        df = df.merge(df_prices[join_cols + ["sell_price"]], on=join_cols, how="left")
        df["sell_price"] = df["sell_price"].fillna(0.0)
        df["revenue"] = df["demand"] * df["sell_price"]
    else:
        df["sell_price"] = 0.0
        df["revenue"] = 0.0

    # Ensure strictly chronological ordering by date
    date_order_df = (
        df[["date", "d"]]
        .drop_duplicates()
        .assign(_d_num=lambda x: x["d"].str.replace("d_", "", regex=False).astype(int))
        .sort_values(["_d_num", "date"])
    )
    date_cols: list[str] = date_order_df["date"].astype(str).tolist()
    d_cols: list[str] = date_order_df["d"].astype(str).tolist()

    # Aggregate price & volume telemetry per bottom node
    node_meta = (
        df.sort_values("date")
        .groupby("node_id", as_index=False)
        .agg(
            cat_id=("cat_id", "first"),
            dept_id=("dept_id", "first"),
            store_id=("store_id", "first"),
            state_id=("state_id", "first"),
            total_demand=("demand", "sum"),
            avg_sell_price=("sell_price", "mean"),
            latest_sell_price=("sell_price", "last"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(["dept_id", "store_id"])
        .reset_index(drop=True)
    )

    for _, row in node_meta.iterrows():
        node_key = str(row["node_id"])
        price_stats[node_key] = {
            "cat_id": str(row["cat_id"]),
            "dept_id": str(row["dept_id"]),
            "store_id": str(row["store_id"]),
            "state_id": str(row["state_id"]),
            "total_demand": float(row["total_demand"]),
            "avg_sell_price": round(float(row["avg_sell_price"]), 4),
            "latest_sell_price": round(float(row["latest_sell_price"]), 4),
            "total_revenue": round(float(row["total_revenue"]), 2),
        }

    # Pivot daily demand into (k x T) wide table aligned with node_meta ordering
    node_ids: list[str] = node_meta["node_id"].astype(str).tolist()
    pivot = (
        df.pivot(index="node_id", columns="date", values="demand")
        .reindex(index=node_ids, columns=date_cols)
        .fillna(0.0)
    )

    meta_cols = ["node_id", "cat_id", "dept_id", "store_id", "state_id", "total_demand"]
    df_bottom = pd.concat([node_meta[meta_cols], pivot.reset_index(drop=True)], axis=1)
    print(
        f"Loaded {len(df_bottom)} bottom dept-store series across "
        f"{df_bottom['cat_id'].nunique()} categories, {df_bottom['dept_id'].nunique()} departments, "
        f"{df_bottom['store_id'].nunique()} stores, and {len(date_cols)} historical days "
        f"({date_cols[0]} to {date_cols[-1]})."
    )
    return df_bottom, date_cols, d_cols, price_stats


def build_hierarchy(
    df_bottom: pd.DataFrame,
    date_cols: list[str],
) -> tuple[list[str], list[str], np.ndarray, np.ndarray, list[str], list[str]]:
    """
    Builds the 4-level hierarchy:
      Level 0: TOTAL
      Level 1: Categories (cat_id)
      Level 2: Departments (dept_id)
      Level 3: Bottom Department-Store series (dept_id_store_id)
    """
    categories: list[str] = sorted(df_bottom["cat_id"].astype(str).unique().tolist())
    departments: list[str] = sorted(df_bottom["dept_id"].astype(str).unique().tolist())
    bottom_names: list[str] = df_bottom["node_id"].astype(str).tolist()

    # Bottom series: (k x T)
    k = len(df_bottom)
    bottom_series = df_bottom[date_cols].to_numpy(dtype=float)  # (k x T)

    # Level 2 (Departments)
    dept_series: list[np.ndarray] = []
    dept_to_bottom: dict[str, np.ndarray] = {}
    for d in departments:
        mask = (df_bottom["dept_id"] == d).to_numpy(dtype=bool)
        dept_to_bottom[d] = np.flatnonzero(mask)
        dept_series.append(bottom_series[mask].sum(axis=0))
    dept_series_arr = np.array(dept_series, dtype=float)  # (n_dept x T)

    # Level 1 (Categories)
    cat_series: list[np.ndarray] = []
    cat_to_bottom: dict[str, np.ndarray] = {}
    for c in categories:
        mask = (df_bottom["cat_id"] == c).to_numpy(dtype=bool)
        cat_to_bottom[c] = np.flatnonzero(mask)
        cat_series.append(bottom_series[mask].sum(axis=0))
    cat_series_arr = np.array(cat_series, dtype=float)  # (n_cat x T)

    # Level 0 (Total)
    total_series = bottom_series.sum(axis=0, keepdims=True)  # (1 x T)

    # Combine all series vertically into y_all: (m x T)
    # Ordering: [TOTAL, Categories..., Departments..., BottomDeptStores...]
    node_names = ["TOTAL"] + categories + departments + bottom_names
    all_series = np.vstack([total_series, cat_series_arr, dept_series_arr, bottom_series])
    m = len(node_names)
    print(
        f"Hierarchy built: {m} total series "
        f"(1 Total + {len(categories)} Cats + {len(departments)} Depts + {k} Dept-Store series)"
    )

    # Build Summing Matrix S: (m x k)
    S = np.zeros((m, k), dtype=float)
    # Row 0: TOTAL is sum of all bottom series
    S[0, :] = 1.0

    # Category rows
    row_idx = 1
    for c in categories:
        S[row_idx, cat_to_bottom[c]] = 1.0
        row_idx += 1

    # Department rows
    for d in departments:
        S[row_idx, dept_to_bottom[d]] = 1.0
        row_idx += 1

    # Bottom rows: Identity matrix
    S[row_idx:, :] = np.eye(k)

    # Verify S @ bottom == all_series
    reconstructed = S @ bottom_series
    assert np.allclose(reconstructed, all_series), "Summing matrix S does not reconstruct aggregated series!"
    print("Summing matrix S successfully verified against ground-truth aggregated series.")

    return node_names, bottom_names, S, all_series, categories, departments


def _select_top_node_per_dept(df_bottom: pd.DataFrame) -> dict[str, str]:
    """Return the highest-volume dept-store node for each department."""
    top_by_dept: dict[str, str] = {}
    for dept_id, grp in df_bottom.groupby("dept_id"):
        top_row = grp.sort_values("total_demand", ascending=False).iloc[0]
        top_by_dept[str(dept_id)] = str(top_row["node_id"])
    return top_by_dept


def train_hierarchical_mint(
    demand_path: str,
    prices_path: str | None,
    artifact_output_path: str,
    store_filter: str | None = None,
) -> dict[str, Any]:
    df_bottom, date_cols, _d_cols, price_stats = load_m5_data(
        demand_path=demand_path,
        prices_path=prices_path,
        store_filter=store_filter,
    )
    node_names, bottom_names, S, all_series, categories, departments = build_hierarchy(df_bottom, date_cols)
    m, T = all_series.shape
    k = len(bottom_names)

    # Historical average proportions for Top-Down (k,)
    bottom_totals = all_series[-k:, :].sum(axis=1)
    proportions = bottom_totals / bottom_totals.sum()

    # Find middle node indices (departments)
    dept_indices = [node_names.index(d) for d in departments]

    # Initialize Reconciler
    reconciler = HierarchicalReconciler(
        node_names=node_names,
        bottom_node_names=bottom_names,
        summing_matrix=S,
        historical_proportions=proportions,
        middle_node_indices=dept_indices,
    )

    print(f"Fitting base forecasters for all {m} hierarchy nodes across {T} historical days...")
    forecasters: list[BaseTSForecaster] = []
    residuals_matrix = np.zeros((T, m), dtype=float)

    for i in range(m):
        fc = BaseTSForecaster()
        fc.fit(all_series[i, :])
        forecasters.append(fc)
        assert fc.residuals is not None, f"Forecaster {i} did not compute residuals"
        residuals_matrix[:, i] = fc.residuals

    # Fit MinT Covariance matrix with shrinkage
    print("Computing MinT regularized covariance matrix W and optimal projection matrix P...")
    reconciler.fit_covariance(residuals_matrix, shrinkage=0.20)
    print("MinT projection matrix P successfully computed.")

    # Demonstration / Test Reconciled Forecasts for H=30 days
    H_test = 30
    base_forecasts = np.zeros((m, H_test), dtype=float)
    for i in range(m):
        base_forecasts[i, :] = forecasters[i].predict_horizon(T, H_test)

    # Reconcile via MinT
    reconciled_mint = reconciler.reconcile(base_forecasts, method="MinT")
    coherence = reconciler.check_coherence(reconciled_mint)
    print("Coherence check for MinT:", coherence)
    assert coherence["is_coherent"], "MinT reconciliation failed coherence check!"

    # Representative top bottom-level node per department for domain aliases
    top_by_dept = _select_top_node_per_dept(df_bottom)

    def _dept_node(dept: str, fallback_idx: int) -> str:
        return top_by_dept.get(dept, bottom_names[min(fallback_idx, len(bottom_names) - 1)])

    # Create Domain Aliases for Garment Export Manufacturing (Sri Lankan Apparel ecosystem)
    # Maps frontend styles/buyers/facilities to the trained M5 hierarchy nodes
    garment_aliases: dict[str, str] = {
        # Root / Total
        "LK-APPAREL-CLUSTER-ALL": "TOTAL",
        "ALL": "TOTAL",
        "ALL_FACILITIES": "TOTAL",
        "LK-CONSOLIDATED-EXPORT": "TOTAL",
        # Facilities -> Level 1 (Categories)
        "BIYAGAMA_EPZ": "FOODS",
        "KATUNAYAKE_BOI": "HOBBIES",
        "SEETHAWAKA_EPZ": "HOUSEHOLD",
        "KOGGALA_EPZ": "FOODS",
        # Buyers / Silhouettes -> Level 2 (Departments)
        "Victoria's Secret": "FOODS_1",
        "Nike Activewear": "HOBBIES_1",
        "Lululemon Athletica": "HOUSEHOLD_1",
        "Inditex / Zara": "FOODS_2",
        "Marks & Spencer": "HOBBIES_2",
        "PVH / Tommy Hilfiger": "HOUSEHOLD_2",
        "Patagonia Outdoor": "FOODS_3",
        # Styles / SKUs -> Level 3 (Bottom Dept-Store Nodes)
        "Seamless Comfort Bralette": _dept_node("FOODS_1", 0),
        "LK-BIY-VS-BR-01": _dept_node("FOODS_1", 0),
        "Technical Outerwear Shell": _dept_node("HOBBIES_1", 1),
        "LK-KAT-NK-SH-02": _dept_node("HOBBIES_1", 1),
        "High-Compression Align Legging": _dept_node("HOUSEHOLD_1", 2),
        "LK-BIY-LL-LG-03": _dept_node("HOUSEHOLD_1", 2),
        "Performance Athletic Tee": _dept_node("FOODS_2", 3),
        "LK-SEE-ZR-TE-04": _dept_node("FOODS_2", 3),
        "Sustainable Chino Trouser": _dept_node("HOBBIES_2", 4),
        "LK-KOG-MS-CH-05": _dept_node("HOBBIES_2", 4),
        "Heavyweight Fleece Hoodie": _dept_node("HOUSEHOLD_2", 5),
        "LK-KAT-PV-HD-06": _dept_node("HOUSEHOLD_2", 5),
        "Recycled Snap Fleece Pullover": _dept_node("FOODS_3", 6),
        "LK-SEE-PA-FL-07": _dept_node("FOODS_3", 6),
        "SKU-001": _dept_node("FOODS_1", 0),
    }

    stores: list[str] = sorted(df_bottom["store_id"].astype(str).unique().tolist())
    states: list[str] = sorted(df_bottom["state_id"].astype(str).unique().tolist())

    dataset_files: list[str] = [os.path.basename(demand_path)]
    if prices_path and os.path.exists(prices_path):
        dataset_files.append(os.path.basename(prices_path))

    # Package artifact bundle
    artifact: dict[str, Any] = {
        "model_name": "M5-Hierarchical-MinT-Forecaster",
        "version": "Hierarchical-MinT-LK-v2.4",
        "trained_date": str(date.today()),
        "m": m,
        "k": k,
        "T_hist": T,
        "node_names": node_names,
        "bottom_names": bottom_names,
        "categories": categories,
        "departments": departments,
        "stores": stores,
        "states": states,
        "bottom_level_granularity": "dept_store",
        "price_stats": price_stats,
        "reconciler": reconciler,
        "forecasters": forecasters,
        "garment_aliases": garment_aliases,
        "first_historical_date": date_cols[0] if date_cols else "2011-01-29",
        "last_historical_date": date_cols[-1] if date_cols else "2016-04-24",
        "dataset_files": dataset_files,
    }

    os.makedirs(os.path.dirname(artifact_output_path), exist_ok=True)
    joblib.dump(artifact, artifact_output_path)
    print(f"Artifact successfully saved to: {artifact_output_path}")
    print(f"Artifact file size: {os.path.getsize(artifact_output_path):,} bytes")
    return artifact


if __name__ == "__main__":
    base_dir = os.path.dirname(os.path.abspath(__file__))
    demand_file = os.path.join(base_dir, "Data", "Processed", "M5", "M5_Daily_Dept_Store_Demand.csv")
    prices_file = os.path.join(base_dir, "Data", "Processed", "M5", "M5_Weekly_Avg_Prices_By_Dept_Store.csv")
    output_artifact = os.path.join(backend_dir, "models_artifacts", "demand", "m5_mint_artifact.joblib")

    train_hierarchical_mint(demand_file, prices_file, output_artifact)
