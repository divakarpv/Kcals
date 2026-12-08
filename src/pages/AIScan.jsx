import { useState, useRef, useEffect } from 'react';
import {
  Brain, Upload, Camera as CameraIcon, Plus, AlertCircle, CheckCircle,
  Loader, ShieldAlert, Search, Edit3, Trash2, ArrowLeft
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { analyzeImageWithGemini, fileToBase64, checkAiServerStatus } from '../data/api';
import { addFoodEntry, getTodayStr } from '../data/storage';
import { useToast } from '../components/Toast';
import FoodThumbnail from '../components/FoodThumbnail';

const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'];

function parseEditableNumber(val, roundInt = false) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  if (Number.isNaN(n)) return null;
  return roundInt ? Math.round(n) : Math.round(n * 10) / 10;
}

export default function AIScan({
  embedded = false,
  initialMeal = 'lunch',
  initialDate = null,
  onMealChange,
  onLogged,
  onSwitchToSearch,
  onSwitchToManual,
  onDone,
}) {
  const [image, setImage] = useState(null);
  const [nativeImage, setNativeImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [editableFoods, setEditableFoods] = useState([]);
  const [aiNotes, setAiNotes] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [meal, setMeal] = useState(initialMeal);
  const [targetDate, setTargetDate] = useState(initialDate || getTodayStr());
  const [drag, setDrag] = useState(false);
  const [aiStatus, setAiStatus] = useState({
    checked: false,
    reachable: true,
    aiConfigured: true,
    photoScanConfigured: true,
    photoScanPolicyEnabled: true,
    photoScanDisabledReason: null,
  });
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const toast = useToast();

  useEffect(() => {
    setMeal(initialMeal);
  }, [initialMeal]);

  useEffect(() => {
    if (initialDate) setTargetDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    checkAiServerStatus().then((st) => setAiStatus({ checked: true, ...st }));
  }, []);

  const handleMealSelect = (nextMeal) => {
    setMeal(nextMeal);
    onMealChange?.(nextMeal);
  };

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }
    setImage(file);
    setNativeImage(null);
    setEditableFoods([]);
    setAiNotes('');
    setHasAnalyzed(false);
    setError('');
    setPreview(URL.createObjectURL(file));
  };

  const handleNativeCapture = async (source) => {
    setError('');
    if (!Capacitor.isNativePlatform()) {
      if (source === 'camera') cameraRef.current?.click();
      else fileRef.current?.click();
      return;
    }
    try {
      const photo = await Camera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      });
      if (!photo?.base64String) return;
      const format = photo.format || 'jpeg';
      const mimeType = `image/${format === 'jpg' ? 'jpeg' : format}`;
      setImage(null);
      setNativeImage({ base64: photo.base64String, mimeType });
      setPreview(`data:${mimeType};base64,${photo.base64String}`);
      setEditableFoods([]);
      setAiNotes('');
      setHasAnalyzed(false);
    } catch (e) {
      const msg = String(e?.message || '');
      if (!msg.toLowerCase().includes('cancel')) {
        setError('Camera permission denied or unavailable. You can upload from Gallery, Search foods, or Enter manually.');
      }
    }
  };

  const analyze = async () => {
    if ((!image && !nativeImage) || loading) return;
    if (!aiStatus.photoScanConfigured) {
      setError(aiStatus.photoScanDisabledReason || 'Photo Scan is disabled right now. Use Search, Barcode, or Manual Entry instead.');
      return;
    }
    if (!consentAccepted) {
      setError('Confirm the photo-sharing notice below before analyzing your image.');
      return;
    }
    setLoading(true);
    setError('');
    setEditableFoods([]);
    setHasAnalyzed(false);
    try {
      const { base64, mimeType } = nativeImage || (await fileToBase64(image));
      const data = await analyzeImageWithGemini(base64, mimeType, consentAccepted);
      setEditableFoods(data.foods || []);
      setAiNotes(data.notes || '');
      setHasAnalyzed(true);
    } catch (e) {
      setError(e.message || 'AI photo scan failed. Use Search or Manual Entry instead.');
    } finally {
      setLoading(false);
    }
  };

  const updateAiField = (idx, field, value) => {
    setEditableFoods((list) =>
      list.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const removeAiItem = (idx) => {
    setEditableFoods((list) => list.filter((_, i) => i !== idx));
  };

  const saveFoods = (foodsToSave) => {
    if (saving || !foodsToSave.length) return;
    setSaving(true);
    try {
      let addedCount = 0;
      foodsToSave.forEach((f) => {
        const qty = Math.max(1, Number(f.quantity) || 100);
        const entryPayload = {
          foodId: f.id || `ai_${Date.now()}`,
          name: (f.name || 'Meal photo item').trim(),
          calories: parseEditableNumber(f.calories, true),
          protein: parseEditableNumber(f.protein),
          carbs: parseEditableNumber(f.carbs),
          fat: parseEditableNumber(f.fat),
          fiber: parseEditableNumber(f.fiber),
          quantity: qty,
          servingSize: qty,
          portionLabel: `${qty}${f.unit || 'g'} (Photo estimate)`,
          mealType: meal,
          source: 'ai',
          sourceLabel: 'Photo AI Estimate',
          isEstimate: true,
          unit: f.unit || 'g',
          region: 'AI Detected',
          category: 'AI Scan',
        };
        const { entry } = addFoodEntry(entryPayload, targetDate);
        onLogged?.(entry);
        addedCount += 1;
      });
      toast(`Added ${addedCount} photo estimate item(s) to ${meal}`, 'success');
      setEditableFoods([]);
      setHasAnalyzed(false);
      setImage(null);
      setNativeImage(null);
      setPreview(null);
    } finally {
      setSaving(false);
    }
  };

  const reviewTotals = editableFoods.reduce(
    (acc, f) => {
      acc.calories += Number(f.calories) || 0;
      acc.protein += Number(f.protein) || 0;
      acc.carbs += Number(f.carbs) || 0;
      acc.fat += Number(f.fat) || 0;
      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const mealLabel = meal.charAt(0).toUpperCase() + meal.slice(1);

  return (
    <div className={embedded ? '' : 'page'}>
      {!embedded && (
        <div className="page-header">
          <div>
            <h1 className="page-title">Photo AI Scan</h1>
            <p className="page-subtitle">Estimate meal items from a photo, then review & edit before saving</p>
          </div>
          {onDone && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onDone(targetDate)}>
              <ArrowLeft size={15} aria-hidden="true" /> Back to Diary
            </button>
          )}
        </div>
      )}

      {/* Pre-upload Privacy / External AI Disclosure */}
      <div
        className="card card-sm"
        style={{
          marginBottom: 14,
          background: 'rgba(165, 180, 252, 0.08)',
          borderColor: 'rgba(165, 180, 252, 0.28)',
        }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13 }}>
          <ShieldAlert size={18} color="var(--accent-purple)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>External AI notice:</strong>{' '}
            <span style={{ color: 'var(--text-secondary)' }}>
              When you tap <strong>Analyze Photo</strong>, the selected image is sent via our server proxy to Google Gemini AI to estimate foods and calories. Your private API key stays on the server, and all photo results are labeled as estimates for you to review before saving.
            </span>
          </div>
        </div>
      </div>

      {/* Proxy / Public Policy Unavailable Fallback Banner */}
      {aiStatus.checked && (!aiStatus.reachable || !aiStatus.photoScanConfigured) && (
        <div
          className="card card-sm"
          style={{
            marginBottom: 14,
            background: 'rgba(255, 157, 61, 0.1)',
            borderColor: 'rgba(255, 157, 61, 0.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
              <strong>
                {!aiStatus.photoScanPolicyEnabled
                  ? 'Photo Scan is disabled on public deployment.'
                  : 'Photo AI server is not configured right now.'}
              </strong>{' '}
              <span style={{ color: 'var(--text-secondary)' }}>
                {aiStatus.photoScanDisabledReason || 'Set server-side GEMINI_API_KEY in .env.local, or log right now with Search or Manual Entry.'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {onSwitchToSearch && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onSwitchToSearch({ meal, date: targetDate })}>
                  <Search size={14} aria-hidden="true" /> Search Foods
                </button>
              )}
              {onSwitchToManual && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchToManual({ meal, date: targetDate })}>
                  <Edit3 size={14} aria-hidden="true" /> Manual Entry
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid-2">
        {/* Upload / Capture Column */}
        <div>
          <div
            className={`ai-upload-zone ${drag ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]); }}
            onClick={() => handleNativeCapture('gallery')}
            role="button"
            tabIndex={0}
            aria-label="Choose or drop a food photo to scan"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleNativeCapture('gallery');
              }
            }}
          >
            {preview ? (
              <img
                src={preview}
                alt="Selected meal preview"
                style={{ width: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 'var(--radius-md)' }}
              />
            ) : (
              <>
                <div className="ai-icon-wrap" aria-hidden="true">
                  <CameraIcon size={26} color="var(--accent-green)" />
                </div>
                <div className="ai-upload-title">Choose a meal photo</div>
                <div className="ai-upload-sub">Take a photo or choose from gallery (JPG, PNG, WEBP)</div>
              </>
            )}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => handleNativeCapture('gallery')}>
              <Upload size={16} aria-hidden="true" /> Gallery
            </button>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => handleNativeCapture('camera')}>
              <CameraIcon size={16} aria-hidden="true" /> Camera
            </button>
          </div>

          {!embedded && (
            <div className="grid-2" style={{ gap: 10, marginTop: 12 }}>
              <div className="form-group">
                <label htmlFor="ai-meal-select" className="form-label">Meal</label>
                <select
                  id="ai-meal-select"
                  className="form-select"
                  value={meal}
                  onChange={(e) => handleMealSelect(e.target.value)}
                >
                  {MEALS.map((m) => (
                    <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="ai-date-input" className="form-label">Date</label>
                <input
                  id="ai-date-input"
                  type="date"
                  className="form-input"
                  max={getTodayStr()}
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>
            </div>
          )}

          {preview && (
            <>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  style={{ width: 16, height: 16, marginTop: 2, accentColor: 'var(--accent-green)' }}
                />
                <span>
                  I understand this meal photo (max 4 MB) will be sent to Google Gemini via our server proxy to estimate nutrition.
                </span>
              </label>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: 10 }}
                onClick={analyze}
                disabled={loading || !consentAccepted || (aiStatus.checked && !aiStatus.photoScanConfigured)}
              >
                {loading
                  ? <><Loader size={16} className="spin" aria-hidden="true" /> Analyzing photo...</>
                  : <><Brain size={16} aria-hidden="true" /> Analyze Photo (External AI)</>}
              </button>
            </>
          )}

          {error && (
            <div
              role="alert"
              style={{
                marginTop: 12,
                padding: '12px 14px',
                background: 'rgba(248,113,113,0.12)',
                border: '1px solid rgba(248,113,113,0.35)',
                borderRadius: 'var(--radius-md)',
                fontSize: 13,
                color: '#fca5a5',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>{error}</span>
              </div>
              {(onSwitchToSearch || onSwitchToManual) && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  {onSwitchToSearch && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onSwitchToSearch({ meal, date: targetDate })}>
                      <Search size={14} aria-hidden="true" /> Search Database
                    </button>
                  )}
                  {onSwitchToManual && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchToManual({ meal, date: targetDate })}>
                      <Edit3 size={14} aria-hidden="true" /> Manual Entry
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Review & Edit Result Column */}
        <div>
          {loading && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '44px 20px', gap: 14 }}>
              <div className="spinner" />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700 }}>Analyzing meal photo...</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                  Identifying dishes and estimating portions
                </div>
              </div>
            </div>
          )}

          {!loading && !hasAnalyzed && (
            <div className="card" style={{ height: '100%', minHeight: 260 }}>
              <div className="empty-state">
                <div className="empty-icon" aria-hidden="true">🍽️</div>
                <div className="empty-title">Review Before Saving</div>
                <div className="empty-sub">
                  Photo predictions are estimates. After analysis, you can edit item names, gram weights, and macros before saving to {mealLabel}.
                </div>
                {(onSwitchToSearch || onSwitchToManual) && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {onSwitchToSearch && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchToSearch({ meal, date: targetDate })}>
                        <Search size={14} aria-hidden="true" /> Use Search Instead
                      </button>
                    )}
                    {onSwitchToManual && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSwitchToManual({ meal, date: targetDate })}>
                        <Edit3 size={14} aria-hidden="true" /> Enter Manually
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {hasAnalyzed && !loading && (
            <div className="ai-result-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-green)', fontWeight: 700 }}>
                  <CheckCircle size={18} aria-hidden="true" /> Review AI Estimate
                </div>
                <span className="badge badge-estimate">Photo AI Estimate</span>
              </div>

              {aiNotes && (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                  {aiNotes}
                </p>
              )}

              {editableFoods.length === 0 ? (
                <div className="empty-state" style={{ padding: 24 }}>
                  <div className="empty-title">No items left to save</div>
                  <div className="empty-sub">Re-analyze the photo or add items via Search / Manual Entry.</div>
                </div>
              ) : (
                <>
                  <div style={{ padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', marginBottom: 12, fontSize: 13, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <span>Total: <strong style={{ color: 'var(--accent-saffron)' }}>{Math.round(reviewTotals.calories)} kcal</strong></span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      P: {Math.round(reviewTotals.protein)}g · C: {Math.round(reviewTotals.carbs)}g · F: {Math.round(reviewTotals.fat)}g
                    </span>
                  </div>

                  <div className="ai-food-list">
                    {editableFoods.map((food, i) => (
                      <div key={food.id || i} className="ai-food-item">
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <FoodThumbnail food={{ ...food, source: 'ai' }} imageSrc={preview} size={44} />
                          <input
                            className="form-input"
                            value={food.name}
                            aria-label={`Detected food ${i + 1} name`}
                            onChange={(e) => updateAiField(i, 'name', e.target.value)}
                            style={{ flex: 1, minHeight: 38 }}
                          />
                          <button
                            type="button"
                            className="meal-item-delete"
                            onClick={() => removeAiItem(i)}
                            aria-label={`Remove ${food.name}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Qty ({food.unit || 'g'})</span>
                            <input
                              type="number"
                              min="1"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.quantity ?? ''}
                              onChange={(e) => updateAiField(i, 'quantity', e.target.value)}
                            />
                          </label>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Calories (kcal)</span>
                            <input
                              type="number"
                              min="0"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.calories ?? ''}
                              onChange={(e) => updateAiField(i, 'calories', e.target.value)}
                            />
                          </label>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Protein (g)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              placeholder="Unknown"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.protein ?? ''}
                              onChange={(e) => updateAiField(i, 'protein', e.target.value)}
                            />
                          </label>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Carbs (g)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              placeholder="Unknown"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.carbs ?? ''}
                              onChange={(e) => updateAiField(i, 'carbs', e.target.value)}
                            />
                          </label>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Fat (g)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              placeholder="Unknown"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.fat ?? ''}
                              onChange={(e) => updateAiField(i, 'fat', e.target.value)}
                            />
                          </label>
                          <label className="form-group">
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Fiber (g)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              placeholder="Unknown"
                              className="form-input"
                              style={{ minHeight: 36, padding: '6px 8px' }}
                              value={food.fiber ?? ''}
                              onChange={(e) => updateAiField(i, 'fiber', e.target.value)}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%', marginTop: 14 }}
                    onClick={() => saveFoods(editableFoods)}
                    disabled={saving}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Add to {mealLabel} · {Math.round(reviewTotals.calories)} kcal
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
