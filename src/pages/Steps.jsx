import { useState, useEffect } from 'react';
import { Footprints, Flame, MapPin, Smartphone, RefreshCw, ShieldCheck, Plus, TrendingUp } from 'lucide-react';
import {
  getGoals, getProfile, getStepsLog, getStepsForDate, saveStepsForDate,
  getTodayStr, estimateStepCalories, estimateStepDistanceKm
} from '../data/storage';
import {
  isNativeAndroid, getStepSensorStatus, requestStepPermissionAndStart, startStepListening
} from '../data/stepCounter';
import { useToast } from '../components/Toast';
import { resolveEffectiveTheme } from '../data/theme';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend
} from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export default function Steps() {
  const [steps, setSteps] = useState(0);
  const [goals, setGoals] = useState(getGoals());
  const [profile, setProfile] = useState(getProfile());
  const [sensorInfo, setSensorInfo] = useState({ native: false, sensorAvailable: false, permissionGranted: false, sensorType: 'checking' });
  const [manualInput, setManualInput] = useState('');
  const [stepsLog, setStepsLog] = useState({});
  const [effectiveTheme, setEffectiveTheme] = useState(resolveEffectiveTheme);
  const toast = useToast();

  const today = getTodayStr();

  const refreshLog = () => {
    setStepsLog(getStepsLog());
    setSteps(getStepsForDate(today));
  };

  useEffect(() => {
    const onTheme = () => setEffectiveTheme(resolveEffectiveTheme());
    window.addEventListener('ck-theme-change', onTheme);
    setGoals(getGoals());
    setProfile(getProfile());
    refreshLog();

    let stopListening = () => {};
    (async () => {
      const status = await getStepSensorStatus();
      setSensorInfo(status);
      setSteps(status.steps || getStepsForDate(today));
      setStepsLog(getStepsLog());

      if (status.native && status.permissionGranted) {
        stopListening = await startStepListening((liveSteps) => {
          setSteps(liveSteps);
          setStepsLog(getStepsLog());
        });
      }
    })();

    return () => {
      window.removeEventListener('ck-theme-change', onTheme);
      stopListening();
    };
  }, [today]);

  const handleEnableSensor = async () => {
    const res = await requestStepPermissionAndStart();
    const status = await getStepSensorStatus();
    setSensorInfo(status);
    if (res.granted) {
      setSteps(status.steps);
      setStepsLog(getStepsLog());
      toast('Android step sensor activated! 👟', 'success');
    } else {
      toast('Activity recognition permission is required for automatic step tracking.', 'error');
    }
  };

  const handleSync = async () => {
    const status = await getStepSensorStatus();
    setSensorInfo(status);
    setSteps(status.steps);
    setStepsLog(getStepsLog());
    toast(status.native ? `Synced ${status.steps.toLocaleString()} steps from sensor` : 'Updated step log', 'info');
  };

  const handleSetManual = (newSteps) => {
    const val = Math.max(0, Math.round(Number(newSteps) || 0));
    saveStepsForDate(today, val, sensorInfo.native ? 'sensor+manual' : 'manual');
    refreshLog();
    setManualInput('');
    toast(`Today's steps set to ${val.toLocaleString()}`, 'success');
  };

  const stepGoal = goals.steps || 8000;
  const pct = Math.min(100, Math.round((steps / stepGoal) * 100));
  const burned = estimateStepCalories(steps, profile.weight);
  const distanceKm = estimateStepDistanceKm(steps, profile.height);

  // SVG Ring
  const r = 74;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (pct / 100) * circ;

  // 7-day chart
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().split('T')[0];
    return {
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      steps: key === today ? steps : (stepsLog[key]?.steps || 0),
    };
  });

  const isLight = effectiveTheme === 'light';
  const chartData = {
    labels: last7.map(d => d.label),
    datasets: [{
      label: 'Steps',
      data: last7.map(d => d.steps),
      backgroundColor: last7.map(d => d.steps >= stepGoal
        ? (isLight ? '#237A4D' : '#79D8A0')
        : (isLight ? '#9CC4AA' : '#2F4236')),
      borderRadius: 6,
      borderSkipped: false,
    }],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: isLight ? '#FFFFFF' : '#1D2922',
        titleColor: isLight ? '#203028' : '#EDF4EF',
        bodyColor: isLight ? '#53645B' : '#ADBCB2',
        borderColor: isLight ? '#DCE5DD' : '#34463A',
        borderWidth: 1,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: isLight ? '#62736A' : '#ADBCB2', font: { size: 11 } } },
      y: { grid: { color: isLight ? '#DCE5DD' : '#34463A' }, ticks: { color: isLight ? '#62736A' : '#ADBCB2', font: { size: 11 } } },
    },
  };

  return (
    <div className="page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Steps & Activity</h1>
          <p className="page-subtitle">Automatic Android hardware pedometer & daily calorie burn</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={handleSync}>
          <RefreshCw size={14} /> Sync Sensor
        </button>
      </div>

      {/* Sensor Banner */}
      <div className="card" style={{
        marginBottom: 20,
        borderColor: 'var(--border-subtle)',
        background: 'var(--accent-green-dim)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Smartphone size={20} color="var(--accent-green)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                {!isNativeAndroid()
                  ? 'Web Preview Mode'
                  : sensorInfo.permissionGranted
                    ? (sensorInfo.sensorAvailable ? 'Hardware Step Sensor Active' : 'No Hardware Pedometer Found')
                    : 'Step Sensor Permission Needed'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {!isNativeAndroid()
                  ? 'Install the Android APK on your phone to count steps automatically using hardware sensors.'
                  : sensorInfo.permissionGranted
                    ? `Tracking via Android ${sensorInfo.sensorType === 'step_counter' ? 'TYPE_STEP_COUNTER (low-power)' : sensorInfo.sensorType} sensor.`
                    : 'Allow Physical Activity permission so Kcals can count your steps seamlessly.'}
              </div>
            </div>
          </div>

          {isNativeAndroid() && !sensorInfo.permissionGranted && (
            <button className="btn btn-kerala btn-sm" onClick={handleEnableSensor}>
              <ShieldCheck size={14} /> Enable Step Sensor
            </button>
          )}
        </div>
      </div>

      {/* Main Ring + Stats */}
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card-header" style={{ width: '100%' }}>
            <span className="card-title">Today's Steps</span>
            <Footprints size={18} color="var(--accent-kerala)" />
          </div>
          <div style={{ position: 'relative', width: 176, height: 176, margin: '8px 0 16px' }}>
            <svg width="176" height="176" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="88" cy="88" r={r} fill="none" stroke="var(--bg-600)" strokeWidth="14" />
              <circle
                cx="88" cy="88" r={r} fill="none"
                stroke={pct >= 100 ? 'var(--accent-kerala)' : 'var(--accent-blue)'}
                strokeWidth="14" strokeLinecap="round"
                strokeDasharray={circ} strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.6s ease' }}
              />
            </svg>
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', textAlign: 'center'
            }}>
              <div style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.1 }}>{steps.toLocaleString()}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>/ {stepGoal.toLocaleString()} goal</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-kerala)', marginTop: 2 }}>{pct}%</div>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <span className="card-title">Activity Breakdown</span>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="summary-pill">
              <Flame size={18} color="var(--accent-saffron)" style={{ margin: '0 auto 6px' }} />
              <div className="summary-pill-val" style={{ color: 'var(--accent-saffron)' }}>{burned}</div>
              <div className="summary-pill-label">kcal Burned</div>
            </div>
            <div className="summary-pill">
              <MapPin size={18} color="var(--accent-blue)" style={{ margin: '0 auto 6px' }} />
              <div className="summary-pill-val" style={{ color: 'var(--accent-blue)' }}>{distanceKm}</div>
              <div className="summary-pill-label">km Walked</div>
            </div>
          </div>

          {/* Quick Add / Manual override */}
          <div style={{ paddingTop: 8, borderTop: '1px solid var(--glass-border)' }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
              Manual / Quick Add Steps
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              {[500, 1000, 2500].map(inc => (
                <button key={inc} className="btn btn-secondary btn-sm" onClick={() => handleSetManual(steps + inc)}>
                  <Plus size={12} /> {inc.toLocaleString()}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="number"
                min="0"
                className="form-input"
                style={{ minWidth: 0, flex: 1 }}
                placeholder="Set total steps..."
                value={manualInput}
                onChange={e => setManualInput(e.target.value)}
              />
              <button className="btn btn-primary btn-sm" onClick={() => manualInput !== '' && handleSetManual(manualInput)}>
                Set
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Step History */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">7-Day Step Trend</span>
          <TrendingUp size={18} color="var(--accent-kerala)" />
        </div>
        <div className="chart-container">
          <Bar data={chartData} options={chartOptions} />
        </div>
      </div>
    </div>
  );
}
