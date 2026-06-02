/**
 * VaultFlow Daily Notes & Calendar Journal Module
 * Manages calendar generation, daily note CRUD, markdown preview rendering, and templates.
 */

class NotesModule {
  constructor() {
    this.notes = []; // Decrypted journal notes held in memory: [{date: 'YYYY-MM-DD', title: '', content: '', mood: ''}]
    
    // Default active date is today (local time YYYY-MM-DD)
    const today = new Date();
    this.activeDate = this.formatDateString(today);
    
    // Calendar view state (starts at current month)
    this.calendarMonth = today.getMonth();
    this.calendarYear = today.getFullYear();
    
    this.activeMood = 'calm'; // Default mood
    this.isPreviewMode = false;
  }

  // Load and decrypt notes from localStorage
  async loadNotes() {
    try {
      const encryptedBlob = localStorage.getItem('vaultflow_notes_blob');
      if (!encryptedBlob) {
        this.notes = [];
        return;
      }

      const { ciphertext, iv } = JSON.parse(encryptedBlob);
      const decryptedData = await window.vaultCrypto.decrypt(ciphertext, iv);
      this.notes = JSON.parse(decryptedData);
    } catch (e) {
      console.error("Failed to decrypt notes:", e);
      this.notes = [];
      appState.showToast("Failed to load encrypted notes. Please relock/unlock.", "danger");
    }
  }

  // Encrypt and save notes to localStorage
  async saveNotes() {
    if (!window.vaultCrypto.isUnlocked()) return;

    try {
      const plaintext = JSON.stringify(this.notes);
      const encrypted = await window.vaultCrypto.encrypt(plaintext);
      localStorage.setItem('vaultflow_notes_blob', JSON.stringify(encrypted));
    } catch (e) {
      console.error("Failed to encrypt notes:", e);
      appState.showToast("Failed to save notes securely.", "danger");
    }
  }

