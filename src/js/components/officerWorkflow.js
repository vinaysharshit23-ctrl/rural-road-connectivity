/**
 * Officer Workflow Component
 * A 4-step guided form for Gram Panchayat officers to submit their village
 * and instantly receive a scored connectivity proposal ready for PMGSY/RDPR submission.
 *
 * Steps:
 *   1. Village Identity  — name, taluk, district, population, crop
 *   2. Road Problem      — road type, isolation months, length, travel times
 *   3. Access Gaps       — health centre, school, bus service
 *   4. Results           — MAI, CAS, ROI, priority tier, print report
 */

import { calculateVillageMetrics } from '../engine/indexCalculator.js';
import { saveSubmission, renderStatusBadge } from './reviewQueue.js';

const CROP_OPTIONS = [
  'Paddy (Rice)', 'Red Gram (Tur Dal)', 'Cotton', 'Sugarcane',
  'Groundnut', 'Maize', 'Ragi (Finger Millet)', 'Jowar (Sorghum)',
  'Tomato', 'Onion', 'Banana', 'Mango', 'Pomegranate',
  'Coffee', 'Arecanut', 'Coconut', 'Vanilla', 'Pepper',
  'Sunflower', 'Soybean', 'Turmeric', 'Other'
];

const AVG_CROP_PRICES = {
  'Paddy (Rice)': 22000, 'Red Gram (Tur Dal)': 95000, 'Cotton': 65000,
  'Sugarcane': 3200, 'Groundnut': 55000, 'Maize': 18000,
  'Ragi (Finger Millet)': 25000, 'Jowar (Sorghum)': 20000,
  'Tomato': 28000, 'Onion': 20000, 'Banana': 22000, 'Mango': 55000,
  'Pomegranate': 85000, 'Coffee': 180000, 'Arecanut': 420000,
  'Coconut': 18000, 'Vanilla': 4500000, 'Pepper': 320000,
  'Sunflower': 55000, 'Soybean': 42000, 'Turmeric': 90000, 'Other': 30000
};

let currentStep = 1;
let formData = {};
let resultVillage = null;
let _onVillageAdded = null;
let _submissionCode = null;

export function setupOfficerWorkflow(onVillageAdded) {
  _onVillageAdded = onVillageAdded;
  renderStep(1);
  bindStepNavigation();
}

/* ── Step renderer ───────────────────────────────────────── */
function renderStep(step) {
  currentStep = step;
  const container = document.getElementById('officerWorkflowContainer');
  if (!container) return;

  updateStepIndicator(step);

  if (step === 1) container.innerHTML = renderStep1();
  else if (step === 2) container.innerHTML = renderStep2();
  else if (step === 3) container.innerHTML = renderStep3();
  else if (step === 4) container.innerHTML = renderStep4();

  bindStepNavigation();

  // Auto-fill crop price when crop changes
  const cropSelect = document.getElementById('owf-crop');
  const priceInput = document.getElementById('owf-price');
  if (cropSelect && priceInput) {
    cropSelect.addEventListener('change', () => {
      const price = AVG_CROP_PRICES[cropSelect.value];
      if (price) priceInput.value = price;
    });
  }
}

