/**
 * VaultFlow Password Vault Module
 * Manages loading, saving, rendering, searching, and generating passwords.
 */

class PasswordsModule {
  constructor() {
    this.credentials = []; // Decrypted credentials held in memory
    this.activeCategory = 'all';
    this.activeSearch = '';
  }

  // Load and decrypt credentials from localStorage
  async loadCredentials() {
    try {
      const encryptedBlob = localStorage.getItem('vaultflow_credentials_blob');
      if (!encryptedBlob) {
        this.credentials = [];
        return;
      }

      const { ciphertext, iv } = JSON.parse(encryptedBlob);
      const decryptedData = await window.vaultCrypto.decrypt(ciphertext, iv);
      this.credentials = JSON.parse(decryptedData);
    } catch (e) {
      console.error("Failed to decrypt credentials:", e);
      this.credentials = [];
      appState.showToast("Failed to load secure credentials. Please relock/unlock.", "danger");
    }
  }

  // Encrypt and save credentials to localStorage
  async saveCredentials() {
    if (!window.vaultCrypto.isUnlocked()) return;

    try {
      const plaintext = JSON.stringify(this.credentials);
      const encrypted = await window.vaultCrypto.encrypt(plaintext);
      localStorage.setItem('vaultflow_credentials_blob', JSON.stringify(encrypted));
    } catch (e) {
      console.error("Failed to encrypt credentials:", e);
      appState.showToast("Failed to save credentials securely.", "danger");
    }
  }

  // Calculate Password Strength (Entropy based)
  calculateStrength(password) {
    if (!password) return { score: 0, label: 'Weak', class: 'strength-weak' };

    let poolSize = 0;
    if (/[a-z]/.test(password)) poolSize += 26;
    if (/[A-Z]/.test(password)) poolSize += 26;
    if (/[0-9]/.test(password)) poolSize += 10;
    if (/[^a-zA-Z0-9]/.test(password)) poolSize += 32;

    if (poolSize === 0) return { score: 0, label: 'Weak', class: 'strength-weak' };

    const entropy = password.length * Math.log2(poolSize);

    if (entropy < 40) {
      return { score: 33, label: 'Weak', class: 'strength-weak' };
    } else if (entropy < 65) {
      return { score: 66, label: 'Medium', class: 'strength-medium' };
    } else {
      return { score: 100, label: 'Strong', class: 'strength-strong' };
    }
  }

  // Generate secure random password
  generatePassword(length, useUpper, useLower, useNumbers, useSymbols) {
    const uppercaseChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const lowercaseChars = "abcdefghijklmnopqrstuvwxyz";
    const numberChars = "0123456789";
    const symbolChars = "!@#$%^&*()_+-=[]{}|;:,.<>?";

    let charset = "";
    let mandatoryChars = [];

    if (useUpper) {
      charset += uppercaseChars;
      mandatoryChars.push(uppercaseChars[Math.floor(window.crypto.getRandomValues(new Uint32Array(1))[0] % uppercaseChars.length)]);
    }
    if (useLower) {
      charset += lowercaseChars;
      mandatoryChars.push(lowercaseChars[Math.floor(window.crypto.getRandomValues(new Uint32Array(1))[0] % lowercaseChars.length)]);
    }
    if (useNumbers) {
      charset += numberChars;
      mandatoryChars.push(numberChars[Math.floor(window.crypto.getRandomValues(new Uint32Array(1))[0] % numberChars.length)]);
    }
    if (useSymbols) {
      charset += symbolChars;
      mandatoryChars.push(symbolChars[Math.floor(window.crypto.getRandomValues(new Uint32Array(1))[0] % symbolChars.length)]);
    }

    if (charset === "") return "";

    let password = [];
    // Add mandatory characters first to ensure complexity settings are satisfied
    for (let i = 0; i < mandatoryChars.length; i++) {
      password.push(mandatoryChars[i]);
    }

    // Fill remaining characters
    const randomArray = new Uint32Array(length - password.length);
    window.crypto.getRandomValues(randomArray);
    
    for (let i = 0; i < randomArray.length; i++) {
      password.push(charset[randomArray[i] % charset.length]);
    }

    // Shuffle characters using Fisher-Yates
    for (let i = password.length - 1; i > 0; i--) {
      const j = window.crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      const temp = password[i];
      password[i] = password[j];
      password[j] = temp;
    }

    return password.join("");
  }

