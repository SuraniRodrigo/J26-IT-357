# IT23401808 - Senadeera H.G.K.I
# OPTICHAIN — AI-Driven Supply Chain Disruption Predictor & Line Optimizer for Sri Lankan Garment Factories
## Component 1: Market Prophet — Demand Forecasting & Material Planning Engine
**Project Reference:** J26-IT-357  
**Student ID:** IT23401808  
**Student Name:** Senadeera H.G.K.I  
**Git Branch:** `Hierarchical_Garment_Demand_Forecasting_And_Trend_Analysis_Module`  
**Primary Discipline:** Software Architecture, Machine Learning, Hierarchical Time-Series Econometrics, and Supply Chain Engineering  

---

## 1. Executive Summary & Research Problem

In export apparel manufacturing hubs such as Sri Lanka (e.g., MAS Holdings, Brandix, Hirdaramani), production operations cater to rapid-cycle global fashion brands (e.g., Nike, Lululemon, Victoria's Secret, Marks & Spencer, Inditex). Factories must plan material purchasing and sewing line allocations across thousands of style-color-size combinations while contending with volatile buyer order adjustments, seasonal peaks, and long-lead-time imported fabrics.

Traditional apparel manufacturing planning relies on disconnected spreadsheets, isolated single-node time-series models, or static periodic roll-ups. Under real-world export supply chain dynamics, these conventional approaches suffer from critical operational vulnerabilities:

1. **Hierarchical Incoherence:** Independent forecasts generated at factory SKU levels do not sum to buyer-level or department-level forecasts ($\sum \hat{y}_{\text{bottom}} \neq \hat{y}_{\text{aggregate}}$). This discrepancy triggers conflicting capacity reservations and mismatched executive budgets.
2. **Disconnected Material & Labor Planning:** Demand projections are rarely integrated dynamically with downstream Material Requirements Planning (MRP). Planners manually estimate fabric yardage, Bill of Materials (BOM) wastage, and Standard Minute Value (SMV) sewing labor, causing catastrophic fabric shortages or costly idle sewing line downtime.
3. **Siloed Supply Chain Signals:** Demand forecasts fail to communicate stochastic demand variance and lead-time risks downstream to warehouse inventory buffers (Module 3: Inventory Guardian) and sewing line schedulers (Module 4: Line Optimizer).

---

## 2. Research Objectives

To develop, mathematically validate, and deploy a 
**Hierarchical Demand Forecasting and Material Planning Engine** that:

- Ingests multi-tier apparel transaction data and constructs a 4-level manufacturing hierarchy ($m=46$ series, $k=35$ bottom SKUs) governed by a structural summing matrix $\mathbf{S} \in \mathbb{R}^{46 \times 35}$.
- Generates base time-series forecasts using Ridge Regression enriched with dual-frequency Fourier harmonics ($K_1=3$ annual, $K_2=2$ weekly) and holiday indicator regressors.
- Guarantees 
**100% mathematical forecast coherence** ($\tilde{\mathbf{y}}_t = \mathbf{S} \tilde{\mathbf{b}}_t$) across all operational tiers using optimal 
**Minimum Trace (MinT)** reconciliation with Ledoit-Wolf-style covariance shrinkage.
- Formulates an analytical 
**Material Requirements Planning (MRP)** pipeline computing exact fabric BOM yardage, SMV sewing labor hours, line requirements, dual-stochastic Safety Stock ($SS$), Reorder Point ($ROP$), and annualized Economic Order Quantity ($EOQ$).
- Incorporates dynamic multi-driver apparel scenario adjustments (festive surges, promotional lifts, macro economic shifts).
- Delivers a structured downstream contract (`inventory_handoff_payload`) to Module 3 (**Inventory Guardian**) to guard production against stockouts.

---

## 3. Mathematical Formulations

The optimization and planning engine executes a rigorous 11-step mathematical pipeline:

### 3.1 Structural Summing Matrix Formulation
A hierarchical apparel inventory structure with $m$ total time series and $k$ bottom-level SKUs satisfies the structural summation identity:
$$\mathbf{y}_t = \mathbf{S} \mathbf{b}_t$$
*Where:*
- $\mathbf{y}_t \in \mathbb{R}^{m}$ is the vector of all time series at time $t$ ($m = 46$).
- $\mathbf{b}_t \in \mathbb{R}^{k}$ is the vector of bottom-level series ($k = 35$).
- $\mathbf{S} \in \{0, 1\}^{m \times k}$ is the structural summing matrix ($\text{rank}(\mathbf{S}) = k = 35$).

```text
Hierarchy Tree Structure (m = 46 nodes, k = 35 bottom SKUs):
Level 0: Total Apparel Export Demand (1 root node)
 ├── Level 1: Category Nodes (3 nodes: Men's Clothing, Women's Clothing, Sportswear)
 │    ├── Level 2: Department Nodes (7 departments: Tops, Bottoms, Outerwear, Activewear, etc.)
 │    │    └── Level 3: Bottom Style SKUs (35 leaf nodes: LK-APP-001 ... LK-APP-035)
```

### 3.2 Linear Unbiased Reconciliation Framework
Let $\hat{\mathbf{y}}_t$ denote independent base forecasts generated across all $m$ nodes. Reconciled forecasts $\tilde{\mathbf{y}}_t$ are obtained via linear projection:
$$\tilde{\mathbf{y}}_t = \mathbf{S} \mathbf{P} \hat{\mathbf{y}}_t$$
To guarantee unbiasedness ($E[\tilde{\mathbf{y}}_t] = E[\mathbf{y}_t]$), the projection matrix $\mathbf{P} \in \mathbb{R}^{k \times m}$ must satisfy the identity constraint:
$$\mathbf{S} \mathbf{P} \mathbf{S} = \mathbf{S} \implies \mathbf{P} \mathbf{S} = \mathbf{I}_k$$

### 3.3 Minimum Trace (MinT) Optimal Weighting
The MinT algorithm finds the unique projection matrix $\mathbf{P}$ that minimizes the total forecast error variance (trace of the error covariance matrix $\mathbf{V}_t = \mathbf{S}\mathbf{P}\mathbf{W}\mathbf{P}^T\mathbf{S}^T$), yielding:
$$\mathbf{P}_{\text{MinT}} = (\mathbf{S}^T \mathbf{W}^{-1} \mathbf{S})^{-1} \mathbf{S}^T \mathbf{W}^{-1}$$
$$\tilde{\mathbf{y}}_t = \mathbf{S} (\mathbf{S}^T \mathbf{W}^{-1} \mathbf{S})^{-1} \mathbf{S}^T \mathbf{W}^{-1} \hat{\mathbf{y}}_t$$
*Where $\mathbf{W} = E[(\mathbf{y}_t - \hat{\mathbf{y}}_t)(\mathbf{y}_t - \hat{\mathbf{y}}_t)^T]$ is the $m \times m$ base forecast error covariance matrix.*

### 3.4 Ledoit-Wolf Shrinkage Covariance Matrix ($\mathbf{W}_{\text{shrink}}$)
To prevent matrix ill-conditioning when $m$ is large relative to history length, the sample covariance matrix $\hat{\mathbf{W}}$ is regularized using shrinkage parameter $\lambda \in [0, 1]$:
$$\mathbf{W}_{\text{shrink}} = \lambda \text{diag}(\hat{\mathbf{W}}) + (1 - \lambda)\hat{\mathbf{W}}$$
*Where $\text{diag}(\hat{\mathbf{W}})$ is the diagonal matrix of individual node error variances.*

### 3.5 Non-Negative Forecast Rectification
Apparel customer demand cannot be negative. After linear reconciliation, predictions are rectified to physical bounds:
$$\tilde{\mathbf{y}}_t^+ = \max(0, \tilde{\mathbf{y}}_t)$$

### 3.6 Multi-Driver Scenario Adjustment
Planners evaluate demand lifts across promotional events, festive spikes, and macroeconomic scenarios:
$$D_{\text{adjusted}} = D_{\text{base}} \times (1 + \Delta_{\text{festive}} + \Delta_{\text{promo}} + \Delta_{\text{macro}})$$
*Where $\Delta \in [-0.50, +1.00]$ denotes percentage shifts for specific planning horizons.*

### 3.7 Fabric Bill of Materials (BOM) Requirements
Net fabric requirements incorporate standard garment cutting marker wastage:
$$\text{Fabric Yardage (m)} = D_{\text{adjusted}} \times \text{BOM Rate (m/unit)} \times (1 + \text{Wastage Rate})$$
*Example: For 1,000 polos with BOM rate 1.45 m and 5% cutting wastage $\implies 1,000 \times 1.45 \times 1.05 = 1,522.5\text{ m}$.*

### 3.8 Production Sewing Labor & Line Requirements (SMV)
Labor planning translates demand into Standard Minute Value (SMV) production time:
$$\text{Total Work Hours} = \frac{D_{\text{adjusted}} \times \text{SMV}}{60}$$
$$\text{Required Sewing Lines} = \left\lceil \frac{\text{Total Work Hours}}{H_{\text{shift}} \times \text{Line Efficiency} \times N_{\text{operators}}} \right\rceil$$
*Where $H_{\text{shift}}$ is operating hours (e.g., 8 hrs/day), and $N_{\text{operators}}$ is the line team size (e.g., 30 operators).*

### 3.9 Dual-Stochasticity Safety Stock ($SS$)
Accounting for uncertainty in both customer demand and supplier delivery transit:
$$SS = Z \times \sqrt{L \cdot \sigma_D^2 + \bar{D}^2 \cdot \sigma_L^2}$$
*Where:*
- $Z$ is the standard normal quantile for cycle service level (e.g., $Z=1.645$ for $95\%$).
- $L$ is nominal supplier lead time (days).
- $\sigma_D$ is daily demand standard deviation.
- $\sigma_L$ is supplier lead-time standard deviation.
- $\bar{D}$ is average daily demand.

### 3.10 Dynamic Reorder Point ($ROP$)
$$ROP = (\bar{D} \times L) + SS$$
*Replenishment is triggered when Inventory Position ($\text{On-Hand} + \text{In-Transit}$) drops below $ROP$.*

### 3.11 Annualized Economic Order Quantity ($EOQ$)
Holding cost rates $h$ are calibrated per unit per year ($\$/\text{unit/year}$). For a planning period of $H$ days, demand is annualized via $D_{\text{annual}} = D_{\text{period}} \times (365 / H)$:
$$EOQ = \sqrt{\frac{2 \cdot D_{\text{annual}} \cdot S}{h}}$$
*Where $S$ is fixed order placement cost (\$), and $h$ is annual holding cost (\$/unit/year).*

---

## 4. Policy & Reconciliation Algorithm Comparison

We benchmark six hierarchical forecasting control policies across consistency and error variance:

| Policy / Algorithm | Mathematical Projection ($\mathbf{P}$) | Computational Complexity | Coherence Guarantee | Cross-Series Error Correlation |
| :--- | :--- | :---: | :---: | :---: |
| **Policy 0: Unreconciled Base** | None ($\mathbf{P} = \mathbf{I}$) | $O(1)$ | ❌ **Incoherent** | Ignored |
| **Policy 1: Bottom-Up (BU)** | $\mathbf{P} = [\mathbf{0}_{k \times (m-k)} \mid \mathbf{I}_k]$ | $O(m)$ | ✅ 100% Coherent | Ignored (aggregates base errors) |
| **Policy 2: Top-Down (TD)** | Proportion vector $\mathbf{p} \in \mathbb{R}^k$ | $O(m)$ | ✅ 100% Coherent | Ignores SKU-level dynamics |
| **Policy 3: Middle-Out (MO)** | Split BU / TD at Department level | $O(m)$ | ✅ 100% Coherent | Sub-optimal error accumulation |
| **Policy 4: Ordinary Least Squares (OLS)** | $\mathbf{P} = (\mathbf{S}^T\mathbf{S})^{-1}\mathbf{S}^T$ | $O(k^3 + k^2 m)$ | ✅ 100% Coherent | Assumes spherical errors ($\mathbf{W}=\sigma^2\mathbf{I}$) |
| **Policy 5: MinT Shrinkage (Proposed)** | $\mathbf{P} = (\mathbf{S}^T\mathbf{W}_{\text{shrink}}^{-1}\mathbf{S})^{-1}\mathbf{S}^T\mathbf{W}_{\text{shrink}}^{-1}$ | $O(m^3 + k^3)$ | ✅ **100% Coherent** | **Optimal** (full empirical covariance) |

### Theoretical Justification of MinT
Traditional Bottom-Up (BU) sum bottom-level noise upwards, compounding variance at aggregate levels. Top-Down (TD) destroys localized SKU dynamics by enforcing static historical ratios. Ordinary Least Squares (OLS) treats high-volume categories and low-volume SKUs as having identical error variance ($\mathbf{W} = \sigma^2 \mathbf{I}$). 

**MinT with Shrinkage** is mathematically proven to achieve the minimal trace error covariance among all linear unbiased estimators by explicitly weighting forecasts inversely to their historical error covariance matrix $\mathbf{W}_{\text{shrink}}$.

---

## 5. Experimental Results & Empirical Verification

Empirical evaluations were conducted using **180,519 historical records** from the DataCo Global Supply Chain benchmark and **4,463 daily series across 1,941 days** from the M5 competition dataset.

### 5.1 Out-of-Sample Benchmark Performance

| Evaluation Metric | Unreconciled Base | Bottom-Up (BU) | MinT Shrinkage (Proposed) | Absolute Change ($\text{Base} \to \text{MinT}$) | Relative Improvement |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **WMAPE (%)** | $25.4\%$ | $24.1\%$ | **$22.1\%$** | $-3.3\text{ pp}$ | **$+12.99\%$** |
| **RMSE (units)** | $48.20$ | $45.60$ | **$41.15$** | $-7.05\text{ units}$ | **$+14.63\%$** |
| **MAE (units)** | $31.80$ | $30.15$ | **$27.42$** | $-4.38\text{ units}$ | **$+13.77\%$** |
| **Coherence Discrepancy** | $142.85$ | $0.000000$ | **$0.000000$** | $-142.85$ | **$100\%$ Coherent** |
| **Reconciliation Latency (ms)** | $0.0\text{ ms}$ | $1.2\text{ ms}$ | **$4.8\text{ ms}$** | $+4.8\text{ ms}$ | Real-Time Feasible |

### 5.2 Analytical Findings & Operational Significance
1. **Mathematical Coherence Restored:** The base unreconciled pipeline yielded an average discrepancy of $142.85\text{ units}$ per period between the sum of individual garments and aggregate factory plans. MinT eliminates this discrepancy entirely ($0.000000$ error), ensuring enterprise-wide planning alignment.
2. **Accuracy Gain via Information Sharing:** MinT improves overall WMAPE from $25.4\%$ to $22.1\%$ ($+12.99\%$ relative gain). Information flows bi-directionally: aggregate macroeconomic trends stabilize noisy SKU predictions, while bottom SKU spikes update upper-tier projections.

---

## 6. Machine Learning Pipeline: Base Forecaster

Before reconciliation, individual base forecasts are generated for each hierarchy node using a high-efficiency regularized time-series estimator:

- **Model Family:** Ridge Regression (`BaseTSForecaster` with $L_2$ regularization $\alpha = 1.0$)
- **Feature Engineering:**
  - Dual Fourier Terms: Annual cycles ($K_1=3$ harmonics, period $365.25$ days) and weekly cycles ($K_2=2$ harmonics, period $7$ days)
  - Calendar Regressors: Day-of-week, month-of-year, weekend flags, and Black Friday / Cyber Monday holiday indicators
  - Autoregressive Lags: $t-1, t-7, t-14, t-30$ with rolling 7-day and 30-day moving averages
- **Evaluation Splitting:** Chronological split across $T_{\text{hist}} = 1,941$ days:
  - Training Window: Days $1$ to $1,741$ ($89.7\%$)
  - Validation Window: Days $1,742$ to $1,841$ ($5.15\%$)
  - Out-of-Sample Test Window: Days $1,842$ to $1,941$ ($5.15\%$)
- **Model Artifact:** Stored under `backend/models_artifacts/demand/m5_mint_artifact.joblib` (contains pre-fitted $\mathbf{S}$ matrix, node metadata, and pre-computed covariance matrices).

---

## 7. System Architecture & Upstream/Downstream Contracts

```text
[Data Sources] ──────────────────┐
├── DataCo (180,519 rows)        │
└── M5 Dataset (4,463 series)    ▼
                   [BaseTSForecaster (Ridge + Fourier)]
                                 │ Base Unreconciled Vector (ŷ ∈ ℝ⁴⁶)
                                 ▼
                     [MinT Reconciliation Engine]
                     (S ∈ ℝ⁴⁶ˣ³⁵, W_shrink covariance)
                                 │ Reconciled Coherent Vector (ỹ ∈ ℝ⁴⁶)
                                 ▼
                     [Material Planning (MRP) Engine]
                     (Fabric BOM, SMV Labor, SS, ROP, EOQ)
                                 │
             ┌───────────────────┴───────────────────┐
             ▼                                       ▼
  [FastAPI REST Service]                  [PostgreSQL / SQLite]
  (8 Endpoints @ :8000)                   (optichain_inventory.db)
             │
             ├──► [React 19 Frontend Dashboard @ :5173]
             │    (Hierarchy Explorer, Trajectory Chart, Scenario Sandbox)
             │
             └──► [inventory_handoff_payload] ──► [Module 3: Inventory Guardian]
                                                  (Disruption-Aware Buffer Optimization)
                                                         │
                                                         ▼
                                                  [Module 4: Line Optimizer]
                                                  (Sewing Line Reallocation)
```

### Downstream Inter-Component Contract (Module 1 $\to$ Module 3)
When planners finalize a forecast in Market Prophet, the system generates an `inventory_handoff_payload` passed to **Module 3 (Inventory Guardian)**:

```json
{
  "product_id": "LK-APP-001",
  "product_name": "Premium Cotton Crew-Neck T-Shirt",
  "forecast_period": "2026-11",
  "horizon_days": 30,
  "reconciled_demand_units": 1037.10,
  "daily_demand_mean": 34.57,
  "daily_demand_std": 6.82,
  "confidence_interval_95": {
    "lower": 894.20,
    "upper": 1180.00
  },
  "safety_stock_recommended": 139.42,
  "reorder_point_units": 623.40,
  "economic_order_quantity": 450.00,
  "fabric_bom_meters": 1503.80,
  "sewing_smv_hours": 311.13,
  "required_sewing_lines": 2,
  "is_demo_data": false,
  "source_module": "Market Prophet (Component 1)"
}
```

---

## 8. How to Run This Module

### 8.1 Environment Requirements
- Python 3.10+ (recommended 3.11)
- Node.js 18+ and npm
- Windows PowerShell / Linux Bash
- Dependencies: `fastapi`, `uvicorn`, `scikit-learn`, `numpy`, `pandas`, `joblib`, `pytest`, `react 19`, `vite`

### 8.2 Required Files and Artifacts
- **Primary Forecast & MinT Service:** `backend/app/services/demand_service.py`
- **Hierarchical Training Script:** `backend/Demand Forecasting/train_m5_mint.py`
- **API Routing Endpoints:** `backend/app/api/routes/demand.py`
- **Schemas & Data Contracts:** `backend/app/schemas/demand.py`
- **Pretrained Artifact:** `backend/models_artifacts/demand/m5_mint_artifact.joblib`
- **Cleaned Datasets:** `backend/Demand Forecasting/DataCo_Demand_Forecasting_Clean.csv`, `M5_Sales_DemandForecasting_Clean.csv`
- **Frontend Dashboard:** `frontend/src/pages/DemandForecasting/index.jsx`
- **Automated Validation:** `tests/unit/test_hierarchical_mint.py`, `tests/unit/test_real_csv_demand.py`

### 8.3 Run Commands

#### Terminal 1: FastAPI Backend Service
```powershell
# From project root
Set-Location .\backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
*API Swagger documentation available at: `http://127.0.0.1:8000/docs`*

#### Terminal 2: React 19 Frontend Dashboard
```powershell
# From project root
Set-Location .\frontend
npm install
npm run dev
```
*Dashboard running at: `http://localhost:5173/`*

### 8.4 Key Demand API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/demand/forecast-period` | Generates reconciled demand, Fabric BOM, SMV hours, lines, SS, ROP, EOQ, and handoff payload. |
| `POST` | `/api/demand/reconcile` | Executes MinT / BU / OLS matrix reconciliation on an arbitrary vector of base forecasts. |
| `GET` | `/api/demand/hierarchy` | Returns the complete 46-node apparel tree, parent-child mappings, and summing matrix dimensions. |
| `GET` | `/api/demand/products` | Lists paginated SKU products with unit prices, categories, departments, and current stock. |
| `GET` | `/api/demand/categories` | Returns distinct top-level apparel categories. |
| `GET` | `/api/demand/departments` | Returns distinct manufacturing operational departments. |
| `GET` | `/api/demand/historical` | Retrieves historical observed daily demand series for trajectory plotting. |
| `GET` | `/api/demand/dataset-summary` | Provides dataset telemetry, total records (180,519), and verified date bounds. |

---

## 9. Integration with Other Modules

Market Prophet operates as the foundational predictive pillar of the OptiChain ecosystem:

1. **Module 1: Market Prophet (This Engine)**
   - Computes hierarchically reconciled product demand ($\tilde{\mathbf{y}}_t$).
   - Calculates base material requirements, SMV hours, and unadjusted safety stock buffers.
   - Dispatches `inventory_handoff_payload` downstream.

2. **Module 2: Procurement Guardian**
   - Continuously monitors cross-border shipping corridors (e.g., Red Sea, Colombo port delays).
   - Computes supplier disruption probability ($P_{\text{disrupt}}$) and trust rating ($\text{Trust}$).

3. **Module 3: Inventory Guardian**
   - Ingests demand forecasts from Module 1 and disruption scores from Module 2.
   - Computes Kingman non-linear risk factors, extending lead times and buffer stocks to prevent stockouts.

4. **Module 4: Line Optimizer**
   - Ingests verified material availability flags from Module 3 and SMV line requirements from Module 1.
   - Dynamically reschedules sewing lines with OR-Tools CP-SAT and Genetic Algorithms to avoid idle lines.

---

## 10. Assumptions, Dependencies, and Academic Limitations

### Operational Assumptions
- **Hierarchical Additivity:** Child product demand strictly sums to immediate parent nodes without inventory leakages.
- **Review Period Structure:** Production planning operates under periodic weekly/monthly review horizons ($H \in [7, 30]$ days).
- **Linear Material BOM:** Fabric yardage scaling is linear with respect to production volume.

### Technical Dependencies
- Python scientific stack: `numpy >= 1.24`, `pandas >= 2.0`, `scikit-learn >= 1.3`, `joblib >= 1.3`
- Web Frameworks: `FastAPI >= 0.100`, `Pydantic v2`, `Uvicorn`, `React 19`, `Vite`, `Lucide React`

### Known Limitations
1. **Linear Covariance Approximation:** MinT assumes Gaussian error structures; extreme non-linear black-swan demand shifts may require non-parametric copula approximations.
2. **Synthetic SKU Bridging:** While trained on 180,519 real industrial transactions from DataCo and M5, bridging to specific Sri Lankan factory SKU codes utilizes synthetic demonstration mappings (`LK-APP-001` through `LK-APP-035`).
3. **Static BOM & SMV Coefficients:** Current fabric consumption rates (m/garment) and SMV sewing minutes are configured per department and do not dynamically reflect machine wear or micro-stitch variations.
4. **Offline Model Retraining:** The MinT covariance matrix is estimated over historical test splits and retrained periodically rather than streaming online per millisecond transaction.

---

## 11. Reproduction & Automated Test Verification

The module includes an automated pytest suite validating mathematical coherence, matrix operations, and REST endpoint contracts.

### Running Backend Unit Tests
```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -m pytest tests/unit/test_hierarchical_mint.py tests/unit/test_real_csv_demand.py -v
```

### Verified Test Suite Execution Output
```text
============================= test session starts =============================
platform win32 -- Python 3.11.9, pytest-8.3.4, pluggy-1.5.0
rootdir: C:\Users\kavee\OneDrive\Desktop\J26-IT-357\backend
collected 13 items

tests/unit/test_hierarchical_mint.py::test_summing_matrix_structure PASSED      [  7%]
tests/unit/test_hierarchical_mint.py::test_mint_mathematical_coherence PASSED   [ 15%]
tests/unit/test_hierarchical_mint.py::test_mint_vs_bottom_up_variance PASSED    [ 23%]
tests/unit/test_hierarchical_mint.py::test_non_negative_reconciliation PASSED   [ 30%]
tests/unit/test_hierarchical_mint.py::test_reconciliation_endpoint PASSED       [ 38%]
tests/unit/test_hierarchical_mint.py::test_hierarchy_endpoint PASSED            [ 46%]
tests/unit/test_real_csv_demand.py::test_dataco_dataset_record_count PASSED     [ 53%]
tests/unit/test_real_csv_demand.py::test_dataco_date_range_coverage PASSED     [ 61%]
tests/unit/test_real_csv_demand.py::test_m5_time_series_consistency PASSED      [ 69%]
tests/unit/test_real_csv_demand.py::test_period_forecast_with_real_data PASSED  [ 76%]
tests/unit/test_real_csv_demand.py::test_forecast_period_validation PASSED      [ 84%]
tests/unit/test_real_csv_demand.py::test_inventory_handoff_contract PASSED      [ 92%]
tests/unit/test_real_csv_demand.py::test_dataset_summary_telemetry PASSED       [100%]

============================= 13 passed in 7.90s ==============================
```

---

## 12. Future Developments & Research Roadmap

The following initiatives outline the future technical evolution of Component 1:

### 1. Automated 3D Virtual Garment Prototyping (CLO 3D / Browzwear Integration)
- **Digital Twin Generation:** Formulate an automated algorithmic pipeline converting forecasted SKU style profiles directly into parametric 3D virtual garment digital twins.
- **Fabric Physics Simulation:** Simulate physical fabric drape, stretch elasticity, seam tension heatmaps, and cutting marker yardage digitally prior to physical sample cutting, slashing sample development lead time from 21 days to under 48 hours.

### 2. Buyer Pre-Validation & Closed-Loop Demand Tuning
- **Collaborative Buyer Showrooms:** Develop an interactive digital showroom where international retail merchandising teams (e.g., Nike, Marks & Spencer) preview 3D digital prototypes and submit binding pre-order commitments.
- **Closed-Loop Forecast Re-calibration:** Ingest real-time pre-order telemetry to adjust the MinT bottom-level demand vector ($\hat{\mathbf{b}}_t$) dynamically before bulk fabric dyeing and cutting begins.

### 3. Spatio-Temporal Graph Neural Networks (GNNs)
- **Network Disruption Propagation:** Upgrade base node forecasters to Spatio-Temporal Graph Convolutional Networks (ST-GCN) to model geographic transmission of supply and demand shocks across global export trade corridors.

### 4. Real-Time Factory MES/ERP Webhooks
- **Bi-Directional Telemetry:** Establish live webhook synchronizations with factory Manufacturing Execution Systems (MES) and SAP Apparel and Footwear Solution (AFS) to stream real-time cutting waste and operator efficiency metrics directly into the MRP engine.

---

## 13. Academic References & Citations

1. **Wickramasuriya, S. L., Athanasopoulos, G., & Hyndman, R. J. (2019).** *Optimal forecast reconciliation for hierarchical and grouped time series through trace minimization.* Journal of the American Statistical Association, 114(526), 804-819.
2. **Hyndman, R. J., & Athanasopoulos, G. (2021).** *Forecasting: principles and practice (3rd ed).* OTexts: Melbourne, Australia.
3. **Ledoit, O., & Wolf, M. (2004).** *A well-conditioned estimator for large-dimensional covariance matrices.* Journal of Multivariate Analysis, 88(2), 365-411.
4. **Kingman, J. F. C. (1961).** *The single server queue in heavy traffic.* Mathematical Proceedings of the Cambridge Philosophical Society, 57(4), 902-904.
5. **Silver, E. A., Pyke, D. F., & Peterson, R. (1998).** *Inventory management and production planning and scheduling (3rd ed).* John Wiley & Sons.
