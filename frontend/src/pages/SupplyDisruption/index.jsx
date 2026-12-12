import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../../context/ThemeContext';
import { downloadBatchCsvTemplate, downloadSupplyRiskReport, getSupplyHistory, getWeatherRouteRisk, predictSupplyRisk, uploadBatchSupplyCsv } from '../../services/supplyService';

const DEFAULT_PREDICTION_INPUT = {
  product_name: 'Organic Cotton Denim Fabric',
  category_name: 'Knitted Fabric',
  supplier_name: 'TexLanka Mills',
  year: '2026',
  month: '5',
  expected_delay_days: '0',
  shipping_mode: 'Standard Class',
  order_region: 'Western Europe',
};

export default function SupplyDisruptionView({ onNavigate }) {
  const { isDark } = useTheme();
  const palette = isDark ? THEME_PALETTES.dark : THEME_PALETTES.light;
  const styles = useMemo(() => buildThemedStyles(isDark, palette), [isDark, palette]);
  const getRiskToneColor = (level) => palette[(level || 'low').toLowerCase()] || palette.low;

  const [filterMode, setFilterMode] = useState('all'); // 'all' or 'highRisk'
  const [selectedNode, setSelectedNode] = useState(null);
  const [predictionInput, setPredictionInput] = useState(DEFAULT_PREDICTION_INPUT);
  const [prediction, setPrediction] = useState(null);
  const [isPredicting, setIsPredicting] = useState(false);
  const [predictionError, setPredictionError] = useState('');
  const [activeScenario, setActiveScenario] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState('pdf');
  const [exportRiskLevel, setExportRiskLevel] = useState('all');
  const [weatherRisk, setWeatherRisk] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState('');
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState('');
  const [batchResult, setBatchResult] = useState(null);
  const [batchFileName, setBatchFileName] = useState('');
  const [hoveredTrendIndex, setHoveredTrendIndex] = useState(null);
  const [isFullHistoryModalOpen, setIsFullHistoryModalOpen] = useState(false);
  const [fullHistoryItems, setFullHistoryItems] = useState([]);
  const [fullHistoryLoading, setFullHistoryLoading] = useState(false);
  const [fullHistoryError, setFullHistoryError] = useState('');
  const [fullHistoryFilter, setFullHistoryFilter] = useState('all');
  const [selectedMitigationId, setSelectedMitigationId] = useState(null);

  useEffect(() => {
    if (prediction?.mitigation_options?.length) {
      const best = prediction.mitigation_options.find((opt) => opt.is_best_option);
      setSelectedMitigationId(best ? best.id : prediction.mitigation_options[0].id);
    } else {
      setSelectedMitigationId(null);
    }
  }, [prediction]);

  async function fetchHistory() {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const rows = await getSupplyHistory(12);
      setHistoryItems(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setHistoryError('Unable to load recent evaluations. Backend may be offline.');
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    fetchHistory();
  }, []);

  useEffect(() => {
    async function fetchWeather() {
      setWeatherLoading(true);
      setWeatherError('');
      try {
        const data = await getWeatherRouteRisk();
        setWeatherRisk(data);
      } catch (err) {
        setWeatherError('Unable to load weather telemetry. Backend may be offline.');
      } finally {
        setWeatherLoading(false);
      }
    }
    fetchWeather();
    const interval = setInterval(fetchWeather, 5 * 60 * 1000);


  return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    document.body.style.overflow =
      isExportModalOpen || isBatchModalOpen || isFullHistoryModalOpen ? 'hidden' : 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isExportModalOpen, isBatchModalOpen, isFullHistoryModalOpen]);

  useEffect(() => {
    if (!isFullHistoryModalOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsFullHistoryModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullHistoryModalOpen]);

  async function openFullHistoryModal() {
    setIsFullHistoryModalOpen(true);
    setFullHistoryFilter('all');
    setFullHistoryLoading(true);
    setFullHistoryError('');
    try {
      const rows = await getSupplyHistory(500);
      setFullHistoryItems(Array.isArray(rows) ? rows : []);
    } catch (error) {
      setFullHistoryError(
        error instanceof Error ? error.message : 'Unable to load full evaluation history.'
      );
    } finally {
      setFullHistoryLoading(false);
    }
  }




  async function handleBatchTemplateDownload() {
    setBatchError('');
    try {
      await downloadBatchCsvTemplate();
    } catch (error) {
      setBatchError(
        error instanceof Error ? error.message : 'Unable to download sample PO CSV.'
      );
    }
  }

  async function handleBatchFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBatchFileName(file.name);
    setBatchLoading(true);
    setBatchError('');
    try {
      const data = await uploadBatchSupplyCsv(file);
      setBatchResult(data);
    } catch (error) {
      setBatchResult(null);
      setBatchError(
        error instanceof Error ? error.message : 'Batch CSV evaluation failed.'
      );
    } finally {
      setBatchLoading(false);
      event.target.value = '';
    }
  }

  function handleExportReport() {
    setIsExportModalOpen(true);
  }

  async function handleModalDownload() {
    setIsExportModalOpen(false);
    setIsExporting(true);
    setExportStatus('');
    try {
      await downloadSupplyRiskReport(exportFormat, exportRiskLevel);
      setExportStatus(`${exportFormat.toUpperCase()} report downloaded successfully`);
      setTimeout(() => setExportStatus(''), 4000);
    } catch (error) {
      setExportStatus(
        error instanceof Error ? `Export failed: ${error.message}` : 'Export failed'
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePredictionSubmit(event) {
    event.preventDefault();
    setIsPredicting(true);
    setPredictionError('');

    try {
      const result = await predictSupplyRisk({
        product_name: predictionInput.product_name,
        category_name: predictionInput.category_name,
        supplier_name: predictionInput.supplier_name,
        year: parseInt(predictionInput.year, 10) || 2026,
        month: parseInt(predictionInput.month, 10) || 5,
        scheduled_shipping_days: 4,
        expected_delay_days: parseInt(predictionInput.expected_delay_days, 10) || 0,
        shipping_mode: predictionInput.shipping_mode,
        order_region: predictionInput.order_region,
      });
      setPrediction(result);
      fetchHistory();
    } catch (error) {
      setPrediction(null);
      setPredictionError(
        error instanceof Error
          ? `Prediction unavailable: ${error.message}`
          : 'Prediction unavailable. Check the backend connection and try again.',
      );
    } finally {
      setIsPredicting(false);
    }
  }

  function updatePredictionInput(event) {
    const { name, value } = event.target;
    setPredictionInput((current) => ({ ...current, [name]: value }));
    setActiveScenario(null);
    setPrediction(null);
    setPredictionError('');
  }

  function applyPreset(preset, scenarioKey) {
    setPredictionInput(preset);
    setActiveScenario(scenarioKey);
    setPrediction(null);
    setPredictionError('');
  }

  function handleResetPrediction() {
    setPredictionInput(DEFAULT_PREDICTION_INPUT);
    setActiveScenario(null);
    setPrediction(null);
    setPredictionError('');
  }

  async function handleApplyMitigation() {
    if (!prediction || !prediction.mitigation_available) return;
    const options = prediction.mitigation_options || [];
    const chosen = options.find((opt) => opt.id === selectedMitigationId) || options[0];
    const nextInput = {
      ...predictionInput,
      shipping_mode: chosen?.recommended_shipping_mode || prediction.recommended_shipping_mode || predictionInput.shipping_mode,
      expected_delay_days:
        chosen?.recommended_delay_days !== undefined
          ? String(chosen.recommended_delay_days)
          : prediction.recommended_delay_days !== null && prediction.recommended_delay_days !== undefined
          ? String(prediction.recommended_delay_days)
          : predictionInput.expected_delay_days,
      month:
        chosen?.recommended_month !== undefined
          ? String(chosen.recommended_month)
          : predictionInput.month,
    };
    setPredictionInput(nextInput);
    setActiveScenario(null);
    setIsPredicting(true);
    setPredictionError('');
    try {
      const result = await predictSupplyRisk({
        product_name: nextInput.product_name,
        category_name: nextInput.category_name,
        supplier_name: nextInput.supplier_name,
        year: parseInt(nextInput.year, 10) || 2026,
        month: parseInt(nextInput.month, 10) || 5,
        scheduled_shipping_days: 4,
        expected_delay_days: parseInt(nextInput.expected_delay_days, 10) || 0,
        shipping_mode: nextInput.shipping_mode,
        order_region: nextInput.order_region,
      });
      setPrediction(result);
      fetchHistory();
    } catch (error) {
      setPredictionError(
        error instanceof Error
          ? `Prediction unavailable: ${error.message}`
          : 'Prediction unavailable. Check the backend connection and try again.',
      );
    } finally {
      setIsPredicting(false);
    }
  }

  const nodes = [
    { id: 1, name: 'TexLanka Mills', risk: 'normal', score: 91, delay: '0h', x: 38, y: 25 },
    { id: 2, name: 'Shanghai Hub', risk: 'high', score: 58, delay: '54h', x: 55, y: 38 },
    { id: 3, name: 'Pacific Denim Co', risk: 'normal', score: 87, delay: '4h', x: 32, y: 40 },
    { id: 4, name: 'Chittagong Port', risk: 'high', score: 49, delay: '72h', x: 72, y: 38 },
    { id: 5, name: 'Colombo Port', risk: 'moderate', score: 74, delay: '18h', x: 48, y: 62 },
    { id: 6, name: 'Ningbo-Zhoushan', risk: 'high', score: 42, delay: '66h', x: 42, y: 70 },
  ];

  const filteredNodes = filterMode === 'highRisk' 
    ? nodes.filter(n => n.risk === 'high') 
    : nodes;

  const weatherPorts = weatherRisk?.ports ?? [];
  const highRiskPortsCount = weatherRisk
    ? weatherPorts.filter(
        (port) =>
          port.status_badge === 'DISRUPTED' || (Number(port.typhoon_monsoon_risk_score) || 0) >= 60,
      ).length
    : null;
  const avgPortDelayHours =
    weatherPorts.length > 0
      ? Math.round(
          weatherPorts.reduce((sum, port) => sum + (Number(port.estimated_delay_hours) || 0), 0) /
            weatherPorts.length,
        )
      : null;

  function formatEvalTimestamp(value) {
    if (!value) return '--';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const recentTableItems = historyItems.slice(0, 5);
  const trendPoints = [...historyItems].reverse().map((item, idx) => {
    const riskPct = item.risk_score != null
      ? Number(item.risk_score)
      : Number(item.disruption_probability ?? 0) * 100;
    const trustPct = item.trust_score != null
      ? Number(item.trust_score)
      : Math.max(0, 100 - riskPct);
    return {
      index: idx + 1,
      riskPct: Math.min(100, Math.max(0, riskPct)),
      trustPct: Math.min(100, Math.max(0, trustPct)),
      supplier: item.supplier_name || item.supplier_id || 'Unknown Supplier',
      product: item.product_name || item.vendor_id || 'Unknown Product',
      timestamp: formatEvalTimestamp(item.created_at),
    };
  });

  return (
    <div style={styles.container} className="animate-fade-in">
      {/* Title & Header */}
      <div style={styles.headerRow}>
        <div>
          <h1 style={styles.pageTitle}>Supply Disruption Predictor</h1>
          <p style={styles.pageSubtitle}>
            Continuous evaluation of supplier reliability to predict potential supply disruptions before they affect production planning.
          </p>
        </div>
        <div style={{
          ...styles.activeAlertsBadge,
          ...(prediction && !prediction.early_warning_alert ? styles.clearAlertsBadge : {}),
        }}>
          <span
            style={{
              ...styles.redDot,
              ...(prediction && !prediction.early_warning_alert ? styles.greenDot : {}),
            }}
            className={prediction?.early_warning_alert ? 'pulse-dot-red' : ''}
          />
          <span>
            {prediction
              ? prediction.early_warning_alert ? 'EARLY WARNING ACTIVE' : 'NO EARLY WARNING'
              : 'AWAITING PREDICTION'}
          </span>
        </div>
      </div>

      <section style={styles.predictionPanel} aria-busy={isPredicting}>
        <div style={styles.predictionPanelHeader}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2" style={{ flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10"></circle>
                <circle cx="12" cy="12" r="6"></circle>
                <circle cx="12" cy="12" r="2"></circle>
              </svg>
              <h2 style={styles.predictionTitle}>Product-Wise &amp; Period-Wise Shipment Risk Predictor</h2>
            </div>
            <p style={styles.predictionSubtitle}>
              Continuous evaluation of supplier reliability, transit variances, and seasonal weather disruptions.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setIsBatchModalOpen(true)}
              style={styles.batchTriggerBtn}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              <span>Batch PO CSV Evaluator</span>
            </button>
            {prediction && (
              <>
                {prediction.seasonal_risk_applied && (
                  <span style={styles.monsoonBadge}>
                    Monsoon Multiplier Active
                  </span>
                )}
                <span style={{ ...styles.riskBadge, ...styles[`risk${prediction.risk_level}`] }}>
                  {prediction.risk_level.toUpperCase()} RISK
                </span>
              </>
            )}
          </div>
        </div>

        {/* Quick Presets for Demo */}
        <div style={styles.presetsBar}>
          <span style={styles.presetsLabel}>QUICK SCENARIOS:</span>
          <button
            type="button"
            onClick={() => applyPreset({
              product_name: 'Organic Cotton Denim Fabric',
              category_name: 'Knitted Fabric',
              supplier_name: 'TexLanka Mills',
              year: '2026',
              month: '2',
              expected_delay_days: '0',
              shipping_mode: 'Standard Class',
              order_region: 'Western Europe',
            }, 'ontime')}
            style={{
              ...styles.presetChip,
              ...(activeScenario === 'ontime' ? styles.presetChipActive : {}),
            }}
          >
            On-Time Denim (Feb / Low Risk)
          </button>
          <button
            type="button"
            onClick={() => applyPreset({
              product_name: 'Organic Cotton Denim Fabric',
              category_name: 'Knitted Fabric',
              supplier_name: 'TexLanka Mills',
              year: '2026',
              month: '5',
              expected_delay_days: '3',
              shipping_mode: 'Standard Class',
              order_region: 'Western Europe',
            }, 'monsoon')}
            style={{
              ...styles.presetChip,
              ...(activeScenario === 'monsoon' ? styles.presetChipActive : {}),
            }}
          >
            Monsoon Delay (May / 3d Delay)
          </button>
          <button
            type="button"
            onClick={() => applyPreset({
              product_name: 'Blended Knit Fabric',
              category_name: 'Woven Fabric',
              supplier_name: 'South Asia Textiles',
              year: '2026',
              month: '11',
              expected_delay_days: '6',
              shipping_mode: 'Second Class',
              order_region: 'South Asia',
            }, 'highrisk')}
            style={{
              ...styles.presetChip,
              ...(activeScenario === 'highrisk' ? styles.presetChipActive : {}),
            }}
          >
            High-Risk Peak (Nov / 6d Delay)
          </button>
        </div>

        <form onSubmit={handlePredictionSubmit} style={styles.predictionFormContainer}>
          {/* Row 1: Product Name, Category Name, Supplier Name, Year */}
          <div style={styles.formRow1}>
            <label style={styles.fieldLabel}>
              <span>Product Name <span style={styles.requiredStar}>*</span></span>
              <select
                name="product_name"
                required
                disabled={isPredicting}
                value={predictionInput.product_name}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="Organic Cotton Denim Fabric">Organic Cotton Denim Fabric</option>
                <option value="Recycled Polyester Yarn">Recycled Polyester Yarn</option>
                <option value="Blended Knit Fabric">Blended Knit Fabric</option>
                <option value="Heavyweight Canvas">Heavyweight Canvas</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Category Name <span style={styles.requiredStar}>*</span></span>
              <select
                name="category_name"
                required
                disabled={isPredicting}
                value={predictionInput.category_name}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="Knitted Fabric">Knitted Fabric</option>
                <option value="Woven Fabric">Woven Fabric</option>
                <option value="Trims & Accessories">Trims &amp; Accessories</option>
                <option value="Yarn & Fibers">Yarn &amp; Fibers</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Supplier Name <span style={styles.requiredStar}>*</span></span>
              <select
                name="supplier_name"
                required
                disabled={isPredicting}
                value={predictionInput.supplier_name}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="TexLanka Mills">TexLanka Mills</option>
                <option value="Pacific Denim Co">Pacific Denim Co</option>
                <option value="South Asia Textiles">South Asia Textiles</option>
                <option value="Global Trims Ltd">Global Trims Ltd</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Year <span style={styles.requiredStar}>*</span></span>
              <input
                name="year"
                type="number"
                min="2020"
                max="2035"
                required
                disabled={isPredicting}
                value={predictionInput.year}
                onChange={updatePredictionInput}
                placeholder="2026"
                style={styles.fieldInput}
              />
            </label>
          </div>

          {/* Row 2: Est. Delivery Month, Shipping Mode, Order Region, Expected Delay */}
          <div style={styles.formRow2}>
            <label style={styles.fieldLabel}>
              <span>Est. Delivery Month <span style={styles.requiredStar}>*</span></span>
              <select
                name="month"
                required
                disabled={isPredicting}
                value={predictionInput.month}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="1">01 - January</option>
                <option value="2">02 - February</option>
                <option value="3">03 - March</option>
                <option value="4">04 - April</option>
                <option value="5">05 - May (Monsoon Peak)</option>
                <option value="6">06 - June (Monsoon Season)</option>
                <option value="7">07 - July</option>
                <option value="8">08 - August</option>
                <option value="9">09 - September</option>
                <option value="10">10 - October (Monsoon Season)</option>
                <option value="11">11 - November (Monsoon Peak)</option>
                <option value="12">12 - December</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Shipping Mode <span style={styles.requiredStar}>*</span></span>
              <select
                name="shipping_mode"
                required
                disabled={isPredicting}
                value={predictionInput.shipping_mode}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="Standard Class">Standard Class</option>
                <option value="Second Class">Second Class</option>
                <option value="First Class">First Class</option>
                <option value="Same Day">Same Day</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Order Region <span style={styles.requiredStar}>*</span></span>
              <select
                name="order_region"
                required
                disabled={isPredicting}
                value={predictionInput.order_region}
                onChange={updatePredictionInput}
                style={styles.fieldSelect}
              >
                <option value="Western Europe">Western Europe</option>
                <option value="South Asia">South Asia</option>
                <option value="Southeast Asia">Southeast Asia</option>
                <option value="Eastern Asia">Eastern Asia</option>
                <option value="Central America">Central America</option>
                <option value="South America">South America</option>
                <option value="North Africa">North Africa</option>
                <option value="East of USA">East of USA</option>
                <option value="US Center ">US Center</option>
                <option value="West of USA ">West of USA</option>
                <option value="Southern Europe">Southern Europe</option>
                <option value="Northern Europe">Northern Europe</option>
                <option value="Eastern Europe">Eastern Europe</option>
              </select>
            </label>

            <label style={styles.fieldLabel}>
              <span>Expected Delay (Days) <span style={styles.requiredStar}>*</span></span>
              <input
                name="expected_delay_days"
                type="number"
                min="0"
                max="30"
                step="1"
                required
                disabled={isPredicting}
                value={predictionInput.expected_delay_days}
                onChange={updatePredictionInput}
                placeholder="0 = on-time"
                style={styles.fieldInput}
              />
            </label>
          </div>

          <div style={styles.formActionsRow}>
            <span style={styles.formHint}>
              Scheduled: 4 days · Real transit = {4 + Number(predictionInput.expected_delay_days || 0)} days
              {Number(predictionInput.expected_delay_days) > 0 ? ` (+${predictionInput.expected_delay_days}d delay penalty)` : ' (On-schedule)'}
              {[5, 6, 10, 11].includes(Number(predictionInput.month)) ? ' · Monsoon multiplier active' : ''}
            </span>
            <button type="submit" style={styles.predictButton} disabled={isPredicting}>
              {isPredicting ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="spin-active" style={{ flexShrink: 0 }}>
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                  </svg>
                  Evaluating...
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                  </svg>
                  Evaluate Product &amp; Period Risk
                </>
              )}
            </button>
          </div>
        </form>

        {predictionError && (
          <div role="alert" style={styles.predictionError}>
            {predictionError}
          </div>
        )}

        {/* Prediction Results Banner & Key Metrics */}
        {prediction && (
          <div style={styles.resultsContainer} aria-live="polite">
            {/* Identity Banner */}
            <div style={{
              ...styles.predictionSummaryBanner,
              borderLeftColor: prediction.risk_level === 'high' ? '#ef4444' : prediction.risk_level === 'medium' ? '#f59e0b' : '#10b981',
            }}>
              <div style={styles.summaryBannerLeft}>
                <div style={styles.summaryProductTitle}>
                  <span style={{ fontWeight: 800 }}>{prediction.product_name}</span>
                  <span style={styles.categoryBadge}>{prediction.category_name || predictionInput.category_name}</span>
                </div>
                <div style={styles.summarySupplierText}>
                  Supplier: <strong style={{ color: 'var(--text-main)' }}>{prediction.supplier_name}</strong>
                  <span style={styles.summarySeparator}>•</span>
                  <span>Period: <strong style={{ color: 'var(--text-main)' }}>{new Date(prediction.year || 2026, (prediction.month || 1) - 1).toLocaleString('default', { month: 'long' })} {prediction.year}</strong></span>
                  <span style={styles.summarySeparator}>•</span>
                  <span>Mode: <strong style={{ color: 'var(--text-main)' }}>{predictionInput.shipping_mode} ({predictionInput.order_region})</strong></span>
                </div>
              </div>
              <div style={styles.summaryBannerRight}>
                {prediction.seasonal_risk_applied ? (
                  <span style={styles.monsoonAlertBadge}>
                    Monsoon Season Trade Lane Multiplier Applied (+20%)
                  </span>
                ) : (
                  <span style={styles.calmSeasonBadge}>
                    Standard Seasonal Weather Conditions
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleResetPrediction}
                  style={styles.resetBannerBtn}
                  className="modal-close-btn"
                  title="Clear prediction results and reset form to defaults"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                    <path d="M3 3v5h5"></path>
                  </svg>
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* 4 Cards Grid */}
            <div style={styles.predictionResults}>
              {/* Card 1: Risk Score */}
              <div style={styles.predictionMetricCard}>
                <div style={styles.metricCardHeader}>
                  <span style={styles.predictionMetricLabel}>DISRUPTION RISK SCORE</span>
                  <span style={{
                    ...styles.metricLevelBadge,
                    backgroundColor: prediction.risk_level === 'high'
                      ? (isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)')
                      : prediction.risk_level === 'medium'
                      ? (isDark ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.14)')
                      : (isDark ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.12)'),
                    color: getRiskToneColor(prediction.risk_level),
                  }}>
                    {prediction.risk_level.toUpperCase()}
                  </span>
                </div>
                <div style={{
                  ...styles.predictionMetricValue,
                  color: getRiskToneColor(prediction.risk_level),
                }}>
                  {(prediction.risk_score ?? prediction.disruption_probability_percent).toFixed(1)}%
                </div>
                <div style={styles.metricProgressBarTrack}>
                  {(() => {
                    const basePct = Math.max(0, Number(prediction.base_ml_risk_component ?? 0));
                    const delayPct = Math.max(0, Number(prediction.delay_penalty_component ?? 0));
                    const monsoonPct = Math.max(0, Number(prediction.monsoon_penalty_component ?? 0));
                    const totalRaw = basePct + delayPct + monsoonPct;
                    const displayTotal = Math.min(100, Math.max(0, Number(prediction.risk_score ?? prediction.disruption_probability_percent ?? 0)));
                    const scale = totalRaw > 0 ? displayTotal / totalRaw : 0;
                

  return (
                      <div style={{ display: 'flex', width: '100%', height: '100%' }}>
                        {basePct > 0 && (
                          <div
                            style={{
                              width: `${(basePct * scale).toFixed(2)}%`,
                              height: '100%',
                              background: '#38bdf8',
                              transition: 'width 0.4s ease',
                            }}
                            title={`ML Base: ${basePct.toFixed(1)}%`}
                          />
                        )}
                        {delayPct > 0 && (
                          <div
                            style={{
                              width: `${(delayPct * scale).toFixed(2)}%`,
                              height: '100%',
                              background: '#f59e0b',
                              transition: 'width 0.4s ease',
                            }}
                            title={`Delay Penalty: +${delayPct.toFixed(1)}%`}
                          />
                        )}
                        {monsoonPct > 0 && (
                          <div
                            style={{
                              width: `${(monsoonPct * scale).toFixed(2)}%`,
                              height: '100%',
                              background: '#a855f7',
                              transition: 'width 0.4s ease',
                            }}
                            title={`Monsoon Penalty: +${monsoonPct.toFixed(1)}%`}
                          />
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div style={styles.xaiLegendRow}>
                  <span style={styles.xaiLegendPill}>
                    <span style={{ ...styles.xaiLegendDot, backgroundColor: '#38bdf8' }} />
                    <span>ML Base: {(prediction.base_ml_risk_component ?? 0).toFixed(1)}%</span>
                  </span>
                  <span style={styles.xaiLegendPill}>
                    <span style={{ ...styles.xaiLegendDot, backgroundColor: '#f59e0b' }} />
                    <span>Delay: +{(prediction.delay_penalty_component ?? 0).toFixed(1)}%</span>
                  </span>
                  <span style={styles.xaiLegendPill}>
                    <span style={{ ...styles.xaiLegendDot, backgroundColor: '#a855f7' }} />
                    <span>Monsoon: +{(prediction.monsoon_penalty_component ?? 0).toFixed(1)}%</span>
                  </span>
                </div>
                <div style={styles.metricCardFooter}>
                  XGBoost probability adjusted for transit delay and seasonality
                </div>
              </div>

              {/* Card 2: Trust Score */}
              <div style={styles.predictionMetricCard}>
                <div style={styles.metricCardHeader}>
                  <span style={styles.predictionMetricLabel}>SUPPLIER TRUST SCORE</span>
                  <span style={styles.inverseFormulaTag}>100 - Risk Score</span>
                </div>
                <div style={{
                  ...styles.predictionMetricValue,
                  color: (prediction.trust_score ?? prediction.supplier_trust_score) >= 65
                    ? palette.low
                    : (prediction.trust_score ?? prediction.supplier_trust_score) >= 35
                    ? palette.medium
                    : palette.high,
                }}>
                  {(prediction.trust_score ?? prediction.supplier_trust_score).toFixed(1)}
                  <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-dim)' }}> / 100</span>
                </div>
                <div style={styles.metricProgressBarTrack}>
                  <div style={{
                    ...styles.metricProgressBarFill,
                    width: `${Math.min(100, Math.max(0, prediction.trust_score ?? prediction.supplier_trust_score))}%`,
                    background: (prediction.trust_score ?? prediction.supplier_trust_score) >= 65
                      ? 'linear-gradient(90deg, #059669, #10b981)'
                      : (prediction.trust_score ?? prediction.supplier_trust_score) >= 35
                      ? 'linear-gradient(90deg, #f59e0b, #eab308)'
                      : 'linear-gradient(90deg, #ef4444, #f87171)',
                  }} />
                </div>
                <div style={styles.metricCardFooter}>
                  Strict inverse relationship: higher risk reduces trust score
                </div>
              </div>

              {/* Card 3: Delay Impact */}
              <div style={styles.predictionMetricCard}>
                <div style={styles.metricCardHeader}>
                  <span style={styles.predictionMetricLabel}>TRANSIT &amp; DELAY IMPACT</span>
                  <span style={{
                    ...styles.metricLevelBadge,
                    background: (prediction.expected_delay_days || 0) > 0
                      ? (isDark ? 'rgba(239, 68, 68, 0.15)' : 'rgba(239, 68, 68, 0.12)')
                      : (isDark ? 'rgba(16, 185, 129, 0.15)' : 'rgba(16, 185, 129, 0.12)'),
                    color: (prediction.expected_delay_days || 0) > 0 ? palette.high : palette.low,
                  }}>
                    {(prediction.expected_delay_days || 0) > 0 ? `+${prediction.expected_delay_days}d DELAY` : 'ON-TIME'}
                  </span>
                </div>
                <div style={styles.transitTimelineRow}>
                  <div style={styles.transitCol}>
                    <span style={styles.transitSubLabel}>SCHEDULED</span>
                    <strong style={styles.transitNum}>{prediction.scheduled_shipping_days ?? predictionInput.scheduled_shipping_days}d</strong>
                  </div>
                  <div style={styles.transitArrow}>➜</div>
                  <div style={styles.transitCol}>
                    <span style={styles.transitSubLabel}>EXPECTED DELAY</span>
                    <strong style={{ ...styles.transitNum, color: (prediction.expected_delay_days || 0) > 0 ? palette.high : palette.low }}>
                      +{(prediction.expected_delay_days ?? prediction.shipping_variance)}d
                    </strong>
                  </div>
                  <div style={styles.transitArrow}>=</div>
                  <div style={styles.transitCol}>
                    <span style={styles.transitSubLabel}>TOTAL TRANSIT</span>
                    <strong style={styles.transitNum}>{prediction.actual_shipping_days ?? (Number(predictionInput.scheduled_shipping_days) + Number(predictionInput.expected_delay_days))}d</strong>
                  </div>
                </div>
                <div style={styles.metricCardFooter}>
                  {prediction.delay_impact_description || `${prediction.expected_delay_days || 0} days expected delay applied to model input.`}
                </div>
              </div>

              {/* Card 4: Early Warning Alert */}
              <div style={styles.predictionMetricCard}>
                <div style={styles.metricCardHeader}>
                  <span style={styles.predictionMetricLabel}>EARLY WARNING STATUS</span>
                  <span style={{
                    ...styles.metricLevelBadge,
                    background: prediction.early_warning_alert
                      ? (isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)')
                      : (isDark ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.12)'),
                    color: prediction.early_warning_alert ? palette.high : palette.low,
                  }}>
                    {prediction.early_warning_alert ? 'TRIGGERED' : 'CLEAR'}
                  </span>
                </div>
                <div style={{
                  ...styles.predictionMetricValue,
                  fontSize: '20px',
                  color: prediction.early_warning_alert ? palette.high : palette.low,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <span style={{
                    ...styles.alertPillIndicator,
                    background: prediction.early_warning_alert ? '#ef4444' : '#10b981',
                  }} className={prediction.early_warning_alert ? 'pulse-dot-red' : ''} />
                  {prediction.early_warning_alert ? 'ACTION REQUIRED' : 'NORMAL PRODUCTION'}
                </div>
                <div style={{ ...styles.metricProgressBarTrack, height: '4px', background: 'transparent' }} />
                <div style={styles.metricCardFooter}>
                  {prediction.early_warning_alert
                    ? 'Disruption probability exceeds 50% threshold. Alert sent to Inventory Guardian.'
                    : 'Shipment risk within standard operating limits. No line stoppage expected.'}
                </div>
                {(prediction.early_warning_alert || (prediction.risk_score ?? prediction.disruption_probability_percent ?? 0) >= 50) && (
                  <button
                    type="button"
                    onClick={() => onNavigate && onNavigate('inventory')}
                    style={styles.inventoryCtaBtn}
                  >
                    <span>View +35% Safety Stock Impact in Smart Inventory</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* Prescriptive AI: Recommended Mitigation Actions Panel */}
            {prediction.mitigation_available && (
              <div style={styles.mitigationPanel}>
                <div style={styles.mitigationPanelHeader}>
                  <div>
                    <div style={styles.mitigationEyebrow}>PRESCRIPTIVE AI — RECOMMENDED MITIGATION ACTIONS</div>
                    <div style={styles.mitigationPanelSub}>
                      Compare counterfactual interventions below and evaluate your preferred option live.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyMitigation}
                    disabled={isPredicting || !selectedMitigationId}
                    style={styles.mitigationApplyBtn}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                      <polyline points="9 12 11 14 15 10"></polyline>
                    </svg>
                    <span>Evaluate Selected Action</span>
                  </button>
                </div>

                <div style={styles.mitigationOptionsList}>
                  {(prediction.mitigation_options || []).map((opt) => {
                    const isSelected = selectedMitigationId === opt.id;
                    const lvl = (opt.resulting_risk_level || 'low').toLowerCase();
                    return (
                      <div
                        key={opt.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedMitigationId(opt.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedMitigationId(opt.id);
                          }
                        }}
                        style={{
                          ...styles.mitigationOptionCard,
                          ...(isSelected ? styles.mitigationOptionCardSelected : {}),
                        }}
                      >
                        <div style={styles.mitigationOptionTop}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                            <span
                              style={{
                                ...styles.mitigationRadio,
                                ...(isSelected ? styles.mitigationRadioActive : {}),
                              }}
                            />
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={styles.mitigationOptionTitle}>{opt.title}</span>
                                {opt.is_best_option && (
                                  <span style={styles.bestReductionBadge}>BEST REDUCTION</span>
                                )}
                              </div>
                              <div style={styles.mitigationOptionDesc}>{opt.description}</div>
                            </div>
                          </div>

                          <div style={styles.mitigationOptionMetrics}>
                            <div style={styles.mitigationComparisonRow}>
                              <span style={styles.mitigationCurrent}>
                                {(prediction.risk_score ?? prediction.disruption_probability_percent).toFixed(1)}%
                              </span>
                              <span style={{ color: 'var(--text-dim)' }}>➜</span>
                              <span style={styles.mitigationProjected}>
                                <strong>{opt.mitigated_risk_score.toFixed(1)}%</strong>
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                              <span style={styles.mitigationDeltaBadge}>
                                -{opt.risk_reduction_percent.toFixed(1)}% Risk Reduction
                              </span>
                              <span style={{ ...styles.riskBadge, ...styles[`risk${lvl}`], padding: '2px 7px' }}>
                                {lvl.toUpperCase()}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div style={styles.mitigationParamRow}>
                          <span style={styles.mitigationParamPill}>Mode: {opt.recommended_shipping_mode}</span>
                          <span style={styles.mitigationParamPill}>Delay: {opt.recommended_delay_days}d</span>
                          <span style={styles.mitigationParamPill}>Month: {String(opt.recommended_month).padStart(2, '0')}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Grid: Left Radar Map, Right Early Warnings */}
      <div style={styles.topGrid}>
        {/* Radar / Geospatial Map Card */}
        <div style={styles.radarCard}>
          <div style={styles.cardHeader}>
            <div style={styles.cardTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2" style={{ marginRight: '8px' }}>
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
              </svg>
              Global Supply Network Status
            </div>
            <div style={styles.pillGroup}>
              <button
                onClick={() => setFilterMode('all')}
                style={{
                  ...styles.pillBtn,
                  background: filterMode === 'all' ? 'var(--bg-card-hover)' : 'transparent',
                  color: filterMode === 'all' ? 'var(--text-main)' : 'var(--text-dim)',
                }}
              >
                All Nodes
              </button>
              <button
                onClick={() => setFilterMode('highRisk')}
                style={{
                  ...styles.pillBtn,
                  background: filterMode === 'highRisk' ? '#3b82f6' : 'transparent',
                  color: filterMode === 'highRisk' ? '#ffffff' : 'var(--text-dim)',
                }}
              >
                High Risk Only
              </button>
            </div>
          </div>

          {/* Interactive Radar Visualizer */}
          <div style={styles.radarViewport}>
            <div style={styles.radarRings}>
              <div style={{ ...styles.ring, width: '90%', height: '90%' }} />
              <div style={{ ...styles.ring, width: '65%', height: '65%' }} />
              <div style={{ ...styles.ring, width: '40%', height: '40%' }} />
              <div style={{ ...styles.ring, width: '15%', height: '15%' }} />
              <div style={styles.crosshairH} />
              <div style={styles.crosshairV} />
              {/* Radar sweep beam */}
              <div style={styles.sweepLine} className="radar-sweep" />
            </div>

            {/* Nodes on Radar */}
            {filteredNodes.map((node) => {
              const isHigh = node.risk === 'high';
              const isMod = node.risk === 'moderate';
              const color = isHigh ? '#ef4444' : isMod ? '#f59e0b' : '#10b981';

          

  return (
                <div
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  style={{
                    ...styles.nodePoint,
                    left: `${node.x}%`,
                    top: `${node.y}%`,
                  }}
                  title={`${node.name} (Risk: ${node.risk}, Delay: ${node.delay})`}
                >
                  <span
                    style={{
                      ...styles.nodeDot,
                      backgroundColor: color,
                      boxShadow: `0 0 12px ${color}`,
                    }}
                    className={isHigh ? 'pulse-dot-red' : ''}
                  />
                  <span style={styles.nodeLabel}>{node.name}</span>
                </div>
              );
            })}

            {/* Bottom Floating Metric Chips */}
            <div style={styles.bottomChips}>
              <div style={styles.chip}>
                <span style={{ color: '#ef4444', marginRight: '6px' }}>▲</span>
                <div>
                  <div style={styles.chipLabel}>HIGH RISK NODES</div>
                  <div style={styles.chipValue}>
                    {highRiskPortsCount !== null ? highRiskPortsCount : '--'}
                  </div>
                </div>
              </div>

              <div style={styles.chip}>
                <span style={{ color: '#f59e0b', marginRight: '6px' }}>◷</span>
                <div>
                  <div style={styles.chipLabel}>AVG DELAY PREDICTED</div>
                  <div style={styles.chipValue}>
                    {avgPortDelayHours !== null ? avgPortDelayHours : '--'}{' '}
                    <span style={{ fontSize: '11px', fontWeight: 400 }}>hrs</span>
                  </div>
                </div>
              </div>

              <div style={styles.chip}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2" style={{ marginRight: '8px', flexShrink: 0 }}>
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                </svg>
                <div>
                  <div style={styles.chipLabel}>OVERALL TRUST SCORE</div>
                  <div style={styles.chipValue}>
                    {prediction ? (prediction.trust_score ?? prediction.supplier_trust_score).toFixed(1) : '--'}
                    <span style={{ fontSize: '11px', fontWeight: 400 }}> /100</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Early Warnings */}
        <div style={styles.rightColumn}>
          {/* Early Warnings Card */}
          <div style={styles.subCard}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>Early Warnings</div>
              <span style={prediction?.early_warning_alert ? styles.urgentBadge : styles.clearBadge}>
                {prediction
                  ? prediction.early_warning_alert ? 'Alert' : 'Clear'
                  : 'No prediction'}
              </span>
            </div>
            <div style={styles.warningList}>
                <div style={styles.warningItem}>
                  <div style={{
                    ...styles.alertDot,
                    backgroundColor: prediction?.early_warning_alert ? '#ef4444' : '#64748b',
                  }} />
                  <div>
                    <div style={styles.warningTitle}>
                      {prediction
                        ? prediction.early_warning_alert
                          ? 'Disruption risk requires attention'
                          : 'No disruption warning detected'
                        : 'Run a shipment prediction'}
                    </div>
                    <div style={styles.warningMeta}>
                      {prediction
                        ? `RISK: ${prediction.risk_level.toUpperCase()} · PROBABILITY: ${(prediction.risk_score ?? prediction.disruption_probability_percent).toFixed(1)}%`
                        : 'PREDICTION STATUS: NOT RUN'}
                    </div>
                    <div style={styles.warningDesc}>
                      {prediction
                        ? `Product: ${prediction.product_name} · Supplier trust score: ${(prediction.trust_score ?? prediction.supplier_trust_score).toFixed(1)} / 100.`
                        : 'Submit shipment details above to retrieve the current model assessment.'}
                    </div>
                </div>
              </div>
            </div>

            {/* Hybrid Risk Scoring Rules Breakdown */}
            <div style={styles.rulesBreakdownBox}>
              <div style={styles.rulesHeader}>HYBRID RISK SCORING RULES</div>
              <div style={styles.rulesRow}>
                <span style={styles.rulesRowLabel}>Risk Bands</span>
                <div style={styles.rulesPills}>
                  <span style={{ ...styles.ruleBandPill, ...styles.risklow }}>Low (&lt;35%)</span>
                  <span style={{ ...styles.ruleBandPill, ...styles.riskmedium }}>Medium (35-69%)</span>
                  <span style={{ ...styles.ruleBandPill, ...styles.riskhigh }}>High (&gt;=70%)</span>
                </div>
              </div>
              <div style={styles.rulesDivider} />
              <div style={styles.rulesRow}>
                <span style={styles.rulesRowLabel}>Active Multipliers</span>
                <div style={styles.rulesMultipliers}>
                  <span style={styles.ruleMultiplierItem}>Delay Penalty (+18.5% / day)</span>
                  <span style={styles.ruleMultiplierSep}>|</span>
                  <span style={styles.ruleMultiplierItem}>Sri Lanka Monsoon (+20% in May, Jun, Oct, Nov)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Historical Risk & Trust Trend Dual-Line Chart */}
      <div style={styles.historyCard}>
        <div style={styles.historyHeader}>
          <div>
            <h2 style={styles.historyTitle}>Historical Risk &amp; Trust Trend (Last 12 Evaluations)</h2>
            <p style={styles.historySubtitle}>Chronological comparison of predicted disruption risk versus inverse supplier trust score.</p>
          </div>
          <div style={styles.trendLegendRow}>
            <span style={styles.trendLegendItem}>
              <span style={{ ...styles.trendLegendSwatch, backgroundColor: '#f43f5e' }} />
              <span>Disruption Risk %</span>
            </span>
            <span style={styles.trendLegendItem}>
              <span style={{ ...styles.trendLegendSwatch, backgroundColor: '#10b981' }} />
              <span>Supplier Trust Score</span>
            </span>
          </div>
        </div>

        {trendPoints.length < 2 ? (
          <div style={styles.historyEmptyState}>
            At least 2 risk evaluations are required to plot the historical trend chart.
          </div>
        ) : (
          <div style={styles.trendChartWrapper}>
            {(() => {
              const W = 760;
              const H = 220;
              const padL = 42;
              const padR = 18;
              const padT = 16;
              const padB = 30;
              const plotW = W - padL - padR;
              const plotH = H - padT - padB;
              const count = trendPoints.length;
              const xFor = (i) => padL + (count === 1 ? plotW / 2 : (i / (count - 1)) * plotW);
              const yFor = (val) => padT + ((100 - val) / 100) * plotH;

              const riskPolyline = trendPoints.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.riskPct).toFixed(1)}`).join(' ');
              const trustPolyline = trendPoints.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.trustPct).toFixed(1)}`).join(' ');
              const hovered = hoveredTrendIndex !== null ? trendPoints[hoveredTrendIndex] : null;

              return (
                <>
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    style={{ width: '100%', height: '220px', display: 'block', overflow: 'visible' }}
                    onMouseLeave={() => setHoveredTrendIndex(null)}
                  >
                    {[0, 25, 50, 75, 100].map((tick) => {
                      const y = yFor(tick);
                      return (
                        <g key={tick}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={W - padR}
                            y2={y}
                            stroke="var(--border-subtle)"
                            strokeDasharray={tick === 50 ? '4 4' : '2 4'}
                          />
                          <text
                            x={padL - 8}
                            y={y + 3}
                            textAnchor="end"
                            fill="var(--text-dim)"
                            fontSize="10"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {tick}%
                          </text>
                        </g>
                      );
                    })}

                    <polyline
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={riskPolyline}
                    />
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={trustPolyline}
                    />

                    {hoveredTrendIndex !== null && (
                      <line
                        x1={xFor(hoveredTrendIndex)}
                        y1={padT}
                        x2={xFor(hoveredTrendIndex)}
                        y2={padT + plotH}
                        stroke="rgba(148, 163, 184, 0.35)"
                        strokeDasharray="3 3"
                      />
                    )}

                    {trendPoints.map((p, i) => {
                      const cx = xFor(i);
                      const isHovered = hoveredTrendIndex === i;
                      return (
                        <g key={p.index}>
                          <circle
                            cx={cx}
                            cy={yFor(p.riskPct)}
                            r={isHovered ? 5 : 3.2}
                            fill="#f43f5e"
                            stroke="var(--bg-card)"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={cx}
                            cy={yFor(p.trustPct)}
                            r={isHovered ? 5 : 3.2}
                            fill="#10b981"
                            stroke="var(--bg-card)"
                            strokeWidth="1.5"
                          />
                          <text
                            x={cx}
                            y={H - 8}
                            textAnchor="middle"
                            fill="var(--text-dim)"
                            fontSize="10"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            #{p.index}
                          </text>
                          <rect
                            x={cx - plotW / Math.max(count * 2, 2)}
                            y={padT}
                            width={plotW / Math.max(count, 1)}
                            height={plotH + padB}
                            fill="transparent"
                            style={{ cursor: 'pointer' }}
                            onMouseEnter={() => setHoveredTrendIndex(i)}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {hovered && (
                    <div style={styles.trendTooltipBar}>
                      <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                        Eval #{hovered.index}: {hovered.supplier} ({hovered.product})
                      </span>
                      <span style={{ color: '#f43f5e', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        Risk: {hovered.riskPct.toFixed(1)}%
                      </span>
                      <span style={{ color: '#10b981', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        Trust: {hovered.trustPct.toFixed(1)}%
                      </span>
                      <span style={{ color: 'var(--text-dim)', fontFamily: 'monospace', fontSize: '11px' }}>
                        {hovered.timestamp}
                      </span>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Recent Risk Evaluations Table */}
      <div style={styles.historyCard}>
        <div style={styles.historyHeader}>
          <div>
            <h2 style={styles.historyTitle}>Recent Risk Evaluations</h2>
            <p style={styles.historySubtitle}>Latest 5 supplier &amp; shipment disruption predictions logged in the audit ledger.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={styles.historyCountBadge}>
              {historyLoading ? 'Syncing…' : `Showing ${recentTableItems.length} recent`}
            </span>
            <button
              type="button"
              onClick={openFullHistoryModal}
              style={styles.seeAllBtn}
            >
              <span>See All</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ flexShrink: 0 }}>
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
          </div>
        </div>

        {historyError ? (
          <div role="alert" style={styles.weatherErrorBanner}>{historyError}</div>
        ) : historyLoading && recentTableItems.length === 0 ? (
          <div style={styles.historyEmptyState}>Loading recent risk evaluations…</div>
        ) : recentTableItems.length === 0 ? (
          <div style={styles.historyEmptyState}>No risk evaluations recorded yet. Run a prediction above to populate history.</div>
        ) : (
          <div style={styles.historyTableWrapper}>
            <table style={styles.historyTable}>
              <thead>
                <tr style={styles.historyHeadRow}>
                  <th style={styles.historyTh}>SUPPLIER / PRODUCT</th>
                  <th style={styles.historyTh}>RISK SCORE</th>
                  <th style={styles.historyTh}>TRUST SCORE</th>
                  <th style={styles.historyTh}>RISK LEVEL</th>
                  <th style={{ ...styles.historyTh, textAlign: 'right' }}>TIMESTAMP</th>
                </tr>
              </thead>
              <tbody>
                {recentTableItems.map((item) => {
                  const riskPct = item.risk_score != null
                    ? Number(item.risk_score)
                    : Number(item.disruption_probability ?? 0) * 100;
                  const trustPct = item.trust_score != null
                    ? Number(item.trust_score)
                    : Math.max(0, 100 - riskPct);
                  const level = (item.risk_level || 'low').toLowerCase();
                  const levelColor = getRiskToneColor(level);
                  const supplierLabel = item.supplier_name || item.supplier_id || 'Unknown Supplier';
                  const productLabel = item.product_name || item.vendor_id || 'Unknown Product';

              

  return (
                    <tr key={item.id} style={styles.historyRow}>
                      <td style={styles.historyTd}>
                        <div style={styles.historySupplier}>{supplierLabel}</div>
                        <div style={styles.historyProduct}>{productLabel}</div>
                      </td>
                      <td style={{ ...styles.historyTd, fontWeight: 700, color: levelColor }}>
                        {riskPct.toFixed(1)}%
                      </td>
                      <td style={{ ...styles.historyTd, fontWeight: 600, color: palette.accent }}>
                        {trustPct.toFixed(1)} <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 400 }}>/ 100</span>
                      </td>
                      <td style={styles.historyTd}>
                        <span style={{ ...styles.riskBadge, ...styles[`risk${level}`], display: 'inline-block', padding: '3px 8px' }}>
                          {level.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ ...styles.historyTd, textAlign: 'right', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '11px' }}>
                        {formatEvalTimestamp(item.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Section: Supplier Risk Audit Report Export */}
      <div style={styles.frameworkCard}>
        <div style={styles.frameworkHeader}>
          <div>
            <h2 style={styles.frameworkTitle}>Supplier Risk Profiling Framework</h2>
            <p style={styles.frameworkSubtitle}>Continuous evaluation matrix for key vendor reliability metrics.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {exportStatus && (
              <span style={{ fontSize: '11px', color: exportStatus.includes('failed') ? palette.high : palette.low }}>
                {exportStatus}
              </span>
            )}
            <button
              onClick={handleExportReport}
              disabled={isExporting}
              style={{
                ...styles.exportBtn,
                opacity: isExporting ? 0.7 : 1,
                cursor: isExporting ? 'wait' : 'pointer',
              }}
              title="Download supplier risk audit report (PDF or CSV)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: '6px' }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
              {isExporting ? 'Exporting…' : 'Export Report'}
            </button>
          </div>
        </div>
      </div>

      {/* Weather & Port Risk Telemetry Widget */}
      <div style={styles.weatherCard}>
        <div style={styles.weatherCardHeader}>
          <div>
            <div style={styles.weatherCardTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2" style={{ marginRight: '8px', flexShrink: 0 }}>
                <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z" />
              </svg>
              Shipping Route &amp; Port Weather Risk Telemetry
            </div>
            <div style={styles.weatherCardSubtitle}>
              Real-time risk telemetry for key apparel trade lanes — updates every hour.
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {weatherRisk && (
              <span style={{
                ...styles.weatherOverallBadge,
                ...(weatherRisk.overall_risk_level === 'HIGH'
                  ? styles.weatherBadgeHigh
                  : weatherRisk.overall_risk_level === 'MEDIUM'
                  ? styles.weatherBadgeMedium
                  : styles.weatherBadgeLow),
              }}>
                OVERALL: {weatherRisk.overall_risk_level}
              </span>
            )}
            {weatherLoading && (
              <span style={{ fontSize: '11px', color: '#64748b' }}>Refreshing…</span>
            )}
          </div>
        </div>

        {weatherError && (
          <div role="alert" style={styles.weatherErrorBanner}>{weatherError}</div>
        )}

        {!weatherError && (
          <div style={styles.weatherPortGrid}>
            {weatherLoading && !weatherRisk
              ? [1, 2, 3, 4].map((n) => (
                  <div key={n} style={styles.weatherPortCard}>
                    <div style={styles.weatherPortSkeleton} />
                  </div>
                ))
              : (weatherRisk?.ports ?? []).map((port) => {
                  const isHigh = port.status_badge === 'DISRUPTED';
                  const isWatch = port.status_badge === 'WATCH';
                  const accentColor = isHigh ? '#ef4444' : isWatch ? '#f59e0b' : '#10b981';
                  const toneTextColor = isHigh ? palette.high : isWatch ? palette.medium : palette.low;
              

  return (
                    <div key={port.port_name} style={{
                      ...styles.weatherPortCard,
                      borderTopColor: accentColor,
                    }}>
                      <div style={styles.weatherPortTop}>
                        <div>
                          <div style={styles.weatherPortName}>{port.port_name}</div>
                          <div style={styles.weatherPortCountry}>{port.country}</div>
                        </div>
                        <span style={{
                          ...styles.weatherStatusBadge,
                          background: isHigh ? 'rgba(239,68,68,0.14)' : isWatch ? 'rgba(245,158,11,0.14)' : 'rgba(16,185,129,0.14)',
                          color: toneTextColor,
                          borderColor: `${accentColor}55`,
                        }}>
                          {port.status_badge}
                        </span>
                      </div>

                      <div style={styles.weatherConditionRow}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2">
                          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z" />
                        </svg>
                        <span style={styles.weatherConditionText}>{port.weather_condition}</span>
                      </div>

                      <div style={styles.weatherMetricGrid}>
                        <div style={styles.weatherMetric}>
                          <div style={styles.weatherMetricLabel}>TYPHOON / MONSOON RISK</div>
                          <div style={{ ...styles.weatherMetricValue, color: toneTextColor }}>
                            {port.typhoon_monsoon_risk_score}
                            <span style={{ fontSize: '10px', fontWeight: 400, color: 'var(--text-dim)' }}>&nbsp;/ 100</span>
                          </div>
                        </div>
                        <div style={styles.weatherMetric}>
                          <div style={styles.weatherMetricLabel}>PORT CONGESTION</div>
                          <div style={styles.weatherMetricValue}>{port.port_congestion_level}</div>
                        </div>
                        <div style={styles.weatherMetric}>
                          <div style={styles.weatherMetricLabel}>EST. DELAY</div>
                          <div style={styles.weatherMetricValue}>
                            {port.estimated_delay_hours}
                            <span style={{ fontSize: '10px', fontWeight: 400, color: 'var(--text-dim)' }}>&nbsp;hrs</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
            }
          </div>
        )}

        {weatherRisk && (
          <div style={styles.weatherFooter}>
            Last refreshed: {new Date(weatherRisk.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} UTC
          </div>
        )}
      </div>

      {/* ── Export Format Selection Modal ── */}
      {isExportModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-modal-title"
            style={styles.modalOverlay}
            onClick={(e) => { if (e.target === e.currentTarget) setIsExportModalOpen(false); }}
          >
            <div style={styles.modalPanel}>
              {/* Modal Header */}
              <div style={styles.modalHeader}>
                <div>
                  <div style={styles.modalTitle} id="export-modal-title">
                    Export Supplier Risk Report
                  </div>
                  <div style={styles.modalSubtitle}>
                    Select your preferred export format below
                  </div>
                </div>
                <button
                  aria-label="Close export modal"
                  onClick={() => setIsExportModalOpen(false)}
                  style={styles.modalClose}
                  className="modal-close-btn"
                >
                  ✕
                </button>
              </div>

              {/* Filter by Risk Level */}
              <div style={styles.exportFilterSection}>
                <div style={styles.exportFilterLabel}>Filter by Risk Level</div>
                <div style={styles.exportFilterPills}>
                  {[
                    { key: 'all', label: 'All Risks', activeStyle: styles.exportPillAllActive },
                    { key: 'high', label: 'High Risk', activeStyle: styles.exportPillHighActive },
                    { key: 'medium', label: 'Medium Risk', activeStyle: styles.exportPillMedActive },
                    { key: 'low', label: 'Low Risk', activeStyle: styles.exportPillLowActive },
                  ].map((opt) => {
                    const isActive = exportRiskLevel === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setExportRiskLevel(opt.key)}
                        style={{
                          ...styles.exportFilterPill,
                          ...(isActive ? opt.activeStyle : {}),
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Format Cards */}
              <div style={styles.formatCardGrid}>
                {/* PDF Card */}
                <button
                  id="export-format-pdf"
                  type="button"
                  onClick={() => setExportFormat('pdf')}
                  style={{
                    ...styles.formatCard,
                    ...(exportFormat === 'pdf' ? styles.formatCardActive : {}),
                  }}
                >
                  <div style={styles.formatIcon}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                  </div>
                  <div style={styles.formatLabel}>PDF Format</div>
                  <div style={styles.formatDesc}>
                    Formatted Executive Summary Report with branded header, metric cards, and styled data table.
                  </div>
                  <div style={{
                    ...styles.formatRadioDot,
                    ...(exportFormat === 'pdf' ? styles.formatRadioDotActive : {}),
                  }} />
                </button>

                {/* CSV Card */}
                <button
                  id="export-format-csv"
                  type="button"
                  onClick={() => setExportFormat('csv')}
                  style={{
                    ...styles.formatCard,
                    ...(exportFormat === 'csv' ? styles.formatCardActive : {}),
                  }}
                >
                  <div style={styles.formatIcon}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2">
                      <line x1="18" y1="20" x2="18" y2="10"></line>
                      <line x1="12" y1="20" x2="12" y2="4"></line>
                      <line x1="6" y1="20" x2="6" y2="14"></line>
                    </svg>
                  </div>
                  <div style={styles.formatLabel}>CSV Format</div>
                  <div style={styles.formatDesc}>
                    Raw Data Matrix for Analytics — import into Excel, Google Sheets, or BI tools.
                  </div>
                  <div style={{
                    ...styles.formatRadioDot,
                    ...(exportFormat === 'csv' ? styles.formatRadioDotActive : {}),
                  }} />
                </button>
              </div>

              {/* Selected format info pill */}
              <div style={styles.selectedFormatPill}>
                <span style={styles.selectedFormatPillLabel}>Selected:</span>&nbsp;
                <strong style={styles.selectedFormatPillValue}>
                  {exportFormat === 'pdf' ? 'PDF — Executive Summary' : 'CSV — Raw Data Matrix'}
                </strong>
              </div>

              {/* Actions */}
              <div style={styles.modalActions}>
                <button
                  id="export-cancel-btn"
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  style={styles.modalCancelBtn}
                  className="modal-cancel-btn"
                >
                  Cancel
                </button>
                <button
                  id="export-download-btn"
                  type="button"
                  onClick={handleModalDownload}
                  style={styles.modalDownloadBtn}
                  className="modal-download-btn"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: '6px' }}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Download {exportFormat.toUpperCase()} Report
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Batch PO CSV Evaluator Modal ── */}
      {isBatchModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="batch-modal-title"
            style={styles.modalOverlay}
            onClick={(e) => { if (e.target === e.currentTarget) setIsBatchModalOpen(false); }}
          >
            <div style={styles.batchModalPanel}>
              <div style={styles.modalHeader}>
                <div>
                  <div style={styles.modalTitle} id="batch-modal-title">
                    Batch PO CSV Evaluator
                  </div>
                  <div style={styles.modalSubtitle}>
                    Upload a CSV of purchase order shipments to score and prioritize disruption risks in bulk.
                  </div>
                </div>
                <button
                  aria-label="Close batch evaluator modal"
                  onClick={() => setIsBatchModalOpen(false)}
                  style={styles.modalClose}
                  className="modal-close-btn"
                >
                  ✕
                </button>
              </div>

              <div style={styles.batchControlsRow}>
                <button
                  type="button"
                  onClick={handleBatchTemplateDownload}
                  style={styles.batchTemplateBtn}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                  </svg>
                  <span>Download Sample PO CSV</span>
                </button>

                <label style={styles.batchUploadLabel}>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleBatchFileChange}
                    disabled={batchLoading}
                    style={{ display: 'none' }}
                  />
                  {batchLoading ? (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="spin-active" style={{ flexShrink: 0 }}>
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                      </svg>
                      <span>Evaluating POs...</span>
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="17 8 12 3 7 8"></polyline>
                        <line x1="12" y1="3" x2="12" y2="15"></line>
                      </svg>
                      <span>{batchFileName ? `Upload Another CSV (${batchFileName})` : 'Upload PO Shipments CSV'}</span>
                    </>
                  )}
                </label>
              </div>

              {batchError && (
                <div role="alert" style={styles.predictionError}>{batchError}</div>
              )}

              {batchResult && (
                <div style={styles.batchResultsContainer}>
                  <div style={styles.batchKpiRow}>
                    <div style={styles.batchKpiChip}>
                      <span style={styles.batchKpiLabel}>TOTAL POs</span>
                      <strong style={styles.batchKpiValue}>{batchResult.total_shipments}</strong>
                    </div>
                    <div style={styles.batchKpiChip}>
                      <span style={styles.batchKpiLabel}>HIGH RISK</span>
                      <strong style={{ ...styles.batchKpiValue, color: palette.high }}>{batchResult.high_risk_count}</strong>
                    </div>
                    <div style={styles.batchKpiChip}>
                      <span style={styles.batchKpiLabel}>MEDIUM RISK</span>
                      <strong style={{ ...styles.batchKpiValue, color: palette.medium }}>{batchResult.medium_risk_count}</strong>
                    </div>
                    <div style={styles.batchKpiChip}>
                      <span style={styles.batchKpiLabel}>LOW RISK</span>
                      <strong style={{ ...styles.batchKpiValue, color: palette.low }}>{batchResult.low_risk_count}</strong>
                    </div>
                    <div style={styles.batchKpiChip}>
                      <span style={styles.batchKpiLabel}>AVG RISK SCORE</span>
                      <strong style={{ ...styles.batchKpiValue, color: palette.accent }}>{batchResult.average_risk_score.toFixed(1)}%</strong>
                    </div>
                  </div>

                  <div style={styles.batchTableWrapper}>
                    <table style={styles.historyTable}>
                      <thead>
                        <tr style={{ ...styles.historyHeadRow, position: 'sticky', top: 0, background: isDark ? 'var(--bg-card)' : '#f8fafc', zIndex: 2 }}>
                          <th style={styles.historyTh}>PRODUCT</th>
                          <th style={styles.historyTh}>SUPPLIER</th>
                          <th style={styles.historyTh}>PERIOD</th>
                          <th style={styles.historyTh}>MODE</th>
                          <th style={styles.historyTh}>DELAY</th>
                          <th style={styles.historyTh}>RISK</th>
                          <th style={styles.historyTh}>TRUST</th>
                          <th style={styles.historyTh}>LEVEL</th>
                          <th style={styles.historyTh}>RECOMMENDED MITIGATION</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResult.results.map((row) => {
                          const lvl = (row.risk_level || 'low').toLowerCase();
                          const lvlColor = getRiskToneColor(lvl);
                      

  return (
                            <tr key={row.row_number} style={styles.historyRow}>
                              <td style={{ ...styles.historyTd, fontWeight: 600 }}>{row.product_name}</td>
                              <td style={styles.historyTd}>{row.supplier_name}</td>
                              <td style={styles.historyTd}>{String(row.month).padStart(2, '0')}/{row.year}</td>
                              <td style={styles.historyTd}>{row.shipping_mode}</td>
                              <td style={styles.historyTd}>+{row.expected_delay_days}d</td>
                              <td style={{ ...styles.historyTd, fontWeight: 700, color: lvlColor, fontVariantNumeric: 'tabular-nums' }}>
                                {row.risk_score.toFixed(1)}%
                              </td>
                              <td style={{ ...styles.historyTd, color: palette.accent, fontVariantNumeric: 'tabular-nums' }}>
                                {row.trust_score.toFixed(1)}
                              </td>
                              <td style={styles.historyTd}>
                                <span style={{ ...styles.riskBadge, ...styles[`risk${lvl}`], display: 'inline-block', padding: '2px 7px' }}>
                                  {lvl.toUpperCase()}
                                </span>
                              </td>
                              <td style={{ ...styles.historyTd, fontSize: '11px', color: 'var(--text-muted)', maxWidth: '240px' }}>
                                {row.recommended_action || 'No mitigation required'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* ── Full Risk Evaluations Modal ── */}
      {isFullHistoryModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="full-history-modal-title"
            style={styles.modalOverlay}
            onClick={(e) => { if (e.target === e.currentTarget) setIsFullHistoryModalOpen(false); }}
          >
            <div style={styles.batchModalPanel}>
              <div style={styles.modalHeader}>
                <div>
                  <div style={styles.modalTitle} id="full-history-modal-title">
                    All Risk Evaluations
                  </div>
                  <div style={styles.modalSubtitle}>
                    {fullHistoryLoading
                      ? 'Loading full audit history...'
                      : `Showing ${fullHistoryItems.filter((item) => fullHistoryFilter === 'all' || (item.risk_level || 'low').toLowerCase() === fullHistoryFilter).length} of ${fullHistoryItems.length} recorded evaluations`}
                  </div>
                </div>
                <button
                  aria-label="Close full history modal"
                  onClick={() => setIsFullHistoryModalOpen(false)}
                  style={styles.modalClose}
                  className="modal-close-btn"
                >
                  ✕
                </button>
              </div>

              <div style={styles.fullHistoryFilterBar}>
                {[
                  { key: 'all', label: 'All' },
                  { key: 'high', label: 'High' },
                  { key: 'medium', label: 'Medium' },
                  { key: 'low', label: 'Low' },
                ].map((tab) => {
                  const isActive = fullHistoryFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFullHistoryFilter(tab.key)}
                      style={{
                        ...styles.presetChip,
                        ...(isActive ? styles.presetChipActive : {}),
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {fullHistoryError ? (
                <div role="alert" style={styles.predictionError}>{fullHistoryError}</div>
              ) : fullHistoryLoading ? (
                <div style={styles.fullHistoryLoadingBox}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2.2" className="spin-active" style={{ flexShrink: 0 }}>
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                  </svg>
                  <span>Loading full evaluation history...</span>
                </div>
              ) : (
                <div style={styles.fullHistoryTableWrapper}>
                  <table style={styles.historyTable}>
                    <thead>
                      <tr style={{ ...styles.historyHeadRow, position: 'sticky', top: 0, background: isDark ? 'var(--bg-card)' : '#f8fafc', zIndex: 2 }}>
                        <th style={styles.historyTh}>SUPPLIER / PRODUCT</th>
                        <th style={styles.historyTh}>RISK SCORE</th>
                        <th style={styles.historyTh}>TRUST SCORE</th>
                        <th style={styles.historyTh}>RISK LEVEL</th>
                        <th style={{ ...styles.historyTh, textAlign: 'right' }}>TIMESTAMP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fullHistoryItems
                        .filter((item) => fullHistoryFilter === 'all' || (item.risk_level || 'low').toLowerCase() === fullHistoryFilter)
                        .map((item) => {
                          const riskPct = item.risk_score != null
                            ? Number(item.risk_score)
                            : Number(item.disruption_probability ?? 0) * 100;
                          const trustPct = item.trust_score != null
                            ? Number(item.trust_score)
                            : Math.max(0, 100 - riskPct);
                          const level = (item.risk_level || 'low').toLowerCase();
                          const levelColor = getRiskToneColor(level);
                          const supplierLabel = item.supplier_name || item.supplier_id || 'Unknown Supplier';
                          const productLabel = item.product_name || item.vendor_id || 'Unknown Product';

                          return (
                            <tr key={item.id} style={styles.historyRow}>
                              <td style={styles.historyTd}>
                                <div style={styles.historySupplier}>{supplierLabel}</div>
                                <div style={styles.historyProduct}>{productLabel}</div>
                              </td>
                              <td style={{ ...styles.historyTd, fontWeight: 700, color: levelColor, fontVariantNumeric: 'tabular-nums' }}>
                                {riskPct.toFixed(1)}%
                              </td>
                              <td style={{ ...styles.historyTd, fontWeight: 600, color: palette.accent, fontVariantNumeric: 'tabular-nums' }}>
                                {trustPct.toFixed(1)} <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 400 }}>/ 100</span>
                              </td>
                              <td style={styles.historyTd}>
                                <span style={{ ...styles.riskBadge, ...styles[`risk${level}`], display: 'inline-block', padding: '3px 8px' }}>
                                  {level.toUpperCase()}
                                </span>
                              </td>
                              <td style={{ ...styles.historyTd, textAlign: 'right', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '11px' }}>
                                {formatEvalTimestamp(item.created_at)}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

const THEME_PALETTES = {
  dark: {
    high: '#f87171',
    medium: '#fbbf24',
    low: '#34d399',
    accent: '#38bdf8',
  },
  light: {
    high: '#dc2626',
    medium: '#d97706',
    low: '#059669',
    accent: '#0284c7',
  },
};

function getThemeStyleOverrides(palette) {
  return {
    activeAlertsBadge: {
      background: '#fef2f2',
      borderColor: '#fecaca',
      color: palette.high,
    },
    clearAlertsBadge: {
      background: '#ecfdf5',
      borderColor: '#a7f3d0',
      color: palette.low,
    },
    predictionPanel: {
      boxShadow: '0 4px 20px rgba(15, 23, 42, 0.06)',
    },
    presetsBar: {
      background: '#f8fafc',
    },
    presetChip: {
      background: '#ffffff',
      borderColor: '#e2e8f0',
      color: '#475569',
    },
    presetChipActive: {
      borderColor: '#0284c7',
      background: '#e0f2fe',
      color: '#0369a1',
      fontWeight: 600,
      boxShadow: '0 1px 4px rgba(2, 132, 199, 0.15)',
    },
    predictionError: {
      borderColor: '#fecaca',
      background: '#fef2f2',
      color: '#b91c1c',
    },
    predictionSummaryBanner: {
      background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
      borderTopColor: '#e2e8f0',
      borderRightColor: '#e2e8f0',
      borderBottomColor: '#e2e8f0',
      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
    },
    categoryBadge: {
      background: '#e0f2fe',
      color: '#0369a1',
      border: '1px solid #bae6fd',
    },
    resetBannerBtn: {
      border: '1px solid #cbd5e1',
      background: '#ffffff',
      color: '#334155',
    },
    monsoonAlertBadge: {
      background: '#fef2f2',
      color: '#dc2626',
      border: '1px solid #fecaca',
    },
    calmSeasonBadge: {
      background: '#ecfdf5',
      color: '#059669',
      border: '1px solid #a7f3d0',
    },
    monsoonBadge: {
      background: '#fef2f2',
      color: '#dc2626',
      border: '1px solid #fecaca',
    },
    predictionMetricCard: {
      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
    },
    metricProgressBarTrack: {
      background: 'rgba(15, 23, 42, 0.08)',
    },
    mitigationPanel: {
      border: '1px solid #a7f3d0',
      background: 'linear-gradient(135deg, rgba(236, 253, 245, 0.7) 0%, #f8fafc 100%)',
    },
    mitigationOptionCard: {
      borderColor: '#e2e8f0',
      background: '#ffffff',
    },
    mitigationOptionCardSelected: {
      borderColor: '#059669',
      background: 'rgba(236, 253, 245, 0.95)',
      boxShadow: '0 0 0 2px rgba(5, 150, 105, 0.2)',
    },
    mitigationRadio: {
      borderColor: '#94a3b8',
    },
    mitigationRadioActive: {
      borderColor: '#059669',
      background: '#059669',
      boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.22)',
    },
    bestReductionBadge: {
      background: '#d1fae5',
      color: '#047857',
      border: '1px solid #6ee7b7',
    },
    mitigationParamPill: {
      background: '#f1f5f9',
      border: '1px solid #e2e8f0',
      color: '#334155',
    },
    mitigationEyebrow: {
      color: '#047857',
    },
    mitigationCurrent: {
      color: palette.high,
    },
    mitigationProjected: {
      color: palette.low,
    },
    mitigationDeltaBadge: {
      background: '#d1fae5',
      color: '#047857',
      border: '1px solid #6ee7b7',
    },
    inventoryCtaBtn: {
      border: '1px solid #fca5a5',
      background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
      color: '#b91c1c',
    },
    risklow: {
      background: '#ecfdf5',
      color: '#047857',
    },
    riskmedium: {
      background: '#fffbeb',
      color: '#b45309',
    },
    riskhigh: {
      background: '#fef2f2',
      color: '#dc2626',
    },
    clearBadge: {
      background: '#ecfdf5',
      color: '#047857',
    },
    urgentBadge: {
      background: '#fef2f2',
      color: '#dc2626',
    },
    historyCountBadge: {
      color: '#0369a1',
      background: '#e0f2fe',
      border: '1px solid #bae6fd',
    },
    weatherBadgeHigh: {
      background: '#fef2f2',
      color: '#dc2626',
      borderColor: '#fecaca',
    },
    weatherBadgeMedium: {
      background: '#fffbeb',
      color: '#b45309',
      borderColor: '#fde68a',
    },
    weatherBadgeLow: {
      background: '#ecfdf5',
      color: '#047857',
      borderColor: '#a7f3d0',
    },
    weatherErrorBanner: {
      background: '#fef2f2',
      border: '1px solid #fecaca',
      color: '#b91c1c',
    },
    weatherPortSkeleton: {
      background: 'linear-gradient(90deg, rgba(15,23,42,0.04) 25%, rgba(15,23,42,0.09) 50%, rgba(15,23,42,0.04) 75%)',
      backgroundSize: '200% 100%',
    },
    modalOverlay: {
      background: 'rgba(15, 23, 42, 0.45)',
    },
    modalPanel: {
      boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18), 0 0 0 1px var(--border-subtle)',
    },
    exportFilterPill: {
      background: '#f8fafc',
      borderColor: '#e2e8f0',
      color: '#475569',
    },
    exportPillAllActive: {
      borderColor: '#0284c7',
      background: '#e0f2fe',
      color: '#0369a1',
      fontWeight: 700,
    },
    exportPillHighActive: {
      borderColor: '#e11d48',
      background: '#ffe4e6',
      color: '#be123c',
      fontWeight: 700,
    },
    exportPillMedActive: {
      borderColor: '#d97706',
      background: '#fef3c7',
      color: '#b45309',
      fontWeight: 700,
    },
    exportPillLowActive: {
      borderColor: '#059669',
      background: '#d1fae5',
      color: '#047857',
      fontWeight: 700,
    },
    formatCard: {
      background: '#f8fafc',
      borderColor: '#e2e8f0',
    },
    formatCardActive: {
      background: '#eff6ff',
      borderColor: '#2563eb',
      boxShadow: '0 0 0 3px rgba(37, 99, 235, 0.15)',
    },
    selectedFormatPill: {
      background: '#f8fafc',
      border: '1px solid #e2e8f0',
    },
    selectedFormatPillValue: {
      color: '#2563eb',
    },
    batchTriggerBtn: {
      border: '1px solid #bae6fd',
      background: '#f0f9ff',
      color: '#0369a1',
    },
    batchModalPanel: {
      boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18), 0 0 0 1px var(--border-subtle)',
    },
    batchControlsRow: {
      background: '#f8fafc',
      border: '1px dashed #cbd5e1',
    },
    batchTemplateBtn: {
      border: '1px solid #cbd5e1',
      background: '#ffffff',
    },
    batchKpiChip: {
      background: '#f8fafc',
      border: '1px solid #e2e8f0',
    },
  };
}

function buildThemedStyles(isDark, palette) {
  if (isDark) return baseStyles;
  const overrides = getThemeStyleOverrides(palette);
  const merged = { ...baseStyles };
  for (const [key, patch] of Object.entries(overrides)) {
    merged[key] = { ...baseStyles[key], ...patch };
  }
  return merged;
}

const baseStyles = {
  container: {
    padding: '28px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
    maxWidth: '1600px',
    margin: '0 auto',
    color: 'var(--text-main)',
  },
  headerRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '16px',
  },
  pageTitle: {
    fontSize: '28px',
    fontWeight: 700,
    fontFamily: 'Outfit, sans-serif',
    color: 'var(--text-main)',
    letterSpacing: '-0.02em',
  },
  pageSubtitle: {
    fontSize: '13px',
    color: 'var(--text-muted)',
    marginTop: '4px',
    maxWidth: '750px',
  },
  activeAlertsBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'rgba(239, 68, 68, 0.12)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: '8px',
    padding: '8px 14px',
    color: '#f87171',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.08em',
  },
  redDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    backgroundColor: '#ef4444',
  },
  clearAlertsBadge: {
    background: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    color: '#34d399',
  },
  greenDot: {
    backgroundColor: '#10b981',
  },
  predictionPanel: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '24px',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
  },
  predictionPanelHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    marginBottom: '16px',
    flexWrap: 'wrap',
  },
  predictionTitle: {
    margin: 0,
    fontSize: '17px',
    fontWeight: 700,
    color: 'var(--text-main)',
    fontFamily: 'Outfit, sans-serif',
    letterSpacing: '-0.01em',
  },
  predictionSubtitle: {
    margin: '4px 0 0',
    fontSize: '12px',
    color: 'var(--text-muted)',
  },
  presetsBar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
    marginBottom: '18px',
    padding: '8px 12px',
    background: 'rgba(255, 255, 255, 0.02)',
    borderRadius: '8px',
    border: '1px dashed var(--border-subtle)',
  },
  presetsLabel: {
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.06em',
    color: 'var(--text-dim)',
  },
  presetChip: {
    background: 'var(--bg-card-hover)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'var(--border-subtle)',
    borderRadius: '6px',
    padding: '4px 10px',
    fontSize: '11px',
    color: 'var(--text-muted)',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  presetChipActive: {
    borderColor: '#22d3ee',
    background: 'rgba(6, 182, 212, 0.15)',
    color: '#67e8f9',
    fontWeight: 600,
    boxShadow: '0 1px 4px rgba(6, 182, 212, 0.2)',
  },
  predictionFormContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  formRow1: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
    gap: '12px',
  },
  formRow2: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
    gap: '12px',
  },
  fieldLabel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    color: 'var(--text-muted)',
    fontSize: '11px',
    fontWeight: 600,
  },
  requiredStar: {
    color: '#ef4444',
    marginLeft: '2px',
  },
  fieldInput: {
    width: '100%',
    boxSizing: 'border-box',
    minHeight: '38px',
    padding: '8px 12px',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    background: 'var(--bg-card-hover)',
    color: 'var(--text-main)',
    font: 'inherit',
    fontSize: '12px',
  },
  fieldSelect: {
    width: '100%',
    boxSizing: 'border-box',
    minHeight: '38px',
    padding: '8px 12px',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    background: 'var(--bg-card-hover)',
    color: 'var(--text-main)',
    font: 'inherit',
    fontSize: '12px',
    cursor: 'pointer',
  },
  formActionsRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    marginTop: '6px',
    paddingTop: '12px',
    borderTop: '1px solid var(--border-subtle)',
  },
  formHint: {
    fontSize: '11px',
    color: 'var(--text-dim)',
  },
  predictButton: {
    minHeight: '40px',
    padding: '10px 22px',
    border: '1px solid #0284c7',
    borderRadius: '8px',
    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.02em',
    cursor: 'pointer',
    boxShadow: '0 2px 10px rgba(2, 132, 199, 0.3)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.2s ease',
  },
  spinnerIcon: {
    width: '12px',
    height: '12px',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderTopColor: '#ffffff',
    borderRadius: '50%',
    display: 'inline-block',
    animation: 'spin 0.8s linear infinite',
  },
  predictionError: {
    marginTop: '14px',
    padding: '10px 14px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: '8px',
    background: 'rgba(127, 29, 29, 0.2)',
    color: '#fca5a5',
    fontSize: '12px',
  },
  resultsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    marginTop: '20px',
  },
  predictionSummaryBanner: {
    background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.85) 100%)',
    borderWidth: '1px 1px 1px 4px',
    borderStyle: 'solid',
    borderTopColor: 'var(--border-subtle)',
    borderRightColor: 'var(--border-subtle)',
    borderBottomColor: 'var(--border-subtle)',
    borderRadius: '10px',
    padding: '14px 18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
  },
  summaryBannerLeft: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  summaryProductTitle: {
    fontSize: '15px',
    color: 'var(--text-main)',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  categoryBadge: {
    fontSize: '10px',
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: '4px',
    background: 'rgba(56, 189, 248, 0.15)',
    color: '#38bdf8',
    border: '1px solid rgba(56, 189, 248, 0.3)',
  },
  summarySupplierText: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '6px',
  },
  summarySeparator: {
    color: 'var(--text-dim)',
  },
  summaryBannerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  },
  resetBannerBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '4px 10px',
    borderRadius: '6px',
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-card-hover)',
    color: 'var(--text-muted)',
    fontSize: '11px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  monsoonAlertBadge: {
    fontSize: '10px',
    fontWeight: 700,
    padding: '4px 10px',
    borderRadius: '6px',
    background: 'rgba(239, 68, 68, 0.14)',
    color: '#f87171',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  calmSeasonBadge: {
    fontSize: '10px',
    fontWeight: 700,
    padding: '4px 10px',
    borderRadius: '6px',
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#34d399',
    border: '1px solid rgba(16, 185, 129, 0.35)',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  monsoonBadge: {
    fontSize: '10px',
    fontWeight: 700,
    padding: '4px 8px',
    borderRadius: '6px',
    background: 'rgba(239, 68, 68, 0.15)',
    color: '#fca5a5',
    border: '1px solid rgba(239, 68, 68, 0.3)',
  },
  predictionResults: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px',
  },
  predictionMetricCard: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '6px',
    padding: '16px',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
    background: 'var(--bg-card-subtle)',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)',
  },
  metricCardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '6px',
  },
  predictionMetricLabel: {
    color: 'var(--text-dim)',
    fontSize: '9px',
    fontWeight: 700,
    letterSpacing: '0.06em',
  },
  metricLevelBadge: {
    borderRadius: '4px',
    padding: '2px 7px',
    fontSize: '9px',
    fontWeight: 800,
    letterSpacing: '0.04em',
  },
  inverseFormulaTag: {
    fontSize: '9px',
    fontStyle: 'italic',
    color: 'var(--text-dim)',
  },
  predictionMetricValue: {
    fontSize: '26px',
    fontWeight: 800,
    fontFamily: 'Outfit, sans-serif',
    marginTop: '2px',
  },
  metricProgressBarTrack: {
    width: '100%',
    height: '6px',
    borderRadius: '3px',
    background: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    margin: '4px 0 2px',
  },
  metricProgressBarFill: {
    height: '100%',
    borderRadius: '3px',
    transition: 'width 0.4s ease',
  },
  metricCardFooter: {
    fontSize: '10px',
    color: 'var(--text-muted)',
    lineHeight: 1.4,
  },
  xaiLegendRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
    marginTop: '4px',
    marginBottom: '2px',
  },
  xaiLegendPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '10px',
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--text-muted)',
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '4px',
    padding: '2px 6px',
  },
  xaiLegendDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  transitTimelineRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 0',
  },
  transitCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  transitSubLabel: {
    fontSize: '8px',
    fontWeight: 700,
    color: 'var(--text-dim)',
    letterSpacing: '0.04em',
  },
  transitNum: {
    fontSize: '15px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  transitArrow: {
    fontSize: '12px',
    color: 'var(--text-dim)',
  },
  alertPillIndicator: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  mitigationPanel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    padding: '18px',
    borderRadius: '12px',
    border: '1px solid rgba(16, 185, 129, 0.35)',
    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.75) 100%)',
  },
  mitigationPanelHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
  },
  mitigationPanelSub: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    marginTop: '3px',
  },
  mitigationOptionsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  mitigationOptionCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '12px 14px',
    borderRadius: '10px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'var(--border-subtle)',
    background: 'var(--bg-card-hover)',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  mitigationOptionCardSelected: {
    borderColor: '#10b981',
    background: 'rgba(16, 185, 129, 0.1)',
    boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.18)',
  },
  mitigationOptionTop: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
  },
  mitigationRadio: {
    width: '14px',
    height: '14px',
    borderRadius: '50%',
    borderWidth: '2px',
    borderStyle: 'solid',
    borderColor: 'var(--text-dim)',
    marginTop: '2px',
    flexShrink: 0,
  },
  mitigationRadioActive: {
    borderColor: '#10b981',
    background: '#10b981',
    boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.25)',
  },
  mitigationOptionTitle: {
    fontSize: '13px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  mitigationOptionDesc: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    marginTop: '2px',
  },
  bestReductionBadge: {
    fontSize: '9px',
    fontWeight: 800,
    letterSpacing: '0.05em',
    padding: '2px 6px',
    borderRadius: '4px',
    background: 'rgba(16, 185, 129, 0.18)',
    color: '#34d399',
    border: '1px solid rgba(16, 185, 129, 0.4)',
  },
  mitigationOptionMetrics: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '4px',
  },
  mitigationParamRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
    paddingLeft: '24px',
  },
  mitigationParamPill: {
    fontSize: '10px',
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    padding: '2px 7px',
    borderRadius: '4px',
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    color: 'var(--text-muted)',
  },
  mitigationEyebrow: {
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.07em',
    color: '#34d399',
  },
  mitigationActionText: {
    fontSize: '13px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  mitigationComparisonRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    fontSize: '12px',
    fontVariantNumeric: 'tabular-nums',
  },
  mitigationCurrent: {
    color: '#f87171',
  },
  mitigationProjected: {
    color: '#34d399',
  },
  mitigationDeltaBadge: {
    fontSize: '10px',
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: '5px',
    background: 'rgba(16, 185, 129, 0.16)',
    color: '#34d399',
    border: '1px solid rgba(16, 185, 129, 0.35)',
  },
  mitigationApplyBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    borderRadius: '8px',
    border: '1px solid rgba(16, 185, 129, 0.5)',
    background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 2px 10px rgba(5, 150, 105, 0.3)',
    transition: 'all 0.2s ease',
  },
  inventoryCtaBtn: {
    marginTop: '10px',
    width: '100%',
    padding: '8px 12px',
    borderRadius: '8px',
    border: '1px solid rgba(239, 68, 68, 0.45)',
    background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(185, 28, 28, 0.28) 100%)',
    color: '#fecaca',
    fontSize: '11px',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    transition: 'all 0.2s ease',
  },
  riskBadge: {
    borderRadius: '6px',
    padding: '5px 9px',
    fontSize: '10px',
    fontWeight: 700,
  },
  risklow: {
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#34d399',
  },
  riskmedium: {
    background: 'rgba(245, 158, 11, 0.14)',
    color: '#fbbf24',
  },
  riskhigh: {
    background: 'rgba(239, 68, 68, 0.14)',
    color: '#f87171',
  },
  clearBadge: {
    borderRadius: '6px',
    padding: '3px 8px',
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#34d399',
    fontSize: '10px',
    fontWeight: 700,
    textTransform: 'uppercase',
  },
  topGrid: {
    display: 'grid',
    gridTemplateColumns: '1.45fr 1fr',
    gap: '20px',
    alignItems: 'stretch',
  },
  radarCard: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
    overflow: 'hidden',
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '16px',
  },
  cardTitle: {
    fontSize: '15px',
    fontWeight: 600,
    color: 'var(--text-main)',
    display: 'flex',
    alignItems: 'center',
  },
  pillGroup: {
    display: 'flex',
    gap: '6px',
    background: 'var(--bg-main)',
    padding: '3px',
    borderRadius: '8px',
    border: '1px solid var(--border-subtle)',
  },
  pillBtn: {
    border: 'none',
    padding: '5px 12px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  radarViewport: {
    height: '380px',
    background: 'radial-gradient(circle at center, var(--bg-card-hover) 0%, var(--bg-main) 100%)',
    borderRadius: '12px',
    position: 'relative',
    overflow: 'hidden',
    border: '1px solid var(--border-subtle)',
  },
  radarRings: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  ring: {
    position: 'absolute',
    borderRadius: '50%',
    border: '1px dashed rgba(56, 189, 248, 0.35)',
  },
  crosshairH: {
    position: 'absolute',
    width: '100%',
    height: '1px',
    background: 'rgba(56, 189, 248, 0.25)',
  },
  crosshairV: {
    position: 'absolute',
    height: '100%',
    width: '1px',
    background: 'rgba(56, 189, 248, 0.25)',
  },
  sweepLine: {
    position: 'absolute',
    width: '50%',
    height: '2px',
    background: 'linear-gradient(90deg, transparent 0%, #38bdf8 100%)',
    boxShadow: '0 0 15px #38bdf8',
    top: '50%',
    left: '50%',
  },
  nodePoint: {
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    cursor: 'pointer',
    zIndex: 10,
  },
  nodeDot: {
    width: '12px',
    height: '12px',
    borderRadius: '50%',
    border: '2px solid var(--bg-card)',
  },
  nodeLabel: {
    marginTop: '4px',
    fontSize: '10px',
    fontWeight: 600,
    color: 'var(--text-main)',
    background: 'var(--bg-card-subtle)',
    padding: '2px 6px',
    borderRadius: '4px',
    border: '1px solid var(--border-subtle)',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)',
    whiteSpace: 'nowrap',
  },
  bottomChips: {
    position: 'absolute',
    bottom: '12px',
    left: '12px',
    right: '12px',
    display: 'flex',
    gap: '10px',
    zIndex: 20,
  },
  chip: {
    flex: 1,
    background: 'var(--bg-card-subtle)',
    backdropFilter: 'blur(8px)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    padding: '8px 12px',
    display: 'flex',
    alignItems: 'center',
  },
  chipLabel: {
    fontSize: '9px',
    fontWeight: 700,
    letterSpacing: '0.06em',
    color: 'var(--text-muted)',
  },
  chipValue: {
    fontSize: '18px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  rightColumn: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    height: '100%',
  },
  subCard: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '20px',
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  urgentBadge: {
    background: 'rgba(239, 68, 68, 0.15)',
    color: '#f87171',
    borderRadius: '6px',
    padding: '3px 8px',
    fontSize: '10px',
    fontWeight: 700,
    textTransform: 'uppercase',
  },
  warningList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  warningItem: {
    display: 'flex',
    gap: '10px',
    padding: '10px',
    background: 'var(--bg-card-hover)',
    borderRadius: '8px',
    border: '1px solid var(--border-subtle)',
  },
  alertDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    marginTop: '5px',
    flexShrink: 0,
  },
  warningTitle: {
    fontSize: '12px',
    fontWeight: 600,
    color: 'var(--text-main)',
  },
  warningMeta: {
    fontSize: '10px',
    fontFamily: 'monospace',
    color: 'var(--text-dim)',
    margin: '2px 0 4px',
  },
  warningDesc: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    lineHeight: 1.4,
  },
  rulesBreakdownBox: {
    marginTop: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
    padding: '14px',
  },
  rulesHeader: {
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.07em',
    color: 'var(--text-dim)',
  },
  rulesRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  rulesRowLabel: {
    fontSize: '11px',
    fontWeight: 600,
    color: 'var(--text-muted)',
  },
  rulesPills: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px',
  },
  ruleBandPill: {
    borderRadius: '5px',
    padding: '3px 8px',
    fontSize: '10px',
    fontWeight: 700,
  },
  rulesDivider: {
    height: '1px',
    background: 'var(--border-subtle)',
  },
  rulesMultipliers: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '6px',
    fontSize: '11px',
    color: 'var(--text-main)',
  },
  ruleMultiplierItem: {
    fontWeight: 500,
  },
  ruleMultiplierSep: {
    color: 'var(--text-dim)',
  },
  historyCard: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '24px',
  },
  historyHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    flexWrap: 'wrap',
    marginBottom: '16px',
  },
  historyTitle: {
    fontSize: '16px',
    fontWeight: 700,
    fontFamily: 'Outfit, sans-serif',
    color: 'var(--text-main)',
  },
  historySubtitle: {
    fontSize: '12px',
    color: 'var(--text-muted)',
    marginTop: '3px',
  },
  historyCountBadge: {
    fontSize: '11px',
    fontWeight: 600,
    color: '#38bdf8',
    background: 'rgba(56, 189, 248, 0.1)',
    border: '1px solid rgba(56, 189, 248, 0.25)',
    borderRadius: '6px',
    padding: '4px 10px',
  },
  seeAllBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '5px 11px',
    borderRadius: '6px',
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-card-hover)',
    color: 'var(--text-main)',
    fontSize: '11px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  fullHistoryFilterBar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  },
  fullHistoryLoadingBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    padding: '32px',
    fontSize: '12px',
    color: 'var(--text-muted)',
    background: 'var(--bg-card-hover)',
    borderRadius: '10px',
    border: '1px solid var(--border-subtle)',
  },
  fullHistoryTableWrapper: {
    overflowY: 'auto',
    overflowX: 'auto',
    maxHeight: '65vh',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
  },
  historyTableWrapper: {
    width: '100%',
    overflowX: 'auto',
  },
  historyTable: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  historyHeadRow: {
    borderBottom: '1px solid var(--border-subtle)',
  },
  historyTh: {
    textAlign: 'left',
    padding: '10px 12px',
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.07em',
    color: 'var(--text-dim)',
  },
  historyRow: {
    borderBottom: '1px solid var(--border-subtle)',
  },
  historyTd: {
    padding: '11px 12px',
    fontSize: '12px',
    color: 'var(--text-main)',
    verticalAlign: 'middle',
  },
  historySupplier: {
    fontWeight: 600,
    color: 'var(--text-main)',
    fontSize: '12px',
  },
  historyProduct: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    marginTop: '2px',
  },
  historyEmptyState: {
    padding: '20px',
    textAlign: 'center',
    fontSize: '12px',
    color: 'var(--text-muted)',
    background: 'var(--bg-card-hover)',
    borderRadius: '10px',
    border: '1px solid var(--border-subtle)',
  },
  trendLegendRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    flexWrap: 'wrap',
  },
  trendLegendItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '11px',
    fontWeight: 600,
    color: 'var(--text-muted)',
  },
  trendLegendSwatch: {
    width: '10px',
    height: '3px',
    borderRadius: '2px',
  },
  trendChartWrapper: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  trendTooltipBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    padding: '8px 12px',
    borderRadius: '8px',
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    fontSize: '12px',
  },
  frameworkCard: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '24px',
  },
  frameworkHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '16px',
    flexWrap: 'wrap',
  },
  frameworkTitle: {
    fontSize: '18px',
    fontWeight: 700,
    fontFamily: 'Outfit, sans-serif',
    color: 'var(--text-main)',
  },
  frameworkSubtitle: {
    fontSize: '12px',
    color: 'var(--text-muted)',
    marginTop: '3px',
  },
  exportBtn: {
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    color: 'var(--text-main)',
    padding: '8px 16px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    transition: 'background 0.2s',
  },

  // ── Weather & Port Risk Telemetry Widget ───────────────────────────────────
  weatherCard: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '16px',
    padding: '24px',
  },
  weatherCardHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '16px',
    flexWrap: 'wrap',
    paddingBottom: '16px',
    borderBottom: '1px solid var(--border-subtle)',
    marginBottom: '20px',
  },
  weatherCardTitle: {
    fontSize: '16px',
    fontWeight: 700,
    fontFamily: 'Outfit, sans-serif',
    color: 'var(--text-main)',
    display: 'flex',
    alignItems: 'center',
  },
  weatherCardSubtitle: {
    fontSize: '12px',
    color: 'var(--text-muted)',
    marginTop: '4px',
  },
  weatherOverallBadge: {
    borderRadius: '6px',
    padding: '5px 10px',
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.06em',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'transparent',
  },
  weatherBadgeHigh: {
    background: 'rgba(239, 68, 68, 0.14)',
    color: '#f87171',
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  weatherBadgeMedium: {
    background: 'rgba(245, 158, 11, 0.14)',
    color: '#fbbf24',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  weatherBadgeLow: {
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#34d399',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  weatherErrorBanner: {
    padding: '10px 14px',
    background: 'rgba(127, 29, 29, 0.2)',
    border: '1px solid rgba(248, 113, 113, 0.3)',
    borderRadius: '8px',
    color: '#fca5a5',
    fontSize: '12px',
    marginBottom: '16px',
  },
  weatherPortGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px',
  },
  weatherPortCard: {
    background: 'var(--bg-card-hover)',
    borderWidth: '3px 1px 1px 1px',
    borderStyle: 'solid',
    borderTopColor: '#38bdf8',
    borderRightColor: 'var(--border-subtle)',
    borderBottomColor: 'var(--border-subtle)',
    borderLeftColor: 'var(--border-subtle)',
    borderRadius: '10px',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  weatherPortSkeleton: {
    height: '120px',
    borderRadius: '6px',
    background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.04) 75%)',
    backgroundSize: '200% 100%',
    animation: 'shimmer 1.4s infinite',
  },
  weatherPortTop: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '8px',
  },
  weatherPortName: {
    fontSize: '13px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  weatherPortCountry: {
    fontSize: '10px',
    color: 'var(--text-dim)',
    marginTop: '2px',
  },
  weatherStatusBadge: {
    borderRadius: '5px',
    padding: '3px 7px',
    fontSize: '9px',
    fontWeight: 800,
    letterSpacing: '0.06em',
    border: '1px solid transparent',
    flexShrink: 0,
  },
  weatherConditionRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '6px',
    padding: '6px 8px',
  },
  weatherConditionText: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    fontStyle: 'italic',
  },
  weatherMetricGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '6px',
  },
  weatherMetric: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    padding: '8px 6px',
    background: 'var(--bg-card)',
    borderRadius: '6px',
    textAlign: 'center',
  },
  weatherMetricLabel: {
    fontSize: '8px',
    fontWeight: 700,
    letterSpacing: '0.04em',
    color: 'var(--text-dim)',
    textTransform: 'uppercase',
  },
  weatherMetricValue: {
    fontSize: '16px',
    fontWeight: 700,
    color: 'var(--text-main)',
  },
  weatherFooter: {
    marginTop: '14px',
    fontSize: '10px',
    color: 'var(--text-dim)',
    textAlign: 'right',
  },

  // ── Export Modal ─────────────────────────────────────────────────────
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100vw',
    height: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99999,
    background: 'rgba(5, 8, 15, 0.8)',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
  },
  modalPanel: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '20px',
    padding: '28px',
    width: '100%',
    maxWidth: '560px',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25), 0 0 0 1px var(--border-subtle)',
    animation: 'fadeInScale 0.2s ease',
  },
  modalHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: '22px',
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: 800,
    fontFamily: 'Outfit, sans-serif',
    color: 'var(--text-main)',
    letterSpacing: '-0.01em',
  },
  modalSubtitle: {
    fontSize: '12px',
    color: 'var(--text-muted)',
    marginTop: '4px',
  },
  modalClose: {
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    color: 'var(--text-muted)',
    cursor: 'pointer',
    fontSize: '14px',
    padding: '4px 8px',
    lineHeight: 1,
    transition: 'all 0.15s ease',
  },
  exportFilterSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    marginBottom: '16px',
  },
  exportFilterLabel: {
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '0.04em',
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
  },
  exportFilterPills: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '8px',
  },
  exportFilterPill: {
    padding: '7px 8px',
    borderRadius: '8px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'var(--border-subtle)',
    background: 'var(--bg-card-hover)',
    color: 'var(--text-muted)',
    fontSize: '11px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    textAlign: 'center',
  },
  exportPillAllActive: {
    borderColor: '#38bdf8',
    background: 'rgba(56, 189, 248, 0.14)',
    color: '#38bdf8',
    fontWeight: 700,
  },
  exportPillHighActive: {
    borderColor: '#f43f5e',
    background: 'rgba(244, 63, 94, 0.15)',
    color: '#fb7185',
    fontWeight: 700,
  },
  exportPillMedActive: {
    borderColor: '#f59e0b',
    background: 'rgba(245, 158, 11, 0.15)',
    color: '#fbbf24',
    fontWeight: 700,
  },
  exportPillLowActive: {
    borderColor: '#10b981',
    background: 'rgba(16, 185, 129, 0.15)',
    color: '#34d399',
    fontWeight: 700,
  },
  formatCardGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '14px',
    marginBottom: '18px',
  },
  formatCard: {
    background: 'var(--bg-card-hover)',
    borderWidth: '1.5px',
    borderStyle: 'solid',
    borderColor: 'var(--border-subtle)',
    borderRadius: '14px',
    padding: '18px 16px',
    cursor: 'pointer',
    textAlign: 'left',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    transition: 'border-color 0.2s, background 0.2s, transform 0.15s, box-shadow 0.2s',
    position: 'relative',
  },
  formatCardActive: {
    background: 'rgba(59, 130, 246, 0.12)',
    borderColor: '#3b82f6',
    boxShadow: '0 0 0 3px rgba(59, 130, 246, 0.2)',
    transform: 'translateY(-1px)',
  },
  formatIcon: {
    display: 'flex',
    alignItems: 'center',
    marginBottom: '6px',
  },
  formatLabel: {
    fontSize: '14px',
    fontWeight: 700,
    color: 'var(--text-main)',
    fontFamily: 'Outfit, sans-serif',
  },
  formatDesc: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    lineHeight: 1.5,
  },
  formatRadioDot: {
    position: 'absolute',
    top: '14px',
    right: '14px',
    width: '14px',
    height: '14px',
    borderRadius: '50%',
    borderWidth: '2px',
    borderStyle: 'solid',
    borderColor: 'var(--text-dim)',
    background: 'transparent',
    transition: 'border-color 0.2s, background 0.2s',
  },
  formatRadioDotActive: {
    borderColor: '#3b82f6',
    background: '#3b82f6',
    boxShadow: '0 0 0 3px rgba(59, 130, 246, 0.25)',
  },
  selectedFormatPill: {
    display: 'flex',
    alignItems: 'center',
    background: 'var(--bg-card-subtle)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '8px',
    padding: '8px 14px',
    marginBottom: '20px',
    fontSize: '12px',
    color: 'var(--text-main)',
  },
  selectedFormatPillLabel: {
    fontWeight: 600,
    color: 'var(--text-muted)',
  },
  selectedFormatPillValue: {
    color: '#3b82f6',
    fontWeight: 700,
  },
  modalActions: {
    display: 'flex',
    gap: '10px',
    justifyContent: 'flex-end',
  },
  modalCancelBtn: {
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
    color: 'var(--text-main)',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 600,
    padding: '10px 20px',
    transition: 'all 0.15s ease',
  },
  modalDownloadBtn: {
    background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
    border: 'none',
    borderRadius: '10px',
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 700,
    padding: '10px 22px',
    display: 'flex',
    alignItems: 'center',
    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
    transition: 'opacity 0.15s, transform 0.15s, filter 0.15s',
  },
  batchTriggerBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    padding: '6px 12px',
    borderRadius: '8px',
    border: '1px solid rgba(56, 189, 248, 0.35)',
    background: 'rgba(56, 189, 248, 0.1)',
    color: '#38bdf8',
    fontSize: '11px',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  batchModalPanel: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '20px',
    padding: '28px',
    width: '94vw',
    maxWidth: '1080px',
    maxHeight: '88vh',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    overflow: 'hidden',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35), 0 0 0 1px var(--border-subtle)',
    animation: 'fadeInScale 0.2s ease',
  },
  batchControlsRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    padding: '14px',
    borderRadius: '12px',
    background: 'var(--bg-card-hover)',
    border: '1px dashed var(--border-subtle)',
  },
  batchTemplateBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 14px',
    borderRadius: '8px',
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-card)',
    color: 'var(--text-main)',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  batchUploadLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 16px',
    borderRadius: '8px',
    border: '1px solid #0284c7',
    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
  },
  batchResultsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    minHeight: 0,
    overflow: 'hidden',
  },
  batchKpiRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
    gap: '10px',
  },
  batchKpiChip: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    padding: '10px 12px',
    borderRadius: '10px',
    background: 'var(--bg-card-hover)',
    border: '1px solid var(--border-subtle)',
  },
  batchKpiLabel: {
    fontSize: '9px',
    fontWeight: 700,
    letterSpacing: '0.07em',
    color: 'var(--text-dim)',
  },
  batchKpiValue: {
    fontSize: '18px',
    fontWeight: 800,
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--text-main)',
  },
  batchTableWrapper: {
    overflowY: 'auto',
    overflowX: 'auto',
    maxHeight: '42vh',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
  },
};