  // Render credentials card list
  renderCredentials() {
    const grid = document.getElementById('credentials-display-grid');
    if (!grid) return;

    grid.innerHTML = '';

    const filtered = this.credentials.filter(cred => {
      // Category filter
      const matchesCategory = this.activeCategory === 'all' || cred.category === this.activeCategory;
      
      // Search filter
      const searchLower = this.activeSearch.toLowerCase();
      const matchesSearch = !this.activeSearch || 
        cred.title.toLowerCase().includes(searchLower) ||
        cred.username.toLowerCase().includes(searchLower) ||
        (cred.websiteUrl && cred.websiteUrl.toLowerCase().includes(searchLower));

      return matchesCategory && matchesSearch;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--text-muted);">
          <i data-lucide="shield-alert" style="width: 48px; height: 48px; margin-bottom: 1rem;"></i>
          <p>No credentials found matching your selection.</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    filtered.forEach((cred) => {
      const initial = cred.title.charAt(0).toUpperCase();
      const strength = this.calculateStrength(cred.password);
      
      const card = document.createElement('div');
      card.className = 'glass-card credential-card';
      card.innerHTML = `
        <div class="card-header-sec">
          <div class="credential-logo-info">
            <div class="credential-initial-icon">${initial}</div>
            <div class="credential-title-container">
              <span class="credential-name">${cred.title}</span>
              <span class="credential-category-badge">${cred.category}</span>
            </div>
          </div>
          <div style="display:flex; gap:0.25rem;">
            <button class="btn-tiny" onclick="passwordsModule.editCredential('${cred.id}')" title="Edit"><i data-lucide="edit"></i></button>
            <button class="btn-tiny" onclick="passwordsModule.deleteCredential('${cred.id}')" style="color:var(--danger);" title="Delete"><i data-lucide="trash-2"></i></button>
          </div>
        </div>

        <div class="credential-fields">
          <div class="field-group">
            <div class="field-val-container">
              <span class="field-lbl">Username / Email</span>
              <span class="field-val" id="val-user-${cred.id}">${cred.username}</span>
            </div>
            <div class="field-actions">
              <button class="btn-tiny" onclick="passwordsModule.copyField('val-user-${cred.id}', 'Username')" title="Copy Username"><i data-lucide="copy"></i></button>
            </div>
          </div>

          <div class="field-group">
            <div class="field-val-container">
              <span class="field-lbl">Password</span>
              <span class="field-val" id="val-pass-${cred.id}" style="-webkit-text-security: disc; font-family: monospace;">••••••••••••</span>
            </div>
            <div class="field-actions">
              <button class="btn-tiny" onclick="passwordsModule.togglePasswordVisibility('${cred.id}', '${cred.password.replace(/'/g, "\\'")}')" id="btn-toggle-vis-${cred.id}" title="Show Password"><i data-lucide="eye"></i></button>
              <button class="btn-tiny" onclick="passwordsModule.copyRawValue('${cred.password.replace(/'/g, "\\'")}', 'Password')" title="Copy Password"><i data-lucide="copy"></i></button>
            </div>
          </div>

          ${cred.websiteUrl ? `
          <div class="field-group">
            <div class="field-val-container">
              <span class="field-lbl">Website URL</span>
              <span class="field-val"><a href="${cred.websiteUrl}" target="_blank" style="color: var(--accent);">${cred.websiteUrl}</a></span>
            </div>
            <div class="field-actions">
              <button class="btn-tiny" onclick="passwordsModule.copyRawValue('${cred.websiteUrl.replace(/'/g, "\\'")}', 'Website Link')" title="Copy Link"><i data-lucide="copy"></i></button>
            </div>
          </div>` : ''}
        </div>

        <div class="credential-footer-actions">
          <span class="strength-tag ${strength.class}">
            <span class="strength-dot"></span> ${strength.label}
          </span>
          <span style="font-size: 0.75rem; color: var(--text-muted);">Strength score: ${strength.score}%</span>
        </div>
      `;
      grid.appendChild(card);
    });

    lucide.createIcons();
  }

  // Copy element text content
  copyField(elementId, label) {
    const text = document.getElementById(elementId).innerText;
    this.copyRawValue(text, label);
  }

  // Copy raw string to clipboard
  copyRawValue(text, label) {
    navigator.clipboard.writeText(text).then(() => {
      appState.showToast(`${label} copied to clipboard!`, "success");
    }).catch(err => {
      appState.showToast("Failed to copy text.", "danger");
    });
  }

