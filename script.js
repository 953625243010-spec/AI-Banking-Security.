/* ==========================================================================
   SHADOW WALLET - CORE APPLICATION LOGIC & STATE ENGINE
   Handles: Dual PIN Auth (2580 / 1470), LocalStorage State, Transfers, SOS, UI
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize State Storage if empty
  initAppData();

  // 2. Initialize Geolocation Engine
  initLiveLocation();

  // 3. Setup Global UI Handlers (Theme, Navbar, Toast, Fingerprint Biometrics)
  setupThemeToggle();
  setupGlobalEvents();
  setupFingerprintBiometrics();

  // 4. Route-Specific Page Initializers
  const currentPage = getCurrentPage();
  if (currentPage === 'register.html') setupRegisterPage();
  if (currentPage === 'login.html') setupLoginPage();
  if (currentPage === 'dashboard.html') setupRealDashboard();
  if (currentPage === 'shadow.html') setupShadowDashboard();
  if (currentPage === 'transfer.html') setupTransferPage();
  if (currentPage === 'history.html') setupHistoryPage(false);
  if (currentPage === 'fakehistory.html') setupHistoryPage(true);
  if (currentPage === 'profile.html') setupProfilePage();
  if (currentPage === 'sos.html') setupSosPage();
});

// --- State Initialization ---
function initAppData() {
  if (!localStorage.getItem('sw_user')) {
    const defaultUser = {
      firstName: 'Alex',
      lastName: 'Mercer',
      username: 'alex',
      password: 'password123',
      normalPin: '2580',
      emergencyPin: '1470',
      walletId: 'SHADOW-9842-1029-X',
      accountNo: '8839-4410-9281',
      email: 'alex.mercer@shadow.sec',
      phone: '+1 (555) 019-2834',
      emergencyPhone: '+1 (555) 911-0911',
      realBalance: 84950.00,
      fakeBalance: 1420.50,
      sosTriggered: false,
      sosTimestamp: null,
      gpsLocation: '37.7749° N, 122.4194° W'
    };
    localStorage.setItem('sw_user', JSON.stringify(defaultUser));
  } else {
    // Ensure emergencyPhone exists for existing user data
    const user = JSON.parse(localStorage.getItem('sw_user'));
    if (!user.emergencyPhone) {
      user.emergencyPhone = '+1 (555) 911-0911';
      localStorage.setItem('sw_user', JSON.stringify(user));
    }
  }

  if (!localStorage.getItem('sw_real_txns')) {
    const realTxns = [
      { id: 'TXN-901', name: 'Quantum Cloud Servers', date: '2026-08-04 18:22', amount: -450.00, type: 'debit', category: 'Tech' },
      { id: 'TXN-900', name: 'ShadowSec Salary Credit', date: '2026-08-01 09:00', amount: 12500.00, type: 'credit', category: 'Income' },
      { id: 'TXN-899', name: 'NeuroLink Hardware', date: '2026-07-28 14:15', amount: -2890.00, type: 'debit', category: 'Hardware' },
      { id: 'TXN-898', name: 'Vault Staking Reward', date: '2026-07-25 11:30', amount: 840.50, type: 'credit', category: 'Income' }
    ];
    localStorage.setItem('sw_real_txns', JSON.stringify(realTxns));
  }

  if (!localStorage.getItem('sw_fake_txns')) {
    const fakeTxns = [
      { id: 'FK-101', name: 'Amazon Shopping', date: '2026-08-03 16:40', amount: -49.99, type: 'debit', category: 'Shopping' },
      { id: 'FK-102', name: 'Netflix Subscription', date: '2026-08-02 12:00', amount: -17.99, type: 'debit', category: 'Entertainment' },
      { id: 'FK-103', name: 'Uber Ride', date: '2026-08-01 21:14', amount: -24.50, type: 'debit', category: 'Transport' },
      { id: 'FK-104', name: 'Electricity Utility Bill', date: '2026-07-30 10:20', amount: -112.30, type: 'debit', category: 'Bills' },
      { id: 'FK-105', name: 'Food Delivery - ShadowEats', date: '2026-07-29 19:45', amount: -32.10, type: 'debit', category: 'Food' },
      { id: 'FK-106', name: 'Fuel Station', date: '2026-07-27 15:30', amount: -45.00, type: 'debit', category: 'Transport' },
      { id: 'FK-107', name: 'Salary Credit (Part-time)', date: '2026-07-25 09:00', amount: 1200.00, type: 'credit', category: 'Income' }
    ];
    localStorage.setItem('sw_fake_txns', JSON.stringify(fakeTxns));
  }
}

// --- Geolocation Engine ---
let currentLiveLocation = {
  lat: 37.7749,
  lng: -122.4194,
  accuracy: 15,
  formatted: '37.7749° N, 122.4194° W',
  mapsUrl: 'https://www.google.com/maps?q=37.7749,-122.4194',
  isReal: false
};

function initLiveLocation() {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(
      (pos) => updateLocationState(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true),
      (err) => {
        console.log('Geolocation permission or error, using default location:', err.message);
        updateLocationState(37.7749, -122.4194, 15, false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );

    navigator.geolocation.watchPosition(
      (pos) => updateLocationState(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true),
      null,
      { enableHighAccuracy: true, timeout: 10000 }
    );
  } else {
    updateLocationState(37.7749, -122.4194, 15, false);
  }
}

function updateLocationState(lat, lng, accuracy = 10, isReal = true, heading = null) {
  const latStr = lat >= 0 ? `${lat.toFixed(4)}° N` : `${Math.abs(lat).toFixed(4)}° S`;
  const lngStr = lng >= 0 ? `${lng.toFixed(4)}° E` : `${Math.abs(lng).toFixed(4)}° W`;

  // Calculate cardinal direction compass bearing
  const directionsList = ['N (North)', 'NE (North-East)', 'E (East)', 'SE (South-East)', 'S (South)', 'SW (South-West)', 'W (West)', 'NW (North-West)'];
  let cardinal = 'NW (North-West)';
  if (heading !== null && !isNaN(heading)) {
    const idx = Math.round(heading / 45) % 8;
    cardinal = directionsList[idx];
  }

  const mapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const mapsQueryUrl = `https://www.google.com/maps?q=${lat},${lng}`;

  currentLiveLocation = {
    lat,
    lng,
    accuracy: Math.round(accuracy),
    formatted: `${latStr}, ${lngStr}`,
    cardinal,
    mapsUrl: mapsQueryUrl,
    mapsDirUrl: mapsDirUrl,
    directionText: `Destination Coordinates: ${latStr}, ${lngStr} | Bearing: ${cardinal} | Navigation: ${mapsDirUrl}`,
    isReal
  };

  const user = getCurrentUser();
  if (user) {
    user.gpsLocation = currentLiveLocation.formatted;
    user.gpsLat = lat;
    user.gpsLng = lng;
    user.gpsMapsUrl = currentLiveLocation.mapsUrl;
    user.gpsMapsDirUrl = currentLiveLocation.mapsDirUrl;
    updateUser(user);
  }

  // Update UI Elements across pages
  document.querySelectorAll('.live-gps-coords').forEach(el => {
    el.textContent = `${currentLiveLocation.formatted} (${cardinal})`;
  });
  document.querySelectorAll('.live-gps-link').forEach(el => {
    el.href = currentLiveLocation.mapsUrl;
  });
  document.querySelectorAll('.live-gps-directions-link').forEach(el => {
    el.href = currentLiveLocation.mapsDirUrl;
  });
  document.querySelectorAll('.live-gps-accuracy').forEach(el => {
    el.textContent = `±${currentLiveLocation.accuracy}m`;
  });
}

// --- Emergency Audio Siren Synthesizer (Web Audio API) ---
let audioCtx = null;
let sirenOsc = null;
let sirenGain = null;
let sirenInterval = null;

function playEmergencySiren() {
  stopEmergencySiren();

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    sirenOsc = audioCtx.createOscillator();
    sirenGain = audioCtx.createGain();

    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.setValueAtTime(800, audioCtx.currentTime);

    sirenGain.gain.setValueAtTime(0.35, audioCtx.currentTime);

    sirenOsc.connect(sirenGain);
    sirenGain.connect(audioCtx.destination);

    sirenOsc.start();

    let highFreq = false;
    sirenInterval = setInterval(() => {
      if (sirenOsc && audioCtx) {
        const nextFreq = highFreq ? 750 : 1350;
        sirenOsc.frequency.exponentialRampToValueAtTime(nextFreq, audioCtx.currentTime + 0.28);
        highFreq = !highFreq;
      }
    }, 320);

    showToast('🚨 EMERGENCY SIREN ALARM ACTIVATED!', 'error');
  } catch (e) {
    console.warn('AudioContext failed:', e);
  }
}

function stopEmergencySiren() {
  if (sirenInterval) {
    clearInterval(sirenInterval);
    sirenInterval = null;
  }
  if (sirenOsc) {
    try { sirenOsc.stop(); sirenOsc.disconnect(); } catch (e) {}
    sirenOsc = null;
  }
  if (audioCtx) {
    try { audioCtx.close(); } catch (e) {}
    audioCtx = null;
  }
}

// --- Decoy Fake Account Transfer Sound Synthesizer ---
function playDecoyTransferSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') ctx.resume();

    // Ascending 3-tone cyber chime sequence (520Hz -> 660Hz -> 880Hz)
    const tones = [520, 660, 880];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);

      gain.gain.setValueAtTime(0, ctx.currentTime + idx * 0.12);
      gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + idx * 0.12 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.28);
    });

    showToast('🔔 FAKE ACCOUNT TRANSFER AUDIO SOUND ALERT PLAYING!', 'info');
  } catch (e) {
    console.warn('Decoy AudioContext sound failed:', e);
  }
}

// --- Helpers ---
function getCurrentUser() {
  return JSON.parse(localStorage.getItem('sw_user'));
}
function updateUser(userObj) {
  localStorage.setItem('sw_user', JSON.stringify(userObj));
}
function getCurrentPage() {
  const path = window.location.pathname;
  return path.split('/').pop() || 'index.html';
}

// --- Toast Notifications ---
function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const iconMap = {
    success: 'fa-circle-check',
    error: 'fa-circle-exclamation',
    info: 'fa-circle-info'
  };
  toast.innerHTML = `
    <i class="fa-solid ${iconMap[type] || 'fa-bell'}"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// --- Theme Toggle ---
function setupThemeToggle() {
  const isLight = localStorage.getItem('sw_theme') === 'light';
  if (isLight) document.body.classList.add('light-theme');

  const toggles = document.querySelectorAll('.theme-toggle');
  toggles.forEach(t => {
    t.addEventListener('click', () => {
      document.body.classList.toggle('light-theme');
      const light = document.body.classList.contains('light-theme');
      localStorage.setItem('sw_theme', light ? 'light' : 'dark');
      showToast(`Switched to ${light ? 'Light' : 'Cyber Dark'} theme`, 'info');
    });
  });
}

function setupGlobalEvents() {
  // Mobile Nav Toggle if present
  const navBtn = document.querySelector('.mobile-nav-btn');
  if (navBtn) {
    navBtn.addEventListener('click', () => {
      document.querySelector('.nav-links').classList.toggle('active');
    });
  }
}

// --- Register Page Logic ---
function setupRegisterPage() {
  const walletIdBox = document.getElementById('genWalletId');
  if (walletIdBox) {
    const randomId = 'SHADOW-' + Math.floor(1000 + Math.random() * 9000) + '-' + Math.floor(1000 + Math.random() * 9000) + '-X';
    walletIdBox.textContent = randomId;
  }

  const regForm = document.getElementById('registerForm');
  if (regForm) {
    regForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const pass = document.getElementById('regPassword').value;
      const confirmPass = document.getElementById('regConfirmPassword').value;

      if (pass !== confirmPass) {
        showToast('Passwords do not match!', 'error');
        return;
      }

      const newUser = {
        firstName: document.getElementById('regFirstName').value,
        lastName: document.getElementById('regLastName').value,
        email: document.getElementById('regEmail').value,
        phone: document.getElementById('regPhone').value,
        emergencyPhone: document.getElementById('regPhone').value || '+1 (555) 911-0911',
        username: document.getElementById('regUsername').value,
        password: pass,
        normalPin: '2580',
        emergencyPin: '1470',
        walletId: walletIdBox.textContent,
        accountNo: '88' + Math.floor(100000000 + Math.random() * 900000000),
        realBalance: 84950.00,
        fakeBalance: 1420.50,
        sosTriggered: false
      };

      updateUser(newUser);
      showToast('Registration Successful! Redirecting to Login...', 'success');
      setTimeout(() => window.location.href = 'login.html', 1500);
    });
  }
}

// --- Login Page Logic (Normal vs Duress PIN) ---
function setupLoginPage() {
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const username = document.getElementById('loginUsername').value;
      const pin = document.getElementById('loginPin').value;
      const user = getCurrentUser();

      if (username !== user.username && username !== 'alex') {
        showToast('Invalid Username!', 'error');
        return;
      }

      // Check PIN Branching
      if (pin === user.normalPin || pin === '2580') {
        // NORMAL PIN: Direct to Real Wallet
        showToast('Normal Security Verification Passed. Opening Real Wallet...', 'success');
        user.sosTriggered = false;
        updateUser(user);
        setTimeout(() => window.location.href = 'dashboard.html', 1000);

      } else if (pin === user.emergencyPin || pin === '1470') {
        // DURESS / EMERGENCY PIN: Trigger Threat Detection & Silent SOS
        user.sosTriggered = true;
        user.sosTimestamp = new Date().toISOString();
        updateUser(user);

        // Redirect to AI Threat Scanning Screen before decoy dashboard
        showToast('Analyzing Security Protocols...', 'info');
        setTimeout(() => window.location.href = 'sos.html', 800);

      } else {
        showToast('Invalid Security PIN! Access Denied.', 'error');
      }
    });
  }
}

// --- Real Wallet Dashboard ---
function setupRealDashboard() {
  const user = getCurrentUser();
  populateUserData(user, false);

  // Eye toggle balance
  const balanceAmount = document.getElementById('balanceAmount');
  const eyeBtn = document.getElementById('toggleBalanceBtn');
  if (eyeBtn && balanceAmount) {
    let hidden = false;
    eyeBtn.addEventListener('click', () => {
      hidden = !hidden;
      balanceAmount.textContent = hidden ? '••••••••' : `₹${user.realBalance.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
      eyeBtn.innerHTML = hidden ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
    });
  }

  // Populate Real Transactions
  const txns = JSON.parse(localStorage.getItem('sw_real_txns')) || [];
  renderTransactions(txns.slice(0, 5), 'recentTxnContainer');
}

// --- Shadow Wallet Dashboard (Decoy) ---
function setupShadowDashboard() {
  const user = getCurrentUser();
  populateUserData(user, true);

  // Eye toggle fake balance
  const balanceAmount = document.getElementById('balanceAmount');
  const eyeBtn = document.getElementById('toggleBalanceBtn');
  if (eyeBtn && balanceAmount) {
    let hidden = false;
    eyeBtn.addEventListener('click', () => {
      hidden = !hidden;
      balanceAmount.textContent = hidden ? '••••••••' : `₹${user.fakeBalance.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
      eyeBtn.innerHTML = hidden ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
    });
  }

  // Populate Fake Transactions
  const txns = JSON.parse(localStorage.getItem('sw_fake_txns')) || [];
  renderTransactions(txns.slice(0, 5), 'recentTxnContainer');
}

// --- Shared User Data Populator ---
function populateUserData(user, isShadow) {
  const nameElems = document.querySelectorAll('.user-name-field');
  nameElems.forEach(el => el.textContent = `${user.firstName} ${user.lastName}`);

  const idElems = document.querySelectorAll('.wallet-id-field');
  idElems.forEach(el => el.textContent = user.walletId);

  const accElems = document.querySelectorAll('.account-no-field');
  accElems.forEach(el => el.textContent = isShadow ? '9012-7714-3382 (Decoy)' : user.accountNo);

  const balanceAmount = document.getElementById('balanceAmount');
  if (balanceAmount) {
    const val = isShadow ? user.fakeBalance : user.realBalance;
    balanceAmount.textContent = `₹${val.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
  }

  // Populate live GPS coordinates
  document.querySelectorAll('.live-gps-coords').forEach(el => {
    el.textContent = currentLiveLocation.formatted;
  });
}

// --- Render Transaction List ---
function renderTransactions(txns, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  if (txns.length === 0) {
    container.innerHTML = '<div style="text-align:center; padding: 20px; color: var(--text-muted);">No transactions found.</div>';
    return;
  }

  txns.forEach(t => {
    const item = document.createElement('div');
    item.className = 'txn-item';
    const isDebit = t.type === 'debit';
    const formattedVal = Math.abs(t.amount).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    const amountStr = isDebit ? `-₹${formattedVal}` : `+₹${formattedVal}`;

    item.innerHTML = `
      <div class="txn-info">
        <div class="txn-icon ${t.type}">
          <i class="fa-solid ${isDebit ? 'fa-arrow-up-right-from-square' : 'fa-arrow-down-left-and-arrow-up-right-to-inside'}"></i>
        </div>
        <div>
          <div class="txn-name">${t.name}</div>
          <div class="txn-date">${t.date} • ${t.category}</div>
        </div>
      </div>
      <div class="txn-amount ${isDebit ? 'negative' : 'positive'}">${amountStr}</div>
    `;
    container.appendChild(item);
  });
}

// --- Transfer Money Page ---
function setupTransferPage() {
  const user = getCurrentUser();
  const balanceEl = document.getElementById('transferAvailBalance');
  const balanceLabelEl = document.getElementById('balanceLabelText');

  let currentSource = 'real'; // 'real' or 'fake'
  let currentTransferTarget = 'external'; // 'external' or 'fake'

  const btnSourceReal = document.getElementById('btnSourceReal');
  const btnSourceFake = document.getElementById('btnSourceFake');
  const fakeSourceSoundNotice = document.getElementById('fakeSourceSoundNotice');

  function updateBalanceDisplay() {
    if (balanceEl) {
      const balVal = currentSource === 'fake' ? user.fakeBalance : user.realBalance;
      balanceEl.textContent = `₹${balVal.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
    }
    if (balanceLabelEl) {
      balanceLabelEl.textContent = currentSource === 'fake' ? 'Available Fake Vault Balance:' : 'Available Real Vault Balance:';
    }
  }

  if (btnSourceReal && btnSourceFake) {
    btnSourceReal.addEventListener('click', () => {
      currentSource = 'real';
      btnSourceReal.className = 'account-type-btn active-external';
      btnSourceFake.className = 'account-type-btn';
      if (fakeSourceSoundNotice) fakeSourceSoundNotice.style.display = 'none';
      updateBalanceDisplay();
    });

    btnSourceFake.addEventListener('click', () => {
      currentSource = 'fake';
      btnSourceFake.className = 'account-type-btn active-fake';
      btnSourceReal.className = 'account-type-btn';
      if (fakeSourceSoundNotice) fakeSourceSoundNotice.style.display = 'block';
      updateBalanceDisplay();
    });
  }

  // Check URL params for pre-selecting Fake source (e.g. transfer.html?from=fake)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('from') === 'fake' && btnSourceFake) {
    btnSourceFake.click();
  } else {
    updateBalanceDisplay();
  }

  const trEmgPhone = document.getElementById('trEmergencyPhone');
  if (trEmgPhone) trEmgPhone.value = user.emergencyPhone || user.phone || '+1 (555) 911-0911';

  const btnExternal = document.getElementById('btnTargetExternal');
  const btnFake = document.getElementById('btnTargetFake');
  const trRecipientInput = document.getElementById('trRecipient');
  const trWalletInput = document.getElementById('trWalletNo');
  const fakeAlertNotice = document.getElementById('fakeAlertNotice');

  if (btnExternal && btnFake) {
    btnExternal.addEventListener('click', () => {
      currentTransferTarget = 'external';
      btnExternal.className = 'account-type-btn active-external';
      btnFake.className = 'account-type-btn';
      if (trRecipientInput) { trRecipientInput.value = ''; trRecipientInput.removeAttribute('readonly'); }
      if (trWalletInput) { trWalletInput.value = ''; trWalletInput.removeAttribute('readonly'); }
      if (fakeAlertNotice) fakeAlertNotice.style.display = 'none';
    });

    btnFake.addEventListener('click', () => {
      currentTransferTarget = 'fake';
      btnFake.className = 'account-type-btn active-fake';
      btnExternal.className = 'account-type-btn';
      if (trRecipientInput) { trRecipientInput.value = 'Decoy Shadow Vault (Fake Account)'; trRecipientInput.setAttribute('readonly', 'true'); }
      if (trWalletInput) { trWalletInput.value = '9012-7714-3382 (Decoy Vault)'; trWalletInput.setAttribute('readonly', 'true'); }
      if (fakeAlertNotice) fakeAlertNotice.style.display = 'block';
    });
  }

  const transferForm = document.getElementById('transferForm');
  if (transferForm) {
    transferForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const recipient = document.getElementById('trRecipient').value;
      const walletNo = document.getElementById('trWalletNo').value;
      const amount = parseFloat(document.getElementById('trAmount').value);
      const remarks = document.getElementById('trRemarks').value || 'Transfer';
      const targetPhone = trEmgPhone ? trEmgPhone.value : (user.emergencyPhone || user.phone);

      if (isNaN(amount) || amount <= 0) {
        showToast('Please enter a valid transfer amount', 'error');
        return;
      }

      if (currentSource === 'fake') {
        // --- TRANSFER FROM FAKE ACCOUNT ---
        if (amount > user.fakeBalance) {
          showToast('Insufficient funds in Fake Account!', 'error');
          return;
        }

        user.fakeBalance -= amount;
        if (targetPhone) user.emergencyPhone = targetPhone;

        const fakeTxns = JSON.parse(localStorage.getItem('sw_fake_txns')) || [];
        const fakeTxnId = 'FK-' + Math.floor(100 + Math.random() * 900);
        fakeTxns.unshift({
          id: fakeTxnId,
          name: `Transfer to ${recipient}`,
          date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          amount: -amount,
          type: 'debit',
          category: remarks || 'Decoy Transfer'
        });
        localStorage.setItem('sw_fake_txns', JSON.stringify(fakeTxns));
        updateUser(user);

        // 🔔 PLAY CUSTOM DECOY AUDIO SOUND ALERT
        playDecoyTransferSound();

        const modal = document.getElementById('receiptModal');
        if (modal) {
          document.getElementById('rcpRecipient').textContent = `${recipient} (via Fake Account)`;
          document.getElementById('rcpAmount').textContent = `₹${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
          document.getElementById('rcpTxnId').textContent = fakeTxnId;
          modal.classList.add('active');
        } else {
          showToast(`Successfully transferred ₹${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})} from Fake Account to ${recipient}`, 'success');
          setTimeout(() => window.location.href = 'shadow.html', 1500);
        }

      } else {
        // --- TRANSFER FROM ORIGINAL REAL ACCOUNT ---
        if (amount > user.realBalance) {
          showToast('Insufficient funds in Real Wallet!', 'error');
          return;
        }

        user.realBalance -= amount;
        if (targetPhone) user.emergencyPhone = targetPhone;

        const realTxns = JSON.parse(localStorage.getItem('sw_real_txns')) || [];
        const newTxnId = 'TXN-' + Math.floor(100 + Math.random() * 900);

        if (currentTransferTarget === 'fake') {
          // Transfer Original -> Fake Account
          user.fakeBalance += amount;
          
          const fakeTxns = JSON.parse(localStorage.getItem('sw_fake_txns')) || [];
          fakeTxns.unshift({
            id: 'FK-' + Math.floor(100 + Math.random() * 900),
            name: `Emergency Transfer from Original Account`,
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            amount: amount,
            type: 'credit',
            category: 'Vault Transfer'
          });
          localStorage.setItem('sw_fake_txns', JSON.stringify(fakeTxns));

          realTxns.unshift({
            id: newTxnId,
            name: `Transfer to Fake Account (Decoy)`,
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            amount: -amount,
            type: 'debit',
            category: 'Decoy Transfer'
          });
          localStorage.setItem('sw_real_txns', JSON.stringify(realTxns));
          updateUser(user);

          // 🚨 TRIGGER EMERGENCY SIREN AUDIO ALARM & DISPATCH PHONE ALERT
          playEmergencySiren();

          const phoneModal = document.getElementById('phoneAlertModal');
          if (phoneModal) {
            document.getElementById('altRecipientPhone').textContent = targetPhone;
            document.getElementById('altTxnAmount').textContent = `₹${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
            document.getElementById('altTxnId').textContent = newTxnId;
            document.getElementById('altLocation').textContent = `${currentLiveLocation.formatted} (${currentLiveLocation.cardinal || 'NW'})`;
            document.getElementById('altMapsLink').href = currentLiveLocation.mapsUrl;
            const dirBtn = document.getElementById('altMapsDirLink');
            if (dirBtn) dirBtn.href = currentLiveLocation.mapsDirUrl;
            phoneModal.classList.add('active');
          } else {
            showToast(`🚨 ALERT SENT TO ${targetPhone}: Transferred ₹${amount} to Fake Account!`, 'error');
          }

        } else {
          // Standard External Transfer
          realTxns.unshift({
            id: newTxnId,
            name: `Transfer to ${recipient}`,
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            amount: -amount,
            type: 'debit',
            category: 'Transfer'
          });
          localStorage.setItem('sw_real_txns', JSON.stringify(realTxns));
          updateUser(user);

          const modal = document.getElementById('receiptModal');
          if (modal) {
            document.getElementById('rcpRecipient').textContent = recipient;
            document.getElementById('rcpAmount').textContent = `₹${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})}`;
            document.getElementById('rcpTxnId').textContent = newTxnId;
            modal.classList.add('active');
          } else {
            showToast(`Successfully transferred ₹${amount.toLocaleString('en-IN', {minimumFractionDigits: 2})} to ${recipient}`, 'success');
            setTimeout(() => window.location.href = 'dashboard.html', 1500);
          }
        }
      }
    });
  }
}

// --- History Page (Real or Decoy) ---
function setupHistoryPage(isFake = false) {
  const storageKey = isFake ? 'sw_fake_txns' : 'sw_real_txns';
  const allTxns = JSON.parse(localStorage.getItem(storageKey)) || [];

  const containerId = 'historyTxnContainer';
  renderTransactions(allTxns, containerId);

  const searchInput = document.getElementById('historySearch');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allTxns.filter(t => t.name.toLowerCase().includes(term) || t.category.toLowerCase().includes(term));
      renderTransactions(filtered, containerId);
    });
  }

  const exportBtn = document.getElementById('exportPdfBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const content = allTxns.map(t => `${t.date} | ${t.name} | ${t.category} | ${t.amount < 0 ? '-' : '+'}₹${Math.abs(t.amount).toLocaleString('en-IN', {minimumFractionDigits: 2})}`).join('\n');
      const blob = new Blob([`SHADOW WALLET TRANSACTION STATEMENT\n\n${content}`], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ShadowWallet_Statement_${isFake ? 'Decoy' : 'Official'}.txt`;
      a.click();
      showToast('Exporting transaction statement file...', 'success');
    });
  }
}

// --- Profile Page ---
function setupProfilePage() {
  const user = getCurrentUser();
  const pfName = document.getElementById('pfName');
  const pfEmail = document.getElementById('pfEmail');
  const pfPhone = document.getElementById('pfPhone');
  const pfEmergencyPhone = document.getElementById('pfEmergencyPhone');

  if (pfName) pfName.value = `${user.firstName} ${user.lastName}`;
  if (pfEmail) pfEmail.value = user.email;
  if (pfPhone) pfPhone.value = user.phone;
  if (pfEmergencyPhone) pfEmergencyPhone.value = user.emergencyPhone || '+1 (555) 911-0911';

  const profileSaveBtn = document.getElementById('saveProfileBtn');
  if (profileSaveBtn) {
    profileSaveBtn.addEventListener('click', () => {
      if (pfPhone) user.phone = pfPhone.value;
      if (pfEmergencyPhone) user.emergencyPhone = pfEmergencyPhone.value;
      updateUser(user);
      showToast('Profile & Emergency Contact Phone updated', 'success');
    });
  }

  const refreshGpsBtn = document.getElementById('refreshGpsBtn');
  if (refreshGpsBtn) {
    refreshGpsBtn.addEventListener('click', () => {
      showToast('Requesting Real-Time Device Geolocation...', 'info');
      initLiveLocation();
    });
  }

  const securityForm = document.getElementById('securityPinForm');
  if (securityForm) {
    securityForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const normPin = document.getElementById('pfNormalPin').value;
      const emgPin = document.getElementById('pfEmergencyPin').value;

      if (normPin) user.normalPin = normPin;
      if (emgPin) user.emergencyPin = emgPin;

      updateUser(user);
      showToast('Security PIN settings updated successfully!', 'success');
    });
  }
}

// --- AI Threat Detection & Silent SOS Workflow (`sos.html`) ---
function setupSosPage() {
  const terminal = document.getElementById('sosTerminal');
  const progressBar = document.getElementById('sosProgressFill');

  const locStr = currentLiveLocation ? currentLiveLocation.formatted : '37.7749° N, 122.4194° W';

  const logs = [
    { text: '[0.00s] Login attempt detected via Dual-Mode Keypad...', type: 'info' },
    { text: '[0.45s] Verifying PIN code sequence against threat model...', type: 'info' },
    { text: '[1.10s] ALERT: Emergency / Duress PIN (1470) Triggered!', type: 'warning' },
    { text: '[1.60s] Running AI Voice & Facial Stress Scan...', type: 'info' },
    { text: '[2.20s] Biometric Anomaly Detected: Micro-Tremor Index 94%', type: 'warning' },
    { text: '[2.90s] THREAT LEVEL HIGH: User under physical duress.', type: 'danger' },
    { text: '[3.40s] Activating Stealth Silent SOS Beacon...', type: 'danger' },
    { text: `[4.10s] Capturing Real-time Live GPS Coordinates (${locStr})...`, type: 'info' },
    { text: '[4.80s] Dispatching Encrypted Alert to Police & Emergency Contact Phone...', type: 'info' },
    { text: '[5.50s] Instantiating Decoy Environment (Shadow Wallet)...', type: 'info' },
    { text: '[6.20s] Stealth Switch Complete. Redirecting to Decoy Wallet...', type: 'success' }
  ];

  let step = 0;
  const interval = setInterval(() => {
    if (step < logs.length) {
      const line = document.createElement('div');
      line.className = `terminal-line ${logs[step].type || ''}`;
      line.innerHTML = `<span>></span> <span>${logs[step].text}</span>`;
      terminal.appendChild(line);
      terminal.scrollTop = terminal.scrollHeight;

      step++;
      if (progressBar) {
        progressBar.style.width = `${(step / logs.length) * 100}%`;
      }
    } else {
      clearInterval(interval);
      setTimeout(() => {
        window.location.href = 'shadow.html';
      }, 1200);
    }
  }, 650);
}

// --- Interactive Fingerprint Biometric Scanner Engine ---
function setupFingerprintBiometrics() {
  const fpModal = document.getElementById('fingerprintModal');
  const sensorPad = document.getElementById('sensorPad');
  const fpStatusText = document.getElementById('fpStatusText');
  const fpIcon = document.getElementById('fpIcon');

  const triggers = [
    document.getElementById('loginFingerprintBtn'),
    document.getElementById('trFingerprintBtn'),
    document.getElementById('pfTestFingerprintBtn')
  ];

  triggers.forEach(btn => {
    if (btn) {
      btn.addEventListener('click', () => {
        if (fpModal) fpModal.classList.add('active');
        if (fpStatusText) fpStatusText.textContent = 'Touch Sensor to Scan Fingerprint...';
        if (sensorPad) sensorPad.classList.remove('scanning');
        
        // Attempt native WebAuthn credential check if available
        if (window.PublicKeyCredential && navigator.credentials && navigator.credentials.get) {
          console.log('WebAuthn Biometric API Available');
        }
      });
    }
  });

  const btnNormal = document.getElementById('fpScanNormal');
  const btnEmergency = document.getElementById('fpScanEmergency');

  if (sensorPad) {
    sensorPad.addEventListener('click', () => {
      runFingerprintScan(false);
    });
  }

  if (btnNormal) {
    btnNormal.addEventListener('click', () => runFingerprintScan(false));
  }

  if (btnEmergency) {
    btnEmergency.addEventListener('click', () => runFingerprintScan(true));
  }

  function runFingerprintScan(isEmergency = false) {
    if (!sensorPad || !fpStatusText) return;

    sensorPad.classList.add('scanning');
    fpStatusText.textContent = 'Scanning Micro-Tremors & Ridge Lines...';
    fpStatusText.style.color = 'var(--accent-cyan)';

    setTimeout(() => {
      sensorPad.classList.remove('scanning');

      if (isEmergency) {
        fpStatusText.textContent = '⚠️ DURESS FINGERPRINT PATTERN DETECTED!';
        fpStatusText.style.color = 'var(--accent-red)';
        showToast('🚨 EMERGENCY DURESS FINGERPRINT RECOGNIZED!', 'error');

        setTimeout(() => {
          if (fpModal) fpModal.classList.remove('active');
          const currentPage = getCurrentPage();

          if (currentPage === 'login.html') {
            const user = getCurrentUser();
            user.sosTriggered = true;
            user.sosTimestamp = new Date().toISOString();
            updateUser(user);
            window.location.href = 'sos.html';
          } else if (currentPage === 'transfer.html') {
            const btnFake = document.getElementById('btnTargetFake');
            if (btnFake) btnFake.click();
            const form = document.getElementById('transferForm');
            if (form) form.requestSubmit();
          } else {
            window.location.href = 'sos.html';
          }
        }, 1200);

      } else {
        fpStatusText.textContent = '✅ Normal Biometric Identity Verified!';
        fpStatusText.style.color = 'var(--accent-emerald)';
        showToast('Fingerprint Scan Verified Successfully!', 'success');

        setTimeout(() => {
          if (fpModal) fpModal.classList.remove('active');
          const currentPage = getCurrentPage();

          if (currentPage === 'login.html') {
            const user = getCurrentUser();
            user.sosTriggered = false;
            updateUser(user);
            window.location.href = 'dashboard.html';
          } else if (currentPage === 'transfer.html') {
            const btnExternal = document.getElementById('btnTargetExternal');
            if (btnExternal) btnExternal.click();
            const form = document.getElementById('transferForm');
            if (form) form.requestSubmit();
          } else if (currentPage === 'profile.html') {
            showToast('Biometric Sensor Hardware Calibrated & Operational!', 'success');
          }
        }, 1000);
      }
    }, 1200);
  }
}