/* ── Step 1: Village Identity ────────────────────────────── */
function renderStep1() {
  return `
    <div class="owf-step-body">
      <div class="owf-step-title">Step 1 of 4 — Village Details</div>
      <p class="owf-step-desc">Enter the basic details of your village from your panchayat register.</p>

      <div class="owf-form-grid">
        <div class="owf-field owf-field--full">
          <label class="owf-label">Village / Habitation Name *</label>
          <input class="owf-input" id="owf-name" type="text" placeholder="e.g. Hunasavalli Thanda" value="${formData.name || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">Taluk *</label>
          <input class="owf-input" id="owf-taluk" type="text" placeholder="e.g. Shikaripura" value="${formData.taluk || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">District *</label>
          <input class="owf-input" id="owf-district" type="text" placeholder="e.g. Shivamogga" value="${formData.district || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">Total Population *</label>
          <input class="owf-input" id="owf-population" type="number" min="50" placeholder="e.g. 3200" value="${formData.population || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">Primary Crop *</label>
          <select class="owf-input" id="owf-crop">
            ${CROP_OPTIONS.map(c => `<option value="${c}" ${formData.crop === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="owf-field">
          <label class="owf-label">Annual Crop Yield (Tons) *</label>
          <input class="owf-input" id="owf-yield" type="number" min="1" placeholder="e.g. 1800" value="${formData.yield || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">Average Market Price (₹/Ton) *</label>
          <input class="owf-input" id="owf-price" type="number" min="1000" placeholder="Auto-filled from crop" value="${formData.price || (AVG_CROP_PRICES[formData.crop || CROP_OPTIONS[0]] || '')}" required />
          <span class="owf-hint">Auto-filled from Agmarknet averages. Adjust if you know the local price.</span>
        </div>
        <div class="owf-field">
          <label class="owf-label">Nearest APMC Market</label>
          <input class="owf-input" id="owf-market" type="text" placeholder="e.g. Shivamogga APMC" value="${formData.market || ''}" />
        </div>
      </div>

      <div class="owf-nav-row">
        <span></span>
        <button class="owf-btn owf-btn--primary" id="owf-next-1">Next: Road Problem →</button>
      </div>
    </div>`;
}

/* ── Step 2: Road Problem ─────────────────────────────────── */
function renderStep2() {
  return `
    <div class="owf-step-body">
      <div class="owf-step-title">Step 2 of 4 — Road Problem</div>
      <p class="owf-step-desc">Describe the current road situation and what a new road would change.</p>

      <div class="owf-form-grid">
        <div class="owf-field owf-field--full">
          <label class="owf-label">Current Road Condition *</label>
          <select class="owf-input" id="owf-roadtype">
            <option value="SEVERELY_BAD" ${(formData.roadtype||'SEVERELY_BAD')==='SEVERELY_BAD'?'selected':''}>🔴 Severely Bad — Mud/Black Cotton Soil Track, Impassable Monsoon</option>
            <option value="BAD"           ${formData.roadtype==='BAD'?'selected':''}>🟠 Bad — Broken Gravel / Unpaved, Difficult but Passable</option>
            <option value="NONE"          ${formData.roadtype==='NONE'?'selected':''}>⛔ No Road — Completely Unconnected</option>
          </select>
        </div>
        <div class="owf-field">
          <label class="owf-label">Months Cut Off Per Year (Monsoon) *</label>
          <div style="display:flex;align-items:center;gap:.75rem;margin-top:.35rem;">
            <input type="range" id="owf-isolation" min="0" max="6" step="0.5" value="${formData.isolationMonths ?? 2.5}" style="flex:1;" />
            <span id="owf-isolation-display" style="font-family:var(--font-mono);font-weight:700;font-size:1rem;min-width:4rem;color:var(--coral);">${formData.isolationMonths ?? 2.5} months</span>
          </div>
          <span class="owf-hint">How many months per year is your village cut off or barely accessible?</span>
        </div>
        <div class="owf-field">
          <label class="owf-label">Road Length Needed to Paved Road (km) *</label>
          <input class="owf-input" id="owf-roadlength" type="number" min="0.5" step="0.1" placeholder="e.g. 4.5" value="${formData.roadLength || ''}" required />
        </div>
        <div class="owf-field">
          <label class="owf-label">Terrain Type</label>
          <select class="owf-input" id="owf-terrain">
            <option value="Plains"               ${(formData.terrain||'Plains')==='Plains'?'selected':''}>Plains / Flat</option>
            <option value="Hilly / Mountainous"  ${formData.terrain==='Hilly / Mountainous'?'selected':''}>Hilly / Mountainous</option>
            <option value="Riverine / Floodplain"${formData.terrain==='Riverine / Floodplain'?'selected':''}>Riverine / Flood-prone</option>
          </select>
        </div>
        <div class="owf-field">
          <label class="owf-label">Current Travel Time to Market (minutes) *</label>
          <input class="owf-input" id="owf-currenttime" type="number" min="5" placeholder="e.g. 140" value="${formData.currentTime || ''}" required />
          <span class="owf-hint">How long does it take today to reach the nearest APMC/market by any means?</span>
        </div>
        <div class="owf-field">
          <label class="owf-label">Estimated Travel Time After Road (minutes) *</label>
          <input class="owf-input" id="owf-posttime" type="number" min="5" placeholder="e.g. 25" value="${formData.postTime || ''}" required />
          <span class="owf-hint">Your estimate of travel time once a paved road connects the village.</span>
        </div>
        <div class="owf-field">
          <label class="owf-label">Nearest Urban Town / Hospital Hub</label>
          <input class="owf-input" id="owf-urban" type="text" placeholder="e.g. Shivamogga City" value="${formData.urban || ''}" />
        </div>
        <div class="owf-field">
          <label class="owf-label">Distance to Urban Hub (km)</label>
          <input class="owf-input" id="owf-urbandist" type="number" min="1" placeholder="e.g. 38" value="${formData.urbanDist || ''}" />
        </div>
      </div>

      <div class="owf-nav-row">
        <button class="owf-btn owf-btn--secondary" id="owf-back-2">← Back</button>
        <button class="owf-btn owf-btn--primary" id="owf-next-2">Next: Access Gaps →</button>
      </div>
    </div>`;
}

/* ── Step 3: Access Gaps ──────────────────────────────────── */
function renderStep3() {
  return `
    <div class="owf-step-body">
      <div class="owf-step-title">Step 3 of 4 — Access Gaps</div>
      <p class="owf-step-desc">Three quick questions about your village's current facilities.</p>

      <div style="display:flex;flex-direction:column;gap:1.25rem;margin-top:1.25rem;">
        <div class="owf-toggle-card" id="owf-tc-health">
          <div class="owf-toggle-content">
            <div class="owf-toggle-icon">🏥</div>
            <div>
              <div class="owf-toggle-title">Primary Health Sub-Centre (PHC)</div>
              <div class="owf-toggle-desc">Does your village or habitation have a functioning government health sub-centre or PHC?</div>
            </div>
          </div>
          <div class="owf-toggle-btns">
            <button class="owf-yn ${formData.hasHealth === true ? 'owf-yn--yes' : ''}" data-field="hasHealth" data-val="true">✓ Yes</button>
            <button class="owf-yn ${formData.hasHealth === false ? 'owf-yn--no' : ''}" data-field="hasHealth" data-val="false">✗ No</button>
          </div>
        </div>

        <div class="owf-toggle-card" id="owf-tc-school">
          <div class="owf-toggle-content">
            <div class="owf-toggle-icon">🏫</div>
            <div>
              <div class="owf-toggle-title">Secondary / High School</div>
              <div class="owf-toggle-desc">Is there a government secondary school (Class 8 onwards) in or within 1 km of the village?</div>
            </div>
          </div>
          <div class="owf-toggle-btns">
            <button class="owf-yn ${formData.hasSchool === true ? 'owf-yn--yes' : ''}" data-field="hasSchool" data-val="true">✓ Yes</button>
            <button class="owf-yn ${formData.hasSchool === false ? 'owf-yn--no' : ''}" data-field="hasSchool" data-val="false">✗ No</button>
          </div>
        </div>

        <div class="owf-toggle-card" id="owf-tc-bus">
          <div class="owf-toggle-content">
            <div class="owf-toggle-icon">🚌</div>
            <div>
              <div class="owf-toggle-title">KSRTC / Government Bus Service</div>
              <div class="owf-toggle-desc">Does any government bus (KSRTC/NWKRTC/Gramina Sarige) currently stop at or near your village?</div>
            </div>
          </div>
          <div class="owf-toggle-btns">
            <button class="owf-yn ${formData.hasBus === true ? 'owf-yn--yes' : ''}" data-field="hasBus" data-val="true">✓ Yes</button>
            <button class="owf-yn ${formData.hasBus === false ? 'owf-yn--no' : ''}" data-field="hasBus" data-val="false">✗ No</button>
          </div>
        </div>
      </div>

      <div class="owf-nav-row" style="margin-top:2rem;">
        <button class="owf-btn owf-btn--secondary" id="owf-back-3">← Back</button>
        <button class="owf-btn owf-btn--primary" id="owf-submit-3">Calculate Scores →</button>
      </div>
    </div>`;
}

/* ── Step 4: Results ──────────────────────────────────────── */
function renderStep4() {
  if (!resultVillage) return '<div style="padding:2rem;color:var(--text-2);">No results yet.</div>';

  const m = resultVillage.metrics;
  const cas = m.accessibility;

  // Urgency score (same formula as actionPlan.js)
  const casComponent   = (100 - cas.current) / 100 * 35;
  const maiComponent   = m.maiScore / 100 * 30;
  const roiComponent   = Math.min(100, m.roiPerCrore) / 100 * 20;
  const isoComponent   = Math.min(120, resultVillage.monsoonIsolationDays) / 120 * 15;
  const urgency        = casComponent + maiComponent + roiComponent + isoComponent;

  let tier, tierColor, tierBg, tierLabel, tierAdvice;
  if (urgency >= 65) {
    tier = 'CRITICAL'; tierColor = '#E8533A'; tierBg = '#FFF3F0';
    tierLabel = '🔴 CRITICAL PRIORITY';
    tierAdvice = 'This village qualifies for immediate Phase 1 funding under PMGSY-IV. File your DPR with the District Collector and RDPR office without delay.';
  } else if (urgency >= 45) {
    tier = 'HIGH'; tierColor = '#C08000'; tierBg = '#FFFBF0';
    tierLabel = '🟠 HIGH PRIORITY — Phase 1';
    tierAdvice = 'Strong candidate for Phase 1 state road fund allocation. Submit to Zilla Panchayat PWD/Engineering division with this report as annexure.';
  } else if (urgency >= 30) {
    tier = 'MODERATE'; tierColor = '#2A6B50'; tierBg = '#F0F8F4';
    tierLabel = '🟢 MODERATE — Phase 2';
    tierAdvice = 'Recommended for Phase 2 district road plan. Collect supporting documents (land records, survey sketch) to strengthen the application.';
  } else {
    tier = 'LOW'; tierColor = '#5A5650'; tierBg = '#EFEFEB';
    tierLabel = '⚪ LOW — Phase 3 (Monitor)';
    tierAdvice = 'Lower urgency relative to other villages. Continue monitoring and resubmit when road conditions deteriorate or population increases.';
  }

  const costPerKm = resultVillage.terrain === 'Hilly / Mountainous' ? 25 : resultVillage.terrain === 'Riverine / Floodplain' ? 28 : 20;
  const estCostLakhs = (resultVillage.roadLengthKm * costPerKm).toFixed(1);

  return `
    <div class="owf-step-body" id="owf-print-area">
      <!-- Print header (hidden on screen, shown on print) -->
      <div class="owf-print-header">
        <div style="font-size:1.1rem;font-weight:900;text-transform:uppercase;letter-spacing:.05em;">Rural Road Connectivity — Village Proposal</div>
        <div style="font-size:.8rem;color:#5A5650;margin-top:.2rem;">Generated by RRCI Platform · ${new Date().toLocaleDateString('en-IN', {day:'numeric',month:'long',year:'numeric'})}</div>
      </div>

      <!-- Priority badge -->
      <div style="background:${tierBg};border:2px solid ${tierColor};padding:1.1rem 1.25rem;margin-bottom:1.5rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;">
        <div>
          <div style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:${tierColor};margin-bottom:.2rem;">Connectivity Priority Assessment</div>
          <div style="font-family:var(--font-display);font-size:1.6rem;color:${tierColor};letter-spacing:.03em;">${tierLabel}</div>
        </div>
        <div style="font-family:var(--font-mono);font-size:2rem;font-weight:800;color:${tierColor};">${urgency.toFixed(1)}<span style="font-size:.85rem;font-weight:400;color:var(--text-2);">/100</span></div>
      </div>

      <!-- Village identity block -->
      <div style="background:#F5F2EC;border:2px solid var(--border);padding:1rem 1.25rem;margin-bottom:1.5rem;">
        <div style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--text-2);margin-bottom:.5rem;">Village Details</div>
        <div style="font-family:var(--font-display);font-size:1.5rem;color:var(--ink);">${resultVillage.name}</div>
        <div style="font-size:.82rem;color:var(--text-2);margin-top:.2rem;">${resultVillage.taluk} Taluk · ${resultVillage.district} District · Karnataka</div>
        <div style="font-size:.82rem;color:var(--text-2);">Population: <strong>${resultVillage.population.toLocaleString()}</strong> · Primary Crop: <strong>${resultVillage.primaryCrop}</strong></div>
      </div>

      <!-- Score grid -->
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:2px;background:var(--border);margin-bottom:1.5rem;">
        <div style="background:#fff;padding:1rem;text-align:center;">
          <div style="font-size:.65rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--text-2);margin-bottom:.35rem;">Market Access Index</div>
          <div style="font-family:var(--font-display);font-size:2.2rem;color:var(--coral);">${m.maiScore.toFixed(1)}</div>
          <div style="font-size:.7rem;color:var(--text-2);">out of 100</div>
        </div>
        <div style="background:#fff;padding:1rem;text-align:center;">
          <div style="font-size:.65rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--text-2);margin-bottom:.35rem;">Accessibility Score (CAS)</div>
          <div style="font-family:var(--font-display);font-size:2.2rem;color:var(--ink);">${cas.current.toFixed(1)}</div>
          <div style="font-size:.7rem;color:var(--text-2);">current baseline</div>
        </div>
        <div style="background:#fff;padding:1rem;text-align:center;">
          <div style="font-size:.65rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--text-2);margin-bottom:.35rem;">10-Year ROI</div>
          <div style="font-family:var(--font-display);font-size:2.2rem;color:#2A6B50;">${m.roiPerCrore.toFixed(1)}x</div>
          <div style="font-size:.7rem;color:var(--text-2);">per ₹ Crore spent</div>
        </div>
      </div>

      <!-- Economic benefit summary -->
      <div style="background:#F0F8F4;border:2px solid #2A6B50;padding:1rem 1.25rem;margin-bottom:1.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;">
          <span style="font-weight:800;color:#2A6B50;font-size:.85rem;text-transform:uppercase;letter-spacing:.04em;">Estimated 10-Year Economic Benefit</span>
          <span style="font-family:var(--font-display);font-size:1.5rem;color:#2A6B50;">₹ ${m.tenYearBenefitLakhs.toFixed(0)} Lakhs</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.35rem .75rem;margin-top:.75rem;font-size:.78rem;">
          <div>🌾 Crop spoilage prevented: <strong>₹${(m.annualAgriSavedLakhs*10).toFixed(1)}L</strong></div>
          <div>🏥 Healthcare access value: <strong>₹${(m.annualHealthcareValueLakhs*10).toFixed(1)}L</strong></div>
          <div>🏙️ Urban job commute value: <strong>₹${(m.annualUrbanJobCommuteLakhs*10).toFixed(1)}L</strong></div>
          <div>🚌 Public transport gains: <strong>₹${(m.publicTransportAnnualValueLakhs*10).toFixed(1)}L</strong></div>
        </div>
      </div>

      <!-- Road proposal -->
      <div style="background:#fff;border:2px solid var(--border);padding:1rem 1.25rem;margin-bottom:1.5rem;">
        <div style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--text-2);margin-bottom:.7rem;">Proposed Road Work</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.35rem .75rem;font-size:.82rem;">
          <div>Road length: <strong>${resultVillage.roadLengthKm} km</strong></div>
          <div>Terrain: <strong>${resultVillage.terrain}</strong></div>
          <div>Estimated cost: <strong>₹${estCostLakhs} Lakhs</strong></div>
          <div>Standard: <strong>PMGSY-III BT Road</strong></div>
          <div>Current travel time: <strong>${resultVillage.currentTravelTimeMin} min</strong></div>
          <div>Post-road travel time: <strong>${resultVillage.postRoadTravelTimeMin} min</strong></div>
          <div>Monsoon cut-off: <strong>${resultVillage.monsoonIsolationDays} days/year</strong></div>
          <div>Post-road cut-off: <strong>0 days/year</strong></div>
        </div>
      </div>

      <!-- Recommendation -->
      <div style="background:#F5F2EC;border-left:4px solid ${tierColor};padding:.85rem 1rem;margin-bottom:1.75rem;font-size:.82rem;line-height:1.6;color:var(--ink);">
        <strong>Recommended Action:</strong> ${tierAdvice}
      </div>

      <!-- Submission status badge (populated from review queue) -->
      <div id="owf-submission-status">
        ${_submissionCode ? renderStatusBadge(_submissionCode) : ''}
      </div>

      <!-- Action buttons (screen only) -->
      <div class="owf-result-actions owf-screen-only">
        <button class="owf-btn owf-btn--print" onclick="window.print()">🖨️ Download / Print Report</button>
        <button class="owf-btn owf-btn--secondary" id="owf-add-to-db">➕ Add to Platform Leaderboard</button>
        <button class="owf-btn owf-btn--ghost" id="owf-restart">Submit Another Village</button>
      </div>

      <!-- Print footer -->
      <div class="owf-print-footer">
        Generated by Rural Road Connectivity Index Platform (RRCI) · Synthetic Phase 1 Dataset ·
        For official submission, verify all figures with field survey and OMMAS records.
      </div>
    </div>`;
}

/* ── Step navigation & validation ────────────────────────── */
function bindStepNavigation() {
  // Isolation slider live update
  const isoSlider = document.getElementById('owf-isolation');
  const isoDisplay = document.getElementById('owf-isolation-display');
  if (isoSlider && isoDisplay) {
    isoSlider.addEventListener('input', () => {
      isoDisplay.textContent = `${isoSlider.value} months`;
    });
  }

  // Yes/No toggles
  document.querySelectorAll('.owf-yn').forEach(btn => {
    btn.addEventListener('click', () => {
      const field = btn.dataset.field;
      const val = btn.dataset.val === 'true';
      formData[field] = val;
      document.querySelectorAll(`.owf-yn[data-field="${field}"]`).forEach(b => {
        b.classList.remove('owf-yn--yes', 'owf-yn--no');
      });
      btn.classList.add(val ? 'owf-yn--yes' : 'owf-yn--no');
    });
  });

  // Step 1 → 2
  const next1 = document.getElementById('owf-next-1');
  if (next1) {
    next1.addEventListener('click', () => {
      const name = document.getElementById('owf-name')?.value?.trim();
      const taluk = document.getElementById('owf-taluk')?.value?.trim();
      const district = document.getElementById('owf-district')?.value?.trim();
      const population = document.getElementById('owf-population')?.value;
      const crop = document.getElementById('owf-crop')?.value;
      const yieldTons = document.getElementById('owf-yield')?.value;
      const price = document.getElementById('owf-price')?.value;
      const market = document.getElementById('owf-market')?.value?.trim();
      if (!name || !taluk || !district || !population || !yieldTons || !price) {
        showError('owf-next-1', 'Please fill all required fields before continuing.');
        return;
      }
      Object.assign(formData, { name, taluk, district, population: parseInt(population), crop, yield: parseFloat(yieldTons), price: parseInt(price), market });
      renderStep(2);
    });
  }

  // Step 2 → 3
  const next2 = document.getElementById('owf-next-2');
  if (next2) {
    next2.addEventListener('click', () => {
      const roadtype = document.getElementById('owf-roadtype')?.value;
      const isolationMonths = parseFloat(document.getElementById('owf-isolation')?.value || 2.5);
      const roadLength = document.getElementById('owf-roadlength')?.value;
      const terrain = document.getElementById('owf-terrain')?.value;
      const currentTime = document.getElementById('owf-currenttime')?.value;
      const postTime = document.getElementById('owf-posttime')?.value;
      const urban = document.getElementById('owf-urban')?.value?.trim();
      const urbanDist = document.getElementById('owf-urbandist')?.value;
      if (!roadLength || !currentTime || !postTime) {
        showError('owf-next-2', 'Please fill road length and both travel times.');
        return;
      }
      Object.assign(formData, { roadtype, isolationMonths, roadLength: parseFloat(roadLength), terrain, currentTime: parseInt(currentTime), postTime: parseInt(postTime), urban, urbanDist: parseFloat(urbanDist) || 30 });
      renderStep(3);
    });
  }

  // Step 2 ← back
  const back2 = document.getElementById('owf-back-2');
  if (back2) back2.addEventListener('click', () => renderStep(1));

  // Step 3 ← back
  const back3 = document.getElementById('owf-back-3');
  if (back3) back3.addEventListener('click', () => renderStep(2));

  // Step 3 → compute
  const submit3 = document.getElementById('owf-submit-3');
  if (submit3) {
    submit3.addEventListener('click', () => {
      if (formData.hasHealth === undefined || formData.hasSchool === undefined || formData.hasBus === undefined) {
        showError('owf-submit-3', 'Please answer all three questions above.');
        return;
      }
      computeAndShowResults();
    });
  }

  // Result actions
  const addBtn = document.getElementById('owf-add-to-db');
  if (addBtn && resultVillage) {
    addBtn.addEventListener('click', () => {
      if (_onVillageAdded) _onVillageAdded(resultVillage);
      addBtn.textContent = '✓ Added to Leaderboard';
      addBtn.disabled = true;
      addBtn.style.background = '#2A6B50';
      addBtn.style.color = '#fff';
    });
  }

  const restartBtn = document.getElementById('owf-restart');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      formData = {};
      resultVillage = null;
      renderStep(1);
    });
  }
}

/* ── Compute scores and render results ───────────────────── */
function computeAndShowResults() {
  const costPerKm = formData.terrain === 'Hilly / Mountainous' ? 25 : formData.terrain === 'Riverine / Floodplain' ? 28 : 20;
  const estCostLakhs = parseFloat((formData.roadLength * costPerKm).toFixed(1));
  const isolationDays = Math.round(formData.isolationMonths * 30);
  const urbanDistKm = formData.urbanDist || 30;
  const urbanCurrentMin = Math.round(formData.currentTime * 1.2);
  const urbanPostMin = Math.round(formData.postTime * 1.3);

  // Approximate lat/lng centre of Karnataka
  const baseLat = 14.5 + (Math.random() - 0.5) * 2;
  const baseLng = 76.5 + (Math.random() - 0.5) * 2;

  resultVillage = {
    id: `OWF-${Date.now().toString().slice(-6)}`,
    name: formData.name,
    taluk: formData.taluk,
    district: formData.district,
    state: 'Karnataka',
    population: formData.population,
    existingRoadType: formData.roadtype === 'NONE' ? 'No Road' : formData.roadtype === 'SEVERELY_BAD' ? 'Severely Bad Kutcha Track' : 'Bad Gravel Track',
    roadConditionCategory: formData.roadtype === 'NONE' ? 'SEVERELY_BAD' : formData.roadtype,
    roadConditionLabel: formData.roadtype === 'NONE' ? 'No Road — Completely Unconnected' : formData.roadtype === 'SEVERELY_BAD' ? 'Severely Bad (Mud Track, Impassable Monsoon)' : 'Bad (Broken Gravel, Difficult)',
    monsoonIsolationDays: isolationDays,
    maxCurrentSpeedKmh: formData.roadtype === 'NONE' ? 5 : formData.roadtype === 'SEVERELY_BAD' ? 10 : 20,
    roadLengthKm: formData.roadLength,
    terrain: formData.terrain || 'Plains',
    estCostLakhs,
    currentTravelTimeMin: formData.currentTime,
    postRoadTravelTimeMin: formData.postTime,
    primaryCrop: formData.crop,
    annualAgriYieldTons: formData.yield,
    avgAgriValuePerTon: formData.price,
    nearestMarket: formData.market || `${formData.district} APMC`,
    nearestUrbanHub: formData.urban || `${formData.district} City`,
    urbanHubDistKm: urbanDistKm,
    currentUrbanTravelTimeMin: urbanCurrentMin,
    postUrbanTravelTimeMin: urbanPostMin,
    nearestHospitalHub: `${formData.district} District Hospital`,
    hospitalDistKm: urbanDistKm * 0.9,
    currentHospitalTravelTimeMin: Math.round(formData.currentTime * 1.1),
    postHospitalTravelTimeMin: Math.round(formData.postTime * 1.15),
    primaryHealthcareServices: '24/7 Emergency, Maternal Care',
    walkToBusStopKm: formData.roadLength,
    currentBusFrequencyPerDay: formData.hasBus ? 2 : 0,
    ksrtcDivision: `KSRTC ${formData.district} Division`,
    hasHealthCenter: formData.hasHealth === true,
    hasSecondarySchool: formData.hasSchool === true,
    lat: baseLat, lng: baseLng,
    junctionCoords: [baseLat + 0.015, baseLng - 0.012],
    mandiCoords: [baseLat + 0.025, baseLng + 0.028],
    urbanCoords: [baseLat + 0.045, baseLng + 0.035],
    hospitalCoords: [baseLat - 0.022, baseLng - 0.032],
    busCoords: [baseLat + 0.008, baseLng + 0.015],
    _isOfficerSubmission: true
  };

  resultVillage.metrics = calculateVillageMetrics(resultVillage);
  // Save to district review queue and store the submission code
  _submissionCode = saveSubmission(resultVillage);
  renderStep(4);
}

/* ── Helpers ─────────────────────────────────────────────── */
function updateStepIndicator(step) {
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`owf-step-${i}`);
    if (!el) continue;
    el.classList.toggle('owf-step-active', i === step);
    el.classList.toggle('owf-step-done', i < step);
  }
}

function showError(nearId, msg) {
  const existing = document.getElementById('owf-error');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.id = 'owf-error';
  el.style.cssText = 'color:#E8533A;font-size:.8rem;font-weight:700;padding:.5rem 0;margin-top:.4rem;';
  el.textContent = '⚠ ' + msg;
  const btn = document.getElementById(nearId);
  if (btn) btn.parentElement.insertBefore(el, btn);
}