  // Toggle visual security style for password
  togglePasswordVisibility(id, rawPassword) {
    const field = document.getElementById(`val-pass-${id}`);
    const button = document.getElementById(`btn-toggle-vis-${id}`);
    
    if (field.style.webkitTextSecurity === 'none') {
      field.style.webkitTextSecurity = 'disc';
      field.style.fontFamily = 'monospace';
      field.innerText = '••••••••••••';
      button.innerHTML = '<i data-lucide="eye"></i>';
    } else {
      field.style.webkitTextSecurity = 'none';
      field.style.fontFamily = 'inherit';
      field.innerText = rawPassword;
      button.innerHTML = '<i data-lucide="eye-off"></i>';
    }
    lucide.createIcons();
  }

  // Filter categories
  setCategoryFilter(category) {
    this.activeCategory = category;
    
    // Update button states
    const btns = document.querySelectorAll('.filter-btn');
    btns.forEach(btn => {
      if (btn.innerText.toLowerCase().includes(category) || (category === 'all' && btn.innerText.includes('All'))) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    this.renderCredentials();
  }

  // Add/Edit credential submit
  async saveCredentialForm(event) {
    event.preventDefault();

    const idInput = document.getElementById('pwd-edit-id').value;
    const title = document.getElementById('pwd-title').value;
    const username = document.getElementById('pwd-username').value;
    const password = document.getElementById('pwd-password').value;
    const category = document.getElementById('pwd-category').value;
    const websiteUrl = document.getElementById('pwd-website-url').value;

    if (idInput) {
      // Edit existing
      const index = this.credentials.findIndex(c => c.id === idInput);
      if (index !== -1) {
        this.credentials[index] = {
          ...this.credentials[index],
          title, username, password, category, websiteUrl
        };
        appState.showToast("Credential updated successfully.", "success");
        appState.logActivity("password", `Updated credential: ${title}`);
      }
    } else {
      // Add new
      const newCred = {
        id: window.crypto.randomUUID ? window.crypto.randomUUID() : Math.random().toString(36).substring(2, 11),
        title, username, password, category, websiteUrl,
        createdAt: new Date().toISOString()
      };
      this.credentials.push(newCred);
      appState.showToast("New credential saved.", "success");
      appState.logActivity("password", `Created login for ${title}`);
    }

    await this.saveCredentials();
    this.renderCredentials();
    appState.closeModal('password-modal');
    appState.updateStats();
  }

  // Open modal in edit mode
  editCredential(id) {
    const cred = this.credentials.find(c => c.id === id);
    if (!cred) return;

    document.getElementById('password-modal-title').innerText = "Edit Credential";
    document.getElementById('pwd-edit-id').value = cred.id;
    document.getElementById('pwd-title').value = cred.title;
    document.getElementById('pwd-username').value = cred.username;
    document.getElementById('pwd-password').value = cred.password;
    document.getElementById('pwd-category').value = cred.category;
    document.getElementById('pwd-website-url').value = cred.websiteUrl || '';

    // Reset generator preview
    document.getElementById('generated-pwd-output').innerText = 'Click generate...';

    appState.openModal('password-modal');
  }

  // Delete credential
  async deleteCredential(id) {
    const cred = this.credentials.find(c => c.id === id);
    if (!cred) return;

    if (confirm(`Are you sure you want to delete the login for ${cred.title}?`)) {
      this.credentials = this.credentials.filter(c => c.id !== id);
      await this.saveCredentials();
      this.renderCredentials();
      appState.updateStats();
      appState.showToast("Credential deleted.", "warning");
      appState.logActivity("password", `Deleted login: ${cred.title}`);
    }
  }

  // Calculate percentage of passwords that are strong
  getSecurityMetrics() {
    if (this.credentials.length === 0) return { percent: 100, label: 'Strong Security', subtitle: 'No credentials saved yet.' };

    let strongCount = 0;
    let weakCount = 0;
    
    this.credentials.forEach(cred => {
      const strength = this.calculateStrength(cred.password);
      if (strength.label === 'Strong') strongCount++;
      if (strength.label === 'Weak') weakCount++;
    });

    const percent = Math.round((strongCount / this.credentials.length) * 100);
    
    let label = 'Moderate Security';
    let subtitle = `${weakCount} weak passwords found. Upgrade them to improve strength.`;

    if (percent === 100) {
      label = 'Excellent Security';
      subtitle = 'All passwords meet strong complexity standards.';
    } else if (percent >= 70) {
      label = 'Healthy Security';
      subtitle = 'Most of your passwords are secure. Keep it up!';
    } else if (percent < 40) {
      label = 'Vulnerable Vault';
      subtitle = 'Warning: Many passwords are weak or short.';
    }

    return { percent, label, subtitle };
  }
}

// Instantiate globally
window.passwordsModule = new PasswordsModule();