  // Format Date object to YYYY-MM-DD
  formatDateString(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // Format date to human-readable string: Tuesday, June 2nd, 2026
  getReadableDate(dateStr) {
    const parts = dateStr.split('-');
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    
    const dayName = days[date.getDay()];
    const monthName = months[date.getMonth()];
    const dayNum = date.getDate();
    
    let suffix = 'th';
    if (dayNum === 1 || dayNum === 21 || dayNum === 31) suffix = 'st';
    else if (dayNum === 2 || dayNum === 22) suffix = 'nd';
    else if (dayNum === 3 || dayNum === 23) suffix = 'rd';

    return `${dayName}, ${monthName} ${dayNum}${suffix}, ${date.getFullYear()}`;
  }

  // Mood mappings
  getMoodEmoji(mood) {
    const moods = {
      happy: '😊',
      calm: '😌',
      tired: '🥱',
      sad: '😢',
      stressed: '🤯'
    };
    return moods[mood.toLowerCase()] || '📝';
  }

  // Initialize view: calendar & loaded note
  init() {
    this.renderCalendar();
    this.renderNotesList();
    this.loadNoteIntoEditor(this.activeDate);
    this.setupMoodListeners();
    this.setupFormattingListeners();
  }

  // Setup visual listeners for mood buttons
  setupMoodListeners() {
    const btns = document.querySelectorAll('.mood-emoji-btn');
    btns.forEach(btn => {
      btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('selected-mood'));
        btn.classList.add('selected-mood');
        this.activeMood = btn.getAttribute('data-mood');
      });
    });
  }

  // Load a specific date's note into the editor pane
  loadNoteIntoEditor(dateStr) {
    this.activeDate = dateStr;
    this.isPreviewMode = false;
    
    // Toggle UI display back to text mode (not preview)
    const previewDiv = document.getElementById('note-editor-preview');
    const textDiv = document.getElementById('note-editor-textarea');
    const previewBtn = document.getElementById('btn-toggle-editor-preview');
    
    if (previewDiv && textDiv && previewBtn) {
      previewDiv.style.display = 'none';
      textDiv.style.display = 'block';
      previewBtn.innerHTML = '<i data-lucide="eye"></i> Preview';
      lucide.createIcons();
    }

    const note = this.notes.find(n => n.date === dateStr);
    
    const titleInput = document.getElementById('note-editor-title');
    const textarea = document.getElementById('note-editor-textarea');
    const dateDisplay = document.getElementById('note-editor-date-text');

    if (dateDisplay) {
      dateDisplay.innerText = this.getReadableDate(dateStr);
    }

    if (note) {
      // Existing note found
      titleInput.value = note.title;
      textarea.value = note.content;
      this.activeMood = note.mood || 'calm';
      
      // Update selected mood emoji button
      const btns = document.querySelectorAll('.mood-emoji-btn');
      btns.forEach(btn => {
        if (btn.getAttribute('data-mood') === this.activeMood) {
          btn.classList.add('selected-mood');
        } else {
          btn.classList.remove('selected-mood');
        }
      });
    } else {
      // Empty template
      titleInput.value = '';
      textarea.value = '';
      this.activeMood = 'calm';
      const btns = document.querySelectorAll('.mood-emoji-btn');
      btns.forEach(btn => {
        if (btn.getAttribute('data-mood') === 'calm') {
          btn.classList.add('selected-mood');
        } else {
          btn.classList.remove('selected-mood');
        }
      });
    }

    // Refresh active calendar selections
    this.renderCalendar();
  }

  // Save current editor state
  async saveCurrentNote() {
    const title = document.getElementById('note-editor-title').value.trim() || 'Untitled Entry';
    const content = document.getElementById('note-editor-textarea').value;

    const existingIndex = this.notes.findIndex(n => n.date === this.activeDate);
    
    if (existingIndex !== -1) {
      this.notes[existingIndex] = {
        date: this.activeDate,
        title,
        content,
        mood: this.activeMood,
        updatedAt: new Date().toISOString()
      };
      appState.showToast("Journal entry updated.", "success");
      appState.logActivity("note", `Updated daily reflection: ${title}`);
    } else {
      this.notes.push({
        date: this.activeDate,
        title,
        content,
        mood: this.activeMood,
        createdAt: new Date().toISOString()
      });
      appState.showToast("Daily note saved.", "success");
      appState.logActivity("note", `Created daily reflection: ${title}`);
    }

    // Sort notes reverse-chronologically by date
    this.notes.sort((a, b) => b.date.localeCompare(a.date));

    await this.saveNotes();
    this.renderCalendar();
    this.renderNotesList();
    appState.updateStats();
  }

  // Delete current note
  async deleteCurrentNote() {
    const index = this.notes.findIndex(n => n.date === this.activeDate);
    if (index === -1) {
      appState.showToast("No saved note exists for this date.", "info");
      return;
    }

    if (confirm(`Wipe the journal entry for ${this.getReadableDate(this.activeDate)}?`)) {
      const note = this.notes[index];
      this.notes.splice(index, 1);
      await this.saveNotes();
      
      appState.showToast("Journal entry deleted.", "warning");
      appState.logActivity("note", `Deleted daily reflection: ${note.title}`);
      
      this.loadNoteIntoEditor(this.activeDate);
      this.renderCalendar();
      this.renderNotesList();
      appState.updateStats();
    }
  }

  // Custom Calendar Builder
  renderCalendar() {
    const cellsContainer = document.getElementById('calendar-grid-cells');
    const headerTitle = document.getElementById('calendar-header-title');
    if (!cellsContainer) return;

    cellsContainer.innerHTML = '';

    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    headerTitle.innerText = `${months[this.calendarMonth]} ${this.calendarYear}`;

    // Add day of week labels
    const daysOfWeek = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    daysOfWeek.forEach(day => {
      const lbl = document.createElement('div');
      lbl.className = 'calendar-day-label';
      lbl.innerText = day;
      cellsContainer.appendChild(lbl);
    });

    const firstDayIndex = new Date(this.calendarYear, this.calendarMonth, 1).getDay();
    const lastDay = new Date(this.calendarYear, this.calendarMonth + 1, 0).getDate();
    const prevLastDay = new Date(this.calendarYear, this.calendarMonth, 0).getDate();

    // Render preceding month padding cells
    for (let x = firstDayIndex; x > 0; x--) {
      const dayNum = prevLastDay - x + 1;
      const cell = document.createElement('div');
      cell.className = 'calendar-cell other-month';
      cell.innerText = dayNum;
      cellsContainer.appendChild(cell);
    }

    // Render active month cells
    for (let i = 1; i <= lastDay; i++) {
      const dateStr = `${this.calendarYear}-${String(this.calendarMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      const cell = document.createElement('div');
      cell.className = 'calendar-cell';
      cell.innerText = i;

      // Check if day matches editor activeDate
      if (dateStr === this.activeDate) {
        cell.classList.add('active-day');
      }

      // Check if day has written note
      const hasNote = this.notes.some(n => n.date === dateStr);
      if (hasNote) {
        cell.classList.add('has-note');
      }

      cell.addEventListener('click', () => {
        this.loadNoteIntoEditor(dateStr);
      });

      cellsContainer.appendChild(cell);
    }

    // Render trailing month padding cells to complete grid
    const totalCells = firstDayIndex + lastDay;
    const remaining = 42 - totalCells; // Standard 6-row calendar grid
    for (let i = 1; i <= remaining; i++) {
      const cell = document.createElement('div');
      cell.className = 'calendar-cell other-month';
      cell.innerText = i;
      cellsContainer.appendChild(cell);
    }
  }

  // Navigate calendar months
  prevMonth() {
    this.calendarMonth--;
    if (this.calendarMonth < 0) {
      this.calendarMonth = 11;
      this.calendarYear--;
    }
    this.renderCalendar();
  }

  nextMonth() {
    this.calendarMonth++;
    if (this.calendarMonth > 11) {
      this.calendarMonth = 0;
      this.calendarYear++;
    }
    this.renderCalendar();
  }

  // Render recent notes in sidebar list selector
  renderNotesList() {
    const list = document.getElementById('journal-sidebar-notes-list');
    if (!list) return;

    list.innerHTML = '';

    if (this.notes.length === 0) {
      list.innerHTML = `
        <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); font-size: 0.8rem;">
          <i data-lucide="notebook" style="width: 32px; height: 32px; margin-bottom: 0.5rem;"></i>
          <p>No journal entries written yet.</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    this.notes.forEach(note => {
      const isSelected = note.date === this.activeDate;
      const emoji = this.getMoodEmoji(note.mood);
      const readableDate = this.getReadableDate(note.date).split(', ')[1]; // E.g. "June 2nd, 2026"
      const snippet = note.content ? note.content.substring(0, 50).replace(/[#*`>-]/g, '') + '...' : 'Empty reflection';

      const item = document.createElement('div');
      item.className = `note-sidebar-item ${isSelected ? 'selected-note' : ''}`;
      item.innerHTML = `
        <div class="note-sidebar-header">
          <span class="note-sidebar-date">${readableDate}</span>
          <span class="note-sidebar-mood">${emoji}</span>
        </div>
        <div class="note-sidebar-title">${note.title || 'Untitled Entry'}</div>
        <div class="note-sidebar-snippet">${snippet}</div>
      `;

      item.addEventListener('click', () => {
        // Sync calendar view month
        const parts = note.date.split('-');
        this.calendarMonth = parseInt(parts[1]) - 1;
        this.calendarYear = parseInt(parts[0]);
        this.loadNoteIntoEditor(note.date);
      });

      list.appendChild(item);
    });
  }

  // Toggle Markdown Preview mode
  togglePreviewMode() {
    const previewDiv = document.getElementById('note-editor-preview');
    const textarea = document.getElementById('note-editor-textarea');
    const btn = document.getElementById('btn-toggle-editor-preview');

    this.isPreviewMode = !this.isPreviewMode;

    if (this.isPreviewMode) {
      previewDiv.innerHTML = this.parseMarkdown(textarea.value);
      textarea.style.display = 'none';
      previewDiv.style.display = 'block';
      btn.innerHTML = '<i data-lucide="edit-3"></i> Edit Mode';
    } else {
      textarea.style.display = 'block';
      previewDiv.style.display = 'none';
      btn.innerHTML = '<i data-lucide="eye"></i> Preview';
    }

    lucide.createIcons();
  }

  // Simple client-side Markdown Regex Parser
  parseMarkdown(md) {
    if (!md.trim()) {
      return "<p style='color: var(--text-muted); font-style: italic; padding: 1rem;'>Start writing to preview details...</p>";
    }

    // Sanitize HTML inputs to prevent XSS
    let html = md
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Replace Markdown headers
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // Blockquotes
    html = html.replace(/^&gt;\s?(.*?)$/gm, '<blockquote>$1</blockquote>');

    // Bold text
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // Italic text
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // Todo lists [ ] and [x]
    html = html.replace(/^-\s?\[\s?\]\s?(.*?)$/gm, '<div style="display:flex; align-items:center; gap:0.5rem; margin: 0.3rem 0;"><input type="checkbox" disabled style="accent-color:var(--accent);"> $1</div>');
    html = html.replace(/^-\s?\[x\]\s?(.*?)$/gm, '<div style="display:flex; align-items:center; gap:0.5rem; margin: 0.3rem 0;"><input type="checkbox" checked disabled style="accent-color:var(--accent);"> <del style="color:var(--text-muted)">$1</del></div>');

    // Bullet lists
    html = html.replace(/^-\s?(?!\[\s?\]|\[x\])(.*?)$/gm, '<li>$1</li>');

    // Wrap consecutive list items
    // Since browser parses <li> blocks natively, we style it in style.css, but standard grouping is safer:
    html = html.replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');

    // Line breaks
    html = html.replace(/\n/g, '<br>');

    return `<div style="padding: 0.5rem;">${html}</div>`;
  }

  // Rich-Text Macro / Formatting helper for Textarea
  setupFormattingListeners() {
    const toolbar = document.getElementById('note-formatting-toolbar');
    if (!toolbar) return;

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('.toolbar-btn');
      if (!btn) return;

      const formatType = btn.getAttribute('data-format');
      const textarea = document.getElementById('note-editor-textarea');
      
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      const selectedText = text.substring(start, end);

      let replacement = '';

      switch(formatType) {
        case 'bold':
          replacement = `**${selectedText || 'bold text'}**`;
          break;
        case 'italic':
          replacement = `*${selectedText || 'italic text'}*`;
          break;
        case 'header1':
          replacement = `\n# ${selectedText || 'Heading 1'}\n`;
          break;
        case 'header2':
          replacement = `\n## ${selectedText || 'Heading 2'}\n`;
          break;
        case 'ul':
          replacement = `\n- ${selectedText || 'List item'}`;
          break;
        case 'quote':
          replacement = `\n> ${selectedText || 'Blockquote'}\n`;
          break;
        case 'template-reflection':
          replacement = `### Today's Reflections\n1. What went well today? \n- \n\n2. What challenges did I face? \n- \n\n3. What am I grateful for? \n- \n\n### Mind State\n- `;
          break;
        case 'template-tasks':
          replacement = `### Secure Task Checklist\n- [ ] Task item 1\n- [ ] Task item 2\n- [ ] Task item 3`;
          break;
      }

      textarea.value = text.substring(0, start) + replacement + text.substring(end);
      textarea.focus();
      
      // Set cursor position back inside
      const offset = start + replacement.length;
      textarea.setSelectionRange(offset, offset);
    });
  }
}

// Instantiate globally
window.notesModule = new NotesModule();
