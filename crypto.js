/**
 * VaultFlow Client-Side Cryptographic Engine
 * Uses Web Crypto API for PBKDF2 key derivation and AES-GCM (256-bit) encryption/decryption.
 * Master password is never stored; only a verification block is saved.
 */

class VaultCrypto {
  constructor() {
    this.sessionKey = null; // Stored only in memory during session
    this.storagePrefix = 'vaultflow_';
  }

  // Helper conversions
  arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  base64ToArrayBuffer(base64) {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  // Derive PBKDF2 key from Master Password
  async deriveKey(masterPassword, salt) {
    const encoder = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      encoder.encode(masterPassword),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );

    return await window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: salt,
        iterations: 100000,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  // Check if a vault is already initialized
  isInitialized() {
    return localStorage.getItem(this.storagePrefix + 'init') !== null;
  }

  // Initialize a new vault
  async initialize(masterPassword) {
    if (this.isInitialized()) {
      throw new Error("Vault is already initialized. Please unlock it instead.");
    }

    // Generate random PBKDF2 salt (16 bytes) and AES-GCM IV (12 bytes)
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    // Derive key
    const key = await this.deriveKey(masterPassword, salt);

    // Encrypt verification string to check correctness later
    const verificationStr = "VaultFlowVerified";
    const encoder = new TextEncoder();
    const ciphertextBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      key,
      encoder.encode(verificationStr)
    );

    // Save configuration to localStorage
    localStorage.setItem(this.storagePrefix + 'init', 'true');
    localStorage.setItem(this.storagePrefix + 'salt', this.arrayBufferToBase64(salt));
    localStorage.setItem(this.storagePrefix + 'verification_iv', this.arrayBufferToBase64(iv));
    localStorage.setItem(this.storagePrefix + 'verification_payload', this.arrayBufferToBase64(ciphertextBuffer));

    // Cache the session key
    this.sessionKey = key;
    return true;
  }

  // Unlock the vault
  async unlock(masterPassword) {
    if (!this.isInitialized()) {
      throw new Error("Vault has not been initialized yet.");
    }

    try {
      const salt = new Uint8Array(this.base64ToArrayBuffer(localStorage.getItem(this.storagePrefix + 'salt')));
      const iv = new Uint8Array(this.base64ToArrayBuffer(localStorage.getItem(this.storagePrefix + 'verification_iv')));
      const payload = this.base64ToArrayBuffer(localStorage.getItem(this.storagePrefix + 'verification_payload'));

      // Derive key from input password and saved salt
      const key = await this.deriveKey(masterPassword, salt);

      // Attempt to decrypt verification payload
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        payload
      );

      const decoder = new TextDecoder();
      const verificationStr = decoder.decode(decryptedBuffer);

      if (verificationStr === "VaultFlowVerified") {
        this.sessionKey = key;
        return true;
      } else {
        throw new Error("Invalid password");
      }
    } catch (e) {
      this.sessionKey = null;
      throw new Error("Incorrect master password. Could not decrypt vault.");
    }
  }

  // Lock the vault (flush session key)
  lock() {
    this.sessionKey = null;
  }

  // Check if vault is currently unlocked
  isUnlocked() {
    return this.sessionKey !== null;
  }

  // Encrypt plaintext with the session key
  async encrypt(plaintext) {
    if (!this.isUnlocked()) {
      throw new Error("Vault is locked. Cannot encrypt.");
    }

    const encoder = new TextEncoder();
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    
    const ciphertextBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      this.sessionKey,
      encoder.encode(plaintext)
    );

    return {
      ciphertext: this.arrayBufferToBase64(ciphertextBuffer),
      iv: this.arrayBufferToBase64(iv)
    };
  }

  // Decrypt ciphertext with the session key
  async decrypt(ciphertext, iv) {
    if (!this.isUnlocked()) {
      throw new Error("Vault is locked. Cannot decrypt.");
    }

    const ciphertextBuffer = this.base64ToArrayBuffer(ciphertext);
    const ivBuffer = this.base64ToArrayBuffer(iv);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
      this.sessionKey,
      ciphertextBuffer
    );

    const decoder = new TextDecoder();
    return decoder.decode(decryptedBuffer);
  }

  // Clear everything (Reset Vault)
  resetVault() {
    const keys = Object.keys(localStorage);
    for (let key of keys) {
      if (key.startsWith(this.storagePrefix)) {
        localStorage.removeItem(key);
      }
    }
    this.sessionKey = null;
  }
}

// Export a single global instance
window.vaultCrypto = new VaultCrypto();
