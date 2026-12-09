import React, { useEffect, useState } from 'react';
import {
  getInventoryProducts,
  getInventorySummary,
  getPurchaseOrders,
} from '../../services/inventoryService';

const formatNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString() : '—';
};

export default function DashboardView({ onNavigate }) {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    Promise.all([
      getInventorySummary(),
      getInventoryProducts(),
      getPurchaseOrders(),
    ])
      .then(([summaryData, productData, orderData]) => {
        if (!active) return;
        setSummary(summaryData);
        setProducts(Array.isArray(productData) ? productData : []);
        setPurchaseOrders(Array.isArray(orderData) ? orderData : []);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.message || 'Unable to load inventory dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const criticalProducts = products
    .filter((product) =>
      product.disruption_probability >= 0.7
      || product.current_inventory < (product.forecasted_demand || 0) * 0.35
    )
    .slice(0, 6);

  const kpis = [
    {
      label: 'Materials Monitored',
      value: summary?.total_materials_monitored ?? '—',
      detail: 'Catalog inventory items',
      color: '#60a5fa',
    },
    {
      label: 'Critical Items',
      value: summary?.critical_shortages_count ?? '—',
      detail: 'Shortage or critical risk',
      color: '#f87171',
    },
    {
      label: 'Reorders Required',
      value: summary?.reorder_required_count ?? '—',
      detail: 'Items below reorder policy',
      color: '#fbbf24',
    },
    {
      label: 'Purchase Orders',
      value: purchaseOrders.length,
      detail: 'Recorded replenishment orders',
      color: '#34d399',
    },
  ];

  const categories = [
    ['Fabrics', (product) => product.product_id?.startsWith('FAB')],
    ['Dyes', (product) => product.product_id?.startsWith('DYE')],
    ['Trims', (product) => product.product_id?.startsWith('TRM')],
    ['Yarns', (product) => product.product_id?.startsWith('YRN')],
  ];

  return (
    <div style={styles.container} className="animate-fade-in">
      <div style={styles.header}>
        <div>
          <div style={styles.eyebrow}>
            <span style={styles.liveDot} />
            INVENTORY OPERATIONS
          </div>
          <h1 style={styles.title}>Inventory Overview</h1>
          <p style={styles.subtitle}>
            Monitor stock levels, disruption risk, reorder requirements, and replenishment activity.
          </p>
        </div>
        <button onClick={() => onNavigate('inventory')} style={styles.primaryButton}>
          Open Inventory Module
          <span style={{ marginLeft: '8px' }}>→</span>
        </button>
      </div>

      {error && <div style={styles.error}>{error}</div>}

      <div style={styles.kpiGrid}>
        {kpis.map((kpi) => (
          <div key={kpi.label} style={styles.kpiCard}>
            <div style={styles.kpiLabel}>{kpi.label}</div>
            <div style={{ ...styles.kpiValue, color: kpi.color }}>
              {loading ? '...' : kpi.value}
            </div>
            <div style={styles.kpiDetail}>{kpi.detail}</div>
          </div>
        ))}
      </div>

      <div style={styles.mainGrid}>
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div>
              <h2 style={styles.cardTitle}>Items Requiring Attention</h2>
              <p style={styles.cardSubtitle}>High disruption risk or low stock coverage</p>
            </div>
            <button onClick={() => onNavigate('inventory')} style={styles.secondaryButton}>
              View All
            </button>
          </div>

          {loading ? (
            <div style={styles.empty}>Loading inventory items...</div>
          ) : criticalProducts.length === 0 ? (
            <div style={styles.empty}>No critical inventory items found.</div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>SKU</th>
                    <th style={styles.th}>Material</th>
                    <th style={styles.thRight}>Stock</th>
                    <th style={styles.thRight}>Demand</th>
                    <th style={styles.thRight}>Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {criticalProducts.map((product) => (
                    <tr key={product.product_id}>
                      <td style={styles.td}>
                        <strong style={styles.sku}>{product.product_id}</strong>
                      </td>
                      <td style={styles.td}>{product.product_name || '—'}</td>
                      <td style={styles.tdRight}>
                        {formatNumber(product.current_inventory)} {product.unit || ''}
                      </td>
                      <td style={styles.tdRight}>
                        {formatNumber(product.forecasted_demand)}
                      </td>
                      <td style={styles.tdRight}>
                        <span
                          style={{
                            ...styles.riskBadge,
                            color: product.disruption_probability >= 0.7 ? '#f87171' : '#fbbf24',
                            borderColor: product.disruption_probability >= 0.7
                              ? 'rgba(248,113,113,.35)'
                              : 'rgba(251,191,36,.35)',
                          }}
                        >
                          {Math.round((product.disruption_probability || 0) * 100)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside style={styles.sideColumn}>
          <section style={styles.card}>
            <h2 style={styles.cardTitle}>Inventory Actions</h2>
            <p style={styles.cardSubtitle}>Common inventory operations</p>
            <div style={styles.actionList}>
              <button onClick={() => onNavigate('inventory')} style={styles.actionButton}>
                <span style={styles.actionIcon}>＋</span>
                <span>
                  <strong>Add or Update Material</strong>
                  <small>Manage the inventory catalog</small>
                </span>
              </button>
              <button onClick={() => onNavigate('inventory')} style={styles.actionButton}>
                <span style={styles.actionIcon}>↻</span>
                <span>
                  <strong>Run Replenishment Policy</strong>
                  <small>Calculate safety stock and reorder quantity</small>
                </span>
              </button>
              <button onClick={() => onNavigate('inventory')} style={styles.actionButton}>
                <span style={styles.actionIcon}>▤</span>
                <span>
                  <strong>Review Purchase Orders</strong>
                  <small>Track replenishment activity</small>
                </span>
              </button>
            </div>
          </section>

          <section style={styles.card}>
            <h2 style={styles.cardTitle}>Material Categories</h2>
            <div style={styles.categoryGrid}>
              {categories.map(([label, matches]) => {
                const count = products.filter(matches).length;
                return (
                  <div key={label} style={styles.categoryItem}>
                    <strong style={styles.categoryValue}>{count}</strong>
                    <span style={styles.categoryLabel}>{label}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

const styles = {
  container: {
    maxWidth: '1500px',
    margin: '0 auto',
    padding: '28px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '20px',
  },
  eyebrow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#60a5fa',
    fontSize: '10px',
    fontWeight: 800,
    letterSpacing: '0.12em',
  },
  liveDot: {
    width: '7px',
    height: '7px',
    borderRadius: '50%',
    background: '#34d399',
  },
  title: {
    margin: '7px 0 4px',
    color: '#fff',
    fontSize: '28px',
  },
  subtitle: {
    margin: 0,
    color: '#94a3b8',
    fontSize: '13px',
  },
  primaryButton: {
    border: 'none',
    borderRadius: '9px',
    background: '#2563eb',
    color: '#fff',
    padding: '11px 16px',
    fontSize: '12px',
    fontWeight: 800,
    cursor: 'pointer',
  },
  error: {
    border: '1px solid rgba(248,113,113,.35)',
    borderRadius: '10px',
    background: 'rgba(248,113,113,.1)',
    color: '#fecaca',
    padding: '12px',
    fontSize: '12px',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: '14px',
  },
  kpiCard: {
    background: '#0d1322',
    border: '1px solid rgba(255,255,255,.08)',
    borderRadius: '12px',
    padding: '18px',
  },
  kpiLabel: {
    color: '#94a3b8',
    fontSize: '10px',
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  kpiValue: {
    marginTop: '8px',
    fontSize: '28px',
    lineHeight: 1,
    fontWeight: 900,
  },
  kpiDetail: {
    marginTop: '8px',
    color: '#64748b',
    fontSize: '11px',
  },
  mainGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.55fr) minmax(280px, .75fr)',
    gap: '16px',
  },
  sideColumn: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  card: {
    background: '#0d1322',
    border: '1px solid rgba(255,255,255,.08)',
    borderRadius: '12px',
    padding: '18px',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
  },
  cardTitle: {
    margin: 0,
    color: '#f8fafc',
    fontSize: '15px',
  },
  cardSubtitle: {
    margin: '4px 0 0',
    color: '#64748b',
    fontSize: '11px',
  },
  secondaryButton: {
    border: '1px solid rgba(96,165,250,.35)',
    borderRadius: '7px',
    background: 'rgba(37,99,235,.12)',
    color: '#93c5fd',
    padding: '7px 10px',
    cursor: 'pointer',
    fontSize: '11px',
    fontWeight: 700,
  },
  tableWrap: {
    marginTop: '14px',
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  th: {
    padding: '9px 10px',
    textAlign: 'left',
    color: '#64748b',
    fontSize: '10px',
    textTransform: 'uppercase',
    borderBottom: '1px solid rgba(255,255,255,.07)',
  },
  thRight: {
    padding: '9px 10px',
    textAlign: 'right',
    color: '#64748b',
    fontSize: '10px',
    textTransform: 'uppercase',
    borderBottom: '1px solid rgba(255,255,255,.07)',
  },
  td: {
    padding: '11px 10px',
    color: '#cbd5e1',
    fontSize: '12px',
    borderBottom: '1px solid rgba(255,255,255,.04)',
  },
  tdRight: {
    padding: '11px 10px',
    color: '#cbd5e1',
    textAlign: 'right',
    fontSize: '12px',
    borderBottom: '1px solid rgba(255,255,255,.04)',
  },
  sku: {
    color: '#60a5fa',
  },
  riskBadge: {
    display: 'inline-block',
    minWidth: '42px',
    textAlign: 'center',
    border: '1px solid',
    borderRadius: '20px',
    padding: '3px 7px',
    fontSize: '10px',
    fontWeight: 800,
  },
  empty: {
    marginTop: '14px',
    borderRadius: '8px',
    background: 'rgba(255,255,255,.025)',
    color: '#64748b',
    padding: '22px',
    textAlign: 'center',
    fontSize: '12px',
  },
  actionList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    marginTop: '14px',
  },
  actionButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    border: '1px solid rgba(255,255,255,.07)',
    borderRadius: '9px',
    background: 'rgba(255,255,255,.025)',
    color: '#e2e8f0',
    padding: '10px',
    textAlign: 'left',
    cursor: 'pointer',
  },
  actionIcon: {
    width: '32px',
    height: '32px',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '8px',
    background: 'rgba(37,99,235,.18)',
    color: '#93c5fd',
    fontSize: '16px',
  },
  categoryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '8px',
    marginTop: '14px',
  },
  categoryItem: {
    border: '1px solid rgba(255,255,255,.06)',
    borderRadius: '9px',
    background: 'rgba(255,255,255,.025)',
    padding: '12px',
  },
  categoryValue: {
    display: 'block',
    color: '#f8fafc',
    fontSize: '18px',
  },
  categoryLabel: {
    color: '#64748b',
    fontSize: '10px',
  },
};
