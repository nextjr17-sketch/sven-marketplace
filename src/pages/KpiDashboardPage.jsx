import { useEffect, useState } from 'react';
import { kpiDoc, saveKpiValue, onSnapshot } from '../lib/firestore';
import { KPI_LIST, DECISION_RULES } from '../lib/templates';
import { useToast } from '../lib/toast';
import Icon from '../components/Icon';

export default function KpiDashboardPage() {
  const [kpiData, setKpiData] = useState({});
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    const unsub = onSnapshot(kpiDoc(), (snap) => {
      if (snap.exists()) setKpiData(snap.data());
      else setKpiData({});
      setLoading(false);
    });
    return unsub;
  }, []);

  const handleSave = async (key, value) => {
    try { await saveKpiValue(key, value); }
    catch (e) { toast('Error'); }
  };

  if (loading) return <div className="loading"><div className="spinner" /> Loading...</div>;

  return (
    <>
      <div className="page-header">
        <p className="page-eyebrow"><Icon name="target" size={12} /> 07 · KPI dashboard</p>
        <h1 className="page-title">KPI dashboard & decision rules</h1>
        <p className="page-subtitle">ตัวชี้วัดและกฎการตัดสินใจสำหรับทีม Marketplace</p>
      </div>

      <div className="section-header">
        <h3>Key performance indicators</h3>
      </div>

      <div className="kpi-grid">
        {KPI_LIST.map(k => (
          <div key={k.key} className="kpi-card">
            <p className="kpi-label">{k.label}</p>
            <p className="kpi-target">Target: {k.target}</p>
            <DebouncedInput
              className="kpi-input"
              initialValue={kpiData[k.key] || ''}
              onBlur={(v) => handleSave(k.key, v)}
              placeholder="—"
            />
          </div>
        ))}
      </div>

      <div className="section-header" style={{ marginTop: 32 }}>
        <h3>Decision rules</h3>
      </div>
      <div className="rules-list">
        {DECISION_RULES.map((d, i) => (
          <div key={i} className="rule-row">
            <div className="rule-trigger">{d.trigger}</div>
            <div className="rule-action">{d.action}</div>
            <div className="rule-priority">
              <span className={`priority-tag priority-${d.priority}`}>{d.priority}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function DebouncedInput({ initialValue, onBlur, ...props }) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => { setValue(initialValue); }, [initialValue]);
  return (
    <input {...props} type="text" value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => { if (String(value) !== String(initialValue)) onBlur(value); }} />
  );
}
