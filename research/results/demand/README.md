# Demand Forecasting Research & Evaluation Results

This folder tracks evaluation benchmarks, mathematical coherence verification, and model artifact summaries for **Module 1: Market Prophet**.

## Model Artifact Details

- **Model Name**: `M5-Hierarchical-MinT-Forecaster`
- **Version**: `Hierarchical-MinT-LK-v2.4`
- **Trained Artifact Location**: [`backend/models_artifacts/demand/m5_mint_artifact.joblib`](file:///c:/Users/kavee/OneDrive/Desktop/J26-IT-357/backend/models_artifacts/demand/m5_mint_artifact.joblib)
- **Hierarchy Structure**:
  - $m = 81$ total time-series nodes (`1 Total + 3 Categories + 7 Departments + 70 Dept-Store series`)
  - $k = 70$ bottom-level department-store series
  - $T = 1,913$ historical days (`2011-01-29` to `2016-04-24`)
- **Reconciliation Performance**:
  - MinT Coherence: 100% verified ($\max |\tilde{y} - S \tilde{b}| < 10^{-4}$)
  - Covariance Regularization: Ledoit-Wolf-style diagonal shrinkage ($\lambda = 0.20$)
  - Non-negativity preservation: $\tilde{b} = \max(0, P \hat{y})$

For comprehensive component documentation, system architecture, and API references, see:
- [Market Prophet Component README](file:///c:/Users/kavee/OneDrive/Desktop/J26-IT-357/backend/Demand%20Forecasting/README.md)
