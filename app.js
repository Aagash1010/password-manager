/**
 * VaultFlow SPA Orchestrator
 * Ties together view routing, user auth interface, toast alerts, theme state, 
 * dashboard statistics, security progress, and activity logging.
 */

class AppState {
  constructor() {
    this.currentView = 'dashboard';
    this.theme = 'dark';
    this.activityLog = []; // Memory-only session activity log
    this.idleTimer = null;
    this.idleTimeoutMinutes = 10; // Automatically locks after 10 mins of inactivity
  }

  // Application Entry Point
  init() {
    this.setupTheme();
    this.setupAuthentication();
    this.setupGlobalEventListeners();
    this.resetIdleTimer();
    
    // Check initial vault state
    if (!window.vaultCrypto.isInitialized()) {
      document.getElementById('setup-mode-section').style.display = 'block';
      document.getElementById('unlock-mode-section').style.display = 'none';
    } else {
      document.getElementById('setup-mode-section').style.display = 'none';
      document.getElementById('unlock-mode-section').style.display = 'block';
    }

    lucide.createIcons();
  }

  // Setup initial theme based on localStorage preference
  setupTheme() {
    const savedTheme = localStorage.getItem('vaultflow_theme') || 'dark';
    this.theme = savedTheme;
    document.body.setAttribute('data-theme', savedTheme);
    this.updateThemeIcons();

    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      document.body.setAttribute('data-theme', this.theme);
      localStorage.setItem('vaultflow_theme', this.theme);
      this.updateThemeIcons();
    });
  }

  updateThemeIcons() {
    const sunIcon = document.getElementById('theme-sun-icon');
    const moonIcon = document.getElementById('theme-moon-icon');
    if (this.theme === 'light') {
      sunIcon.style.display = 'block';
      moonIcon.style.display = 'none';
    } else {
      sunIcon.style.display = 'none';
      moonIcon.style.display = 'block';
    }
  }

  // View Router
  changeView(viewId) {
    if (!window.vaultCrypto.isUnlocked()) return;

    // Remove active state from all view panels & navigation items
    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.remove('active-view');
    });
    document.querySelectorAll('aside nav a').forEach(navLink => {
      navLink.classList.remove('active');
    });

    // Activate selected view panel & nav item
    const targetPanel = document.getElementById(`view-${viewId}`);
    const targetLink = document.getElementById(`nav-${viewId}`);
    
    if (targetPanel && targetLink) {
      targetPanel.classList.add('active-view');
      targetLink.classList.add('active');
      this.currentView = viewId;

      // Dynamic header title update
      const titles = {
        dashboard: 'Dashboard Overview',
        passwords: 'Encrypted Password Vault',
        notes: 'Daily MindSpace & Journal',
        settings: 'Vault Settings'
      };
      document.getElementById('view-title').innerText = titles[viewId] || 'VaultFlow';

      // Perform view specific initializations
      if (viewId === 'dashboard') {
        this.updateStats();
      } else if (viewId === 'passwords') {
        window.passwordsModule.renderCredentials();
      } else if (viewId === 'notes') {
        window.notesModule.init();
      }
    }
  }

  // Master Password Authentication flow
  setupAuthentication() {
    // Setup Vault Form
    document.getElementById('setup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pwd = document.getElementById('setup-password').value;
      const pwdConfirm = document.getElementById('setup-password-confirm').value;

      if (pwd !== pwdConfirm) {
        this.showToast("Passwords do not match.", "danger");
        return;
      }

      try {
        await window.vaultCrypto.initialize(pwd);
        
        // Save initial empty blobs for passwords and notes
        window.passwordsModule.credentials = [];
        window.notesModule.notes = [];
        await window.passwordsModule.saveCredentials();
        await window.notesModule.saveNotes();

        this.showToast("Vault initialized and locked open.", "success");
        this.logActivity("system", "Vault secure master setup complete.");
        this.unlockUI();
      } catch (err) {
        this.showToast(err.message, "danger");
      }
    });

    // Unlock Vault Form
    document.getElementById('unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pwd = document.getElementById('unlock-password').value;
      const btn = document.getElementById('btn-unlock-vault');

      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Decrypting...';
      lucide.createIcons();

      // Small delay to allow loader spinner animation frames
      setTimeout(async () => {
        try {
          await window.vaultCrypto.unlock(pwd);
          
          // Load encrypted files
          await window.passwordsModule.loadCredentials();
          await window.notesModule.loadNotes();

          this.showToast("Vault successfully decrypted.", "success");
          this.logActivity("system", "Vault unlocked successfully.");
          this.unlockUI();
        } catch (err) {
          this.showToast(err.message, "danger");
          btn.disabled = false;
          btn.innerHTML = '<i data-lucide="unlock"></i> Decrypt Vault';
          lucide.createIcons();
        }
      }, 300);
    });

    // Reset Vault button on Lock screen
    document.getElementById('btn-reset-entire-vault').addEventListener('click', () => {
      if (confirm("WARNING: This will completely wipe all saved credentials and daily note journals. This action cannot be undone. Are you sure you wish to wipe the vault?")) {
        window.vaultCrypto.resetVault();
        this.showToast("Vault has been wiped and reset.", "warning");
        location.reload();
      }
    });

    // Lock Vault buttons
    document.getElementById('btn-lock-vault-header').addEventListener('click', () => this.lockVault());
    document.getElementById('btn-settings-reset-vault').addEventListener('click', () => {
      if (confirm("WARNING: This will completely wipe all saved credentials and daily note journals. This action cannot be undone. Are you sure you wish to wipe the vault?")) {
        window.vaultCrypto.resetVault();
        this.showToast("Vault data deleted.", "danger");
        location.reload();
      }
    });
  }

  // Update UI into Unlocked State
  unlockUI() {
    document.getElementById('lock-screen').style.opacity = '0';
    document.getElementById('lock-screen').style.pointerEvents = 'none';
    
    // Reset forms
    document.getElementById('setup-password').value = '';
    document.getElementById('setup-password-confirm').value = '';
    document.getElementById('unlock-password').value = '';
    
    // Enable lock button spinner reset
    const btn = document.getElementById('btn-unlock-vault');
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="unlock"></i> Decrypt Vault';
    lucide.createIcons();

    // Load dashboard stats and items
    this.changeView('dashboard');
    this.resetIdleTimer();
  }

  // Lock Vault
  lockVault() {
    window.vaultCrypto.lock();
    window.passwordsModule.credentials = [];
    window.notesModule.notes = [];
    this.activityLog = [];

    // Hide application ui with Lock screen overlay
    document.getElementById('lock-screen').style.opacity = '1';
    document.getElementById('lock-screen').style.pointerEvents = 'all';

    // Clear active UI visual states
    document.getElementById('credentials-display-grid').innerHTML = '';
    document.getElementById('journal-sidebar-notes-list').innerHTML = '';
    document.getElementById('note-editor-title').value = '';
    document.getElementById('note-editor-textarea').value = '';

    // Show setup screen if deleted
    if (!window.vaultCrypto.isInitialized()) {
      document.getElementById('setup-mode-section').style.display = 'block';
      document.getElementById('unlock-mode-section').style.display = 'none';
    } else {
      document.getElementById('setup-mode-section').style.display = 'none';
      document.getElementById('unlock-mode-section').style.display = 'block';
    }

    this.showToast("Vault locked. Memory cache flushed.", "info");
    if (this.idleTimer) clearTimeout(this.idleTimer);
  }

  // Setup Event Listeners for inputs, dialog forms, buttons
  setupGlobalEventListeners() {
    // Add/Edit Credentials Modals
    document.getElementById('btn-open-add-password-modal').addEventListener('click', () => {
      document.getElementById('password-modal-title').innerText = "Add Credential";
      document.getElementById('pwd-edit-id').value = '';
      document.getElementById('pwd-title').value = '';
      document.getElementById('pwd-username').value = '';
      document.getElementById('pwd-password').value = '';
      document.getElementById('pwd-category').value = 'personal';
      document.getElementById('pwd-website-url').value = '';
      document.getElementById('generated-pwd-output').innerText = 'Click generate...';
      this.openModal('password-modal');
    });

    document.getElementById('btn-close-password-modal').addEventListener('click', () => this.closeModal('password-modal'));
    document.getElementById('btn-cancel-password-modal').addEventListener('click', () => this.closeModal('password-modal'));
    document.getElementById('password-form').addEventListener('submit', (e) => window.passwordsModule.saveCredentialForm(e));

    // Password generator triggers in form
    document.getElementById('btn-generate-password-gen').addEventListener('click', () => {
      const len = parseInt(document.getElementById('gen-length-slider').value);
      const upper = document.getElementById('gen-opt-upper').checked;
      const lower = document.getElementById('gen-opt-lower').checked;
      const num = document.getElementById('gen-opt-num').checked;
      const sym = document.getElementById('gen-opt-sym').checked;

      const newPass = window.passwordsModule.generatePassword(len, upper, lower, num, sym);
      
      const out = document.getElementById('generated-pwd-output');
      out.innerText = newPass || 'Configure options...';
      
      // Update generator bar strength visual
      const strength = window.passwordsModule.calculateStrength(newPass);
      const fillBar = document.getElementById('gen-strength-fill');
      fillBar.style.width = `${strength.score}%`;
      
      fillBar.style.backgroundColor = 
        strength.label === 'Strong' ? 'var(--success)' : 
        strength.label === 'Medium' ? 'var(--warning)' : 'var(--danger)';
    });

    document.getElementById('gen-length-slider').addEventListener('input', (e) => {
      document.getElementById('gen-length-val').innerText = e.target.value;
    });

    document.getElementById('btn-apply-generated-password').addEventListener('click', () => {
      const generated = document.getElementById('generated-pwd-output').innerText;
      if (generated !== 'Click generate...' && generated !== 'Configure options...') {
        document.getElementById('pwd-password').value = generated;
        this.showToast("Generated password applied.", "info");
      }
    });

    // Journal events
    document.getElementById('btn-save-note').addEventListener('click', () => window.notesModule.saveCurrentNote());
    document.getElementById('btn-delete-note').addEventListener('click', () => window.notesModule.deleteCurrentNote());
    document.getElementById('btn-toggle-editor-preview').addEventListener('click', () => window.notesModule.togglePreviewMode());

    // Search bar hooks (handles both Credential & note filtering based on current panel view)
    const searchInput = document.getElementById('global-search-input');
    searchInput.addEventListener('input', (e) => {
      const term = e.target.value;
      if (this.currentView === 'passwords') {
        window.passwordsModule.activeSearch = term;
        window.passwordsModule.renderCredentials();
      } else if (this.currentView === 'notes') {
        // Simple search query matching for journal sidebar lists
        const items = document.querySelectorAll('.note-sidebar-item');
        items.forEach(item => {
          const title = item.querySelector('.note-sidebar-title').innerText.toLowerCase();
          const snippet = item.querySelector('.note-sidebar-snippet').innerText.toLowerCase();
          if (title.includes(term.toLowerCase()) || snippet.includes(term.toLowerCase())) {
            item.style.display = 'block';
          } else {
            item.style.display = 'none';
          }
        });
      }
    });

    // Session activity listener hooks to refresh idle timers
    ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'].forEach(eventName => {
      document.addEventListener(eventName, () => this.resetIdleTimer(), true);
    });
  }

  // Idle Timer / Autolock logic
  resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    
    // Do not set timers if the vault is locked
    if (!window.vaultCrypto || !window.vaultCrypto.isUnlocked()) return;

    this.idleTimer = setTimeout(() => {
      this.logActivity("system", "Inactivity timeout lock triggered.");
      this.lockVault();
      this.showToast("Vault automatically locked due to inactivity.", "warning");
    }, this.idleTimeoutMinutes * 60 * 1000);
  }

  // Modal Visibility Utility
  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active-modal');
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active-modal');
    }
  }

  // Dynamic Toast Notifications
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-notification-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    // Choose icon base on alert type
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'warning') icon = 'alert-triangle';
    if (type === 'danger') icon = 'shield-alert';

    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    lucide.createIcons();

    // Animate out and remove
    setTimeout(() => {
      toast.style.animation = 'slideInRight 0.3s reverse forwards';
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  // Log user activity for session list
  logActivity(category, message) {
    const log = {
      category, // 'password', 'note', 'system'
      message,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
    this.activityLog.unshift(log); // Add to beginning of array
    
    // Limit to 6 items
    if (this.activityLog.length > 6) {
      this.activityLog.pop();
    }

    if (this.currentView === 'dashboard') {
      this.renderRecentActivities();
    }
  }

  // Update Activity UI on Dashboard
  renderRecentActivities() {
    const container = document.getElementById('dashboard-recent-activity');
    if (!container) return;

    if (this.activityLog.length === 0) {
      container.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">No recent activities logged in this session.</p>`;
      return;
    }

    container.innerHTML = '';
    this.activityLog.forEach(log => {
      let icon = 'info';
      let badgeClass = 'activity-badge';
      
      if (log.category === 'password') {
        icon = 'key-round';
        badgeClass += ' password';
      } else if (log.category === 'note') {
        icon = 'notebook-pen';
        badgeClass += ' note';
      }

      const item = document.createElement('div');
      item.className = 'recent-activity-item';
      item.innerHTML = `
        <div class="activity-icon-text">
          <div class="${badgeClass}">
            <i data-lucide="${icon}" style="width: 14px; height: 14px;"></i>
          </div>
          <div class="activity-details">
            <span class="activity-title">${log.message}</span>
            <span class="activity-meta">${log.time}</span>
          </div>
        </div>
      `;
      container.appendChild(item);
    });

    lucide.createIcons();
  }

  // Refresh and calculate Statistics on Dashboard
  updateStats() {
    // Total Passwords
    const loginCount = window.passwordsModule.credentials.length;
    document.getElementById('stat-logins-count').innerText = loginCount;

    // Total Notes
    const noteCount = window.notesModule.notes.length;
    document.getElementById('stat-notes-count').innerText = noteCount;

    // Today's Mood Reflection Status
    const todayStr = this.formatDateString(new Date());
    const todayNote = window.notesModule.notes.find(n => n.date === todayStr);
    
    const moodDisplay = document.getElementById('stat-current-mood');
    if (todayNote) {
      const emoji = window.notesModule.getMoodEmoji(todayNote.mood);
      moodDisplay.innerText = `${emoji} ${todayNote.mood.toUpperCase()}`;
    } else {
      moodDisplay.innerText = 'Not Logged';
    }

    // Passwords Security metrics
    const metrics = window.passwordsModule.getSecurityMetrics();
    
    // Update percentage display text
    document.getElementById('stat-vault-score').innerText = `${metrics.percent}%`;
    document.getElementById('security-health-percent').innerText = `${metrics.percent}%`;
    
    // Update verbose labels
    document.getElementById('health-verdict-title').innerText = metrics.label;
    document.getElementById('health-verdict-subtitle').innerText = metrics.subtitle;

    // Update Circular SVG dashoffset
    const circle = document.getElementById('security-health-circle');
    if (circle) {
      // 408 is stroke-dasharray (circumference of circle r=65)
      // 0% -> 408 dashoffset. 100% -> 0 dashoffset
      const offset = 408 - (408 * metrics.percent) / 100;
      circle.style.strokeDashoffset = offset;

      // Color coding active ring
      circle.style.stroke = 
        metrics.percent >= 90 ? 'var(--success)' :
        metrics.percent >= 60 ? 'var(--warning)' : 'var(--danger)';
    }

    // Refresh Recent Activity List UI
    this.renderRecentActivities();
  }
}

// Instantiate globally and load application
window.appState = new AppState();
window.addEventListener('DOMContentLoaded', () => {
  window.appState.init();
});
