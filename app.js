/* ==========================================================================
   Personal Tasks & Schedule Dashboard — Application Logic (Phase 1 Local)
   ========================================================================== */

(() => {
  'use strict';

  const APP_VERSION = '10';
  const STORAGE_KEY = 'personal_tasks_dashboard_v1';
  const GOOGLE_META_KEY = 'personal_dashboard_google_meta_v1';
  const LOCAL_OVERVIEW_LAYOUT_KEY = 'personal_dashboard_local_overview_layout_v1';
  const RECENT_COLORS_KEY = 'personal_dashboard_recent_colors_v1';
  const MAX_RECENT_COLORS = 8;
  const AUTO_SYNC_INTERVAL_MS = 3 * 60 * 1000; // Auto-refresh every 3 minutes
  const START_HOUR = 7;   // 07:00
  const END_HOUR = 23;    // 23:00 (16 hourly rows: 07:00 -> 22:00..23:00)
  const HOUR_HEIGHT = 64; // px per hour (matches --hour-height in CSS)
  const SNAP_MINUTES = 15;
  const MIN_DURATION = 30;

  // Official 24 Google Calendar Palette Colors (single source of truth synced with google-sync.js)
  const DEFAULT_COLOR_PALETTE = [
    { calColorId: '21', eventColorId: null, hex: '#CCA6AC', name: 'רדיקיו' },
    { calColorId: '22', eventColorId: null, hex: '#F691B2', name: 'פריחת הדובדבן' },
    { calColorId: '2',  eventColorId: '4',  hex: '#D06B64', name: 'פלמינגו' },
    { calColorId: '3',  eventColorId: '11', hex: '#F83A22', name: 'עגבנייה' },
    { calColorId: '4',  eventColorId: '6',  hex: '#FA573C', name: 'מנדרינה' },
    { calColorId: '5',  eventColorId: null, hex: '#FF7537', name: 'דלעת' },
    { calColorId: '6',  eventColorId: null, hex: '#FFAD46', name: 'מנגו' },
    { calColorId: '12', eventColorId: '5',  hex: '#FAD165', name: 'בננה' },
    { calColorId: '11', eventColorId: null, hex: '#FBE983', name: 'אתרוג' },
    { calColorId: '10', eventColorId: null, hex: '#B3DC6C', name: 'אבוקדו' },
    { calColorId: '9',  eventColorId: null, hex: '#7BD148', name: 'פיסטוק' },
    { calColorId: '8',  eventColorId: '10', hex: '#16A765', name: 'בזיליקום' },
    { calColorId: '13', eventColorId: '2',  hex: '#92E1C0', name: 'מרווה' },
    { calColorId: '7',  eventColorId: null, hex: '#42D692', name: 'אקליפטוס' },
    { calColorId: '14', eventColorId: '7',  hex: '#9FE1E7', name: 'טווס' },
    { calColorId: '15', eventColorId: null, hex: '#9FC6E7', name: 'קובלט' },
    { calColorId: '17', eventColorId: '1',  hex: '#9A9CFF', name: 'לבנדר' },
    { calColorId: '16', eventColorId: '9',  hex: '#4986E7', name: 'אוכמניות' },
    { calColorId: '18', eventColorId: null, hex: '#B99AFF', name: 'ויסטריה' },
    { calColorId: '24', eventColorId: null, hex: '#A47AE2', name: 'אחלמה' },
    { calColorId: '23', eventColorId: '3',  hex: '#CD74E6', name: 'ענבים' },
    { calColorId: '1',  eventColorId: null, hex: '#AC725E', name: 'קקאו' },
    { calColorId: '19', eventColorId: '8',  hex: '#C2C2C2', name: 'גרפיט' },
    { calColorId: '20', eventColorId: null, hex: '#CABDBF', name: 'לבנה' },
  ];

  const COLOR_PALETTE =
    window.GoogleSync && typeof window.GoogleSync.getPalette === 'function'
      ? window.GoogleSync.getPalette()
      : DEFAULT_COLOR_PALETTE;

  const DEFAULT_SAMPLE_TAGS = [
    { id: 'tag_focus', name: 'פוקוס עמוק', color: '#6366F1' },
    { id: 'tag_quick', name: 'מהיר', color: '#14B8A6' },
    { id: 'tag_call', name: 'טלפון / מייל', color: '#EA7D3A' },
    { id: 'tag_important', name: 'חשוב', color: '#E15B78' },
  ];

  // Uniform Minimalist Line SVG Icons (matching the top bar style)
  const ICONS = {
    calendar: (size = 13) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
    clock: (size = 13) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
    tag: (size = 13) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`,
    checkCircle: (size = 20) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`,
    inbox: (size = 20) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>`,
    layoutGrid: (size = 20) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>`,
    undo: (size = 12) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>`,
    repeat: (size = 11) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>`,
  };

  const RRULE_DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  const DAY_SHORT_HE = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
  const DAY_FULL_HE = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'יום שבת'];
  const MONTH_HE = [
    'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
    'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר',
  ];

  // =========================================================================
  // Utility Functions
  // =========================================================================

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function toDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(date, days) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + days);
    return d;
  }

  function getStartOfWeek(date) {
    // Israeli week starts on Sunday (0)
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = d.getDay();
    d.setDate(d.getDate() - day);
    return d;
  }

  function formatMinutes(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function parseTimeString(timeStr) {
    if (!timeStr || !timeStr.includes(':')) return null;
    const [h, m] = timeStr.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  function formatDurationHe(mins) {
    if (mins < 60) return `${mins} דק׳`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (m === 0) return h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
    if (m === 30 && h === 1) return 'שעה וחצי';
    if (m === 30 && h === 2) return 'שעתיים וחצי';
    return `${h}:${String(m).padStart(2, '0')} שעות`;
  }

  function formatShortScheduleHe(dateKey, startMinutes) {
    const todayKey = toDateKey(new Date());
    const tomorrowKey = toDateKey(addDays(new Date(), 1));
    const timeStr = formatMinutes(startMinutes);
    if (dateKey === todayKey) return `היום, ${timeStr}`;
    if (dateKey === tomorrowKey) return `מחר, ${timeStr}`;
    const d = parseDateKey(dateKey);
    return `${DAY_SHORT_HE[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}, ${timeStr}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || '#466995').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
    const num = parseInt(full, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastTextColor(hex) {
    const clean = (hex || '#466995').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
    const num = parseInt(full, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? '#1e293b' : '#ffffff';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  // =========================================================================
  // Sample Data Factory (Always Anchored to Today / Current Week)
  // =========================================================================

  function createSampleData() {
    const today = new Date();
    const todayKey = toDateKey(today);
    const tomorrowKey = toDateKey(addDays(today, 1));
    const dayAfterKey = toDateKey(addDays(today, 2));
    const yesterdayKey = toDateKey(addDays(today, -1));

    const listWork = 'list_work';
    const listPersonal = 'list_personal';
    const listUrgent = 'list_urgent';
    const listHome = 'list_home';

    return {
      lists: [
        { id: listWork, name: 'עבודה', color: '#4F6DF5', order: 0 },
        { id: listPersonal, name: 'אישי', color: '#2E9E76', order: 1 },
        { id: listUrgent, name: 'דחוף', color: '#E06B58', order: 2 },
        { id: listHome, name: 'בית וסידורים', color: '#D99330', order: 3 },
      ],
      tags: DEFAULT_SAMPLE_TAGS.map((t) => ({ ...t })),
      tasks: [
        {
          id: 'task_1',
          listId: listWork,
          title: 'להכין מצגת לסיכום חודש',
          notes: 'להוסיף את הנתונים המעודכנים מהצוות',
          completed: false,
          durationMinutes: 90,
          scheduledDate: todayKey,
          scheduledStartMinutes: 10 * 60 + 30, // 10:30
          tagIds: ['tag_focus', 'tag_important'],
          order: 0,
        },
        {
          id: 'task_2',
          listId: listWork,
          title: 'לעבור על מיילים ולענות לדנה',
          notes: '',
          completed: false,
          durationMinutes: 45,
          scheduledDate: null,
          scheduledStartMinutes: null,
          tagIds: ['tag_call'],
          order: 1,
        },
        {
          id: 'task_3',
          listId: listWork,
          title: 'לתכנן משימות לשבוע הבא',
          notes: 'רבע שעה של סדר בראש',
          completed: false,
          durationMinutes: 60,
          scheduledDate: tomorrowKey,
          scheduledStartMinutes: 14 * 60, // 14:00
          order: 2,
        },
        {
          id: 'task_4',
          listId: listUrgent,
          title: 'לשלוח אישור לחשבונית החודשית',
          notes: 'לפני סוף היום',
          completed: false,
          durationMinutes: 30,
          scheduledDate: null,
          scheduledStartMinutes: null,
          order: 0,
        },
        {
          id: 'task_5',
          listId: listUrgent,
          title: 'לקבוע תור לרופא שיניים',
          notes: 'להתקשר למרפאה בבוקר',
          completed: false,
          durationMinutes: 30,
          scheduledDate: null,
          scheduledStartMinutes: null,
          order: 1,
        },
        {
          id: 'task_6',
          listId: listPersonal,
          title: 'הליכה רגועה בפארק',
          notes: 'לקחת אוזניות ופודקאסט טוב',
          completed: false,
          durationMinutes: 60,
          scheduledDate: todayKey,
          scheduledStartMinutes: 17 * 60 + 30, // 17:30
          order: 0,
        },
        {
          id: 'task_7',
          listId: listPersonal,
          title: 'לבחור מתנת יום הולדת לרוני',
          notes: 'אולי ספר או שובר לספא',
          completed: false,
          durationMinutes: 45,
          scheduledDate: null,
          scheduledStartMinutes: null,
          order: 1,
        },
        {
          id: 'task_8',
          listId: listPersonal,
          title: 'לקרוא פרק מהספר החדש',
          notes: '',
          completed: true,
          durationMinutes: 30,
          scheduledDate: null,
          scheduledStartMinutes: null,
          order: 2,
        },
        {
          id: 'task_9',
          listId: listHome,
          title: 'הזמנת קניות לשבוע מהסופר',
          notes: 'ירקות, פירות, חלב שיבולת שועל, קפה',
          completed: false,
          durationMinutes: 45,
          scheduledDate: null,
          scheduledStartMinutes: null,
          order: 0,
        },
        {
          id: 'task_10',
          listId: listHome,
          title: 'לאסוף חבילה מהדואר',
          notes: 'פתוח עד 19:00',
          completed: false,
          durationMinutes: 30,
          scheduledDate: dayAfterKey,
          scheduledStartMinutes: 16 * 60, // 16:00
          order: 1,
        },
      ],
      events: [
        {
          id: 'ev_1',
          title: 'ישיבת צוות שבועית',
          date: todayKey,
          startMinutes: 9 * 60, // 09:00
          durationMinutes: 60,
          color: '#5C728A',
          notes: 'זום — קישור ביומן הצוות',
        },
        {
          id: 'ev_2',
          title: 'ארוחת צהריים עם מיכל',
          date: todayKey,
          startMinutes: 13 * 60, // 13:00
          durationMinutes: 60,
          color: '#8463C7',
          notes: 'בית הקפה בפינה',
        },
        {
          id: 'ev_3',
          title: 'פגישת סטטוס פרויקט',
          date: tomorrowKey,
          startMinutes: 10 * 60, // 10:00
          durationMinutes: 90,
          color: '#2B8EAD',
          notes: 'חדר ישיבות 2',
        },
        {
          id: 'ev_4',
          title: 'שיעור פילאטיס',
          date: dayAfterKey,
          startMinutes: 8 * 60 + 30, // 08:30
          durationMinutes: 60,
          color: '#C85A8E',
          notes: 'להביא בקבוק מים',
        },
        {
          id: 'ev_5',
          title: 'שיחת תיאום קצרה',
          date: yesterdayKey,
          startMinutes: 11 * 60, // 11:00
          durationMinutes: 45,
          color: '#5C728A',
          notes: '',
        },
      ],
      ui: {
        activeView: 'overview',
        calendarMode: window.innerWidth <= 600 ? 'day' : 'week',
        activeListId: 'all',
        tipDismissed: false,
        collapsedCompleted: {},
        collapsedLists: {},
        cardWidths: {},
        cardLayout: {},
        tasksPanelWidth: 350,
        tasksPanelCollapsed: false,
        activeTagId: null,
      },
    };
  }

  // =========================================================================
  // State Management
  // =========================================================================

  // Google Sync Runtime State (declared before loadState so saveState never hits TDZ)
  let googleMode = false;
  let googleCalendars = [];
  let googleMeta = loadGoogleMeta();
  let localOverviewLayout = loadLocalOverviewLayout();
  let isSyncingGoogle = false;
  let inFlightWrites = 0;
  const failedWrites = new Set();
  let lastSyncAt = 0;
  let lastResumeCheckAt = 0;
  let autoSyncTimer = null;
  let syncedRangeStart = null;
  let syncedRangeEnd = null;
  let editingCalendarColorId = null;
  let canvasMaxZ = 10;
  let pendingRecurrenceAction = null;
  let editingEventOriginalRRuleStr = '';
  let recentColors = loadRecentColors();
  let cloudPushTimer = null;

  function loadLocalOverviewLayout() {
    try {
      const raw = localStorage.getItem(LOCAL_OVERVIEW_LAYOUT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch (_) {}
    // One-time seamless migration from previous local googleMeta.listMeta so this device keeps its existing layout
    const migrated = {};
    if (googleMeta && googleMeta.listMeta && typeof googleMeta.listMeta === 'object') {
      Object.entries(googleMeta.listMeta).forEach(([listId, meta]) => {
        if (!meta || typeof meta !== 'object') return;
        const entry = {};
        if (typeof meta.collapsed === 'boolean') entry.collapsed = meta.collapsed;
        if (typeof meta.x === 'number') entry.x = meta.x;
        if (typeof meta.y === 'number') entry.y = meta.y;
        if (typeof meta.width === 'number') entry.w = meta.width;
        if (typeof meta.height === 'number') entry.h = meta.height;
        if (typeof meta.z === 'number') entry.z = meta.z;
        if (Object.keys(entry).length > 0) {
          migrated[listId] = entry;
        }
      });
    }
    try {
      if (Object.keys(migrated).length > 0) {
        localStorage.setItem(LOCAL_OVERVIEW_LAYOUT_KEY, JSON.stringify(migrated));
      }
    } catch (_) {}
    return migrated;
  }

  function saveLocalOverviewLayout() {
    if (state && state.ui) {
      const listIds = new Set([
        ...Object.keys(localOverviewLayout || {}),
        ...(state.lists || []).map((l) => l.id),
        ...Object.keys(state.ui.collapsedLists || {}),
        ...Object.keys(state.ui.cardLayout || {}),
        ...Object.keys(state.ui.cardWidths || {}),
      ]);
      listIds.forEach((listId) => {
        const prev = localOverviewLayout[listId] || {};
        const lay = (state.ui.cardLayout && state.ui.cardLayout[listId]) || {};
        const hasCollapsed =
          state.ui.collapsedLists && Object.prototype.hasOwnProperty.call(state.ui.collapsedLists, listId);
        const w =
          typeof lay.w === 'number'
            ? lay.w
            : state.ui.cardWidths && typeof state.ui.cardWidths[listId] === 'number'
              ? state.ui.cardWidths[listId]
              : typeof prev.w === 'number'
                ? prev.w
                : null;
        localOverviewLayout[listId] = {
          collapsed: hasCollapsed ? Boolean(state.ui.collapsedLists[listId]) : Boolean(prev.collapsed),
          x: typeof lay.x === 'number' ? lay.x : typeof prev.x === 'number' ? prev.x : null,
          y: typeof lay.y === 'number' ? lay.y : typeof prev.y === 'number' ? prev.y : null,
          w,
          h: lay.h === null ? null : typeof lay.h === 'number' ? lay.h : typeof prev.h === 'number' ? prev.h : null,
          z: typeof lay.z === 'number' ? lay.z : typeof prev.z === 'number' ? prev.z : null,
        };
      });
    }
    try {
      localStorage.setItem(LOCAL_OVERVIEW_LAYOUT_KEY, JSON.stringify(localOverviewLayout));
    } catch (err) {
      console.warn('Could not persist local overview card layout.', err);
    }
  }

  function loadRecentColors() {
    try {
      const raw = localStorage.getItem(RECENT_COLORS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return arr.filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, MAX_RECENT_COLORS);
        }
      }
    } catch (_) {}
    return [];
  }

  function getOfficialColorId(hex) {
    if (!hex) return null;
    const norm = hex.trim().toLowerCase();
    const match = COLOR_PALETTE.find((c) => c.hex.toLowerCase() === norm);
    return match ? match.calColorId : null;
  }

  function isOfficialPaletteColor(hex) {
    return Boolean(getOfficialColorId(hex));
  }

  function isNativeGoogleEventColor(hex) {
    if (!hex) return false;
    if (window.GoogleSync && typeof window.GoogleSync.findExactEventColorId === 'function') {
      return Boolean(window.GoogleSync.findExactEventColorId(hex));
    }
    const norm = hex.trim().toLowerCase();
    const match = COLOR_PALETTE.find((c) => c.hex.toLowerCase() === norm);
    return Boolean(match && match.eventColorId);
  }

  function getColorDisplayName(hex) {
    if (!hex) return '';
    const norm = hex.trim().toLowerCase();
    const match = COLOR_PALETTE.find((c) => c.hex.toLowerCase() === norm);
    return match ? match.name : 'צבע מותאם אישית';
  }

  function recordRecentColor(hex) {
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return;
    const norm = hex.trim().toLowerCase();
    if (isOfficialPaletteColor(norm)) return; // Official 24 colors are always in the main palette
    recentColors = [norm, ...recentColors.filter((c) => c.toLowerCase() !== norm)].slice(0, MAX_RECENT_COLORS);
    try {
      localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(recentColors));
    } catch (_) {}
    if (isGoogleSession()) {
      saveGoogleMeta(true);
    }
  }

  function saveCustomEventColor(eventKey, hex) {
    if (!eventKey) return;
    if (!googleMeta.eventColors) googleMeta.eventColors = {};
    if (hex && !isNativeGoogleEventColor(hex)) {
      googleMeta.eventColors[eventKey] = hex;
      if (!isOfficialPaletteColor(hex)) {
        recordRecentColor(hex);
      }
    } else {
      delete googleMeta.eventColors[eventKey];
    }
    saveGoogleMeta();
  }

  let state = null;
  let currentDate = new Date(); // Focused date in calendar
  let searchQuery = '';
  let dragState = null; // In-memory drag context for clean cross-area DnD
  let activeDropPreview = null;
  let justResized = false;
  let justDraggedListCard = false;
  let confirmCallback = null;
  let selectedEventColor = COLOR_PALETTE[0].hex;
  let selectedListColor = COLOR_PALETTE[0].hex;
  let selectedTagColor = COLOR_PALETTE[3].hex;
  let editingTaskTagIds = new Set();
  let saveBadgeTimer = null;

  state = loadState();

  function loadGoogleMeta() {
    try {
      const raw = localStorage.getItem(GOOGLE_META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const taskMeta = parsed.taskMeta && typeof parsed.taskMeta === 'object' ? parsed.taskMeta : {};
          // One-time cleanup: clear old auto-defaulted 60m duration on unscheduled tasks
          if ((parsed.metaVersion || 1) < 2) {
            Object.values(taskMeta).forEach((m) => {
              if (m && !m.scheduledDate && m.durationMinutes === 60) {
                m.durationMinutes = null;
              }
            });
          }
          return {
            metaVersion: 2,
            updatedAt: Number(parsed.updatedAt) || 0,
            tags: Array.isArray(parsed.tags) ? parsed.tags : null,
            taskMeta,
            listMeta: parsed.listMeta && typeof parsed.listMeta === 'object' ? parsed.listMeta : {},
            calendarVisibility: parsed.calendarVisibility && typeof parsed.calendarVisibility === 'object' ? parsed.calendarVisibility : {},
            calendarColors: parsed.calendarColors && typeof parsed.calendarColors === 'object' ? parsed.calendarColors : {},
            eventColors: parsed.eventColors && typeof parsed.eventColors === 'object' ? parsed.eventColors : {},
          };
        }
      }
    } catch (_) {}
    return { metaVersion: 2, updatedAt: 0, tags: null, taskMeta: {}, listMeta: {}, calendarVisibility: {}, calendarColors: {}, eventColors: {} };
  }

  function hasLocalCustomizations() {
    if (Object.keys(googleMeta.calendarColors || {}).length > 0) return true;
    if (Object.keys(googleMeta.eventColors || {}).length > 0) return true;
    if (Object.keys(googleMeta.listMeta || {}).length > 0) return true;
    if (recentColors.length > 0) return true;
    if (Array.isArray(googleMeta.tags) && googleMeta.tags.length > 0) {
      const defSig = JSON.stringify(DEFAULT_SAMPLE_TAGS);
      if (JSON.stringify(googleMeta.tags) !== defSig) return true;
    }
    if (Object.values(googleMeta.taskMeta || {}).some((m) => m && Array.isArray(m.tagIds) && m.tagIds.length > 0)) {
      return true;
    }
    return false;
  }

  function buildCloudSettingsPayload() {
    const compactTaskMeta = {};
    Object.entries(googleMeta.taskMeta || {}).forEach(([tid, m]) => {
      if (!m || typeof m !== 'object') return;
      const tagIds = Array.isArray(m.tagIds) && m.tagIds.length > 0 ? m.tagIds : undefined;
      const dur = typeof m.durationMinutes === 'number' ? m.durationMinutes : undefined;
      if (tagIds || dur !== undefined) {
        compactTaskMeta[tid] = {};
        if (tagIds) compactTaskMeta[tid].tagIds = tagIds;
        if (dur !== undefined) compactTaskMeta[tid].durationMinutes = dur;
      }
    });
    // Sync ONLY list color & order across devices; card collapse/position/width/height stay strictly local per device
    const syncedListMeta = {};
    Object.entries(googleMeta.listMeta || {}).forEach(([lid, m]) => {
      if (!m || typeof m !== 'object') return;
      syncedListMeta[lid] = {
        color: m.color,
        order: typeof m.order === 'number' ? m.order : 0,
      };
    });
    return {
      v: 1,
      updatedAt: googleMeta.updatedAt || Date.now(),
      tags: Array.isArray(googleMeta.tags) ? googleMeta.tags : null,
      listMeta: syncedListMeta,
      taskMeta: compactTaskMeta,
      calendarColors: googleMeta.calendarColors || {},
      calendarVisibility: googleMeta.calendarVisibility || {},
      eventColors: googleMeta.eventColors || {},
      recentColors: recentColors || [],
    };
  }

  function applyCloudSettingsPayload(cloud) {
    if (!cloud || typeof cloud !== 'object') return;
    googleMeta.updatedAt = Number(cloud.updatedAt) || Date.now();
    if (Array.isArray(cloud.tags)) {
      googleMeta.tags = cloud.tags.map((t) => ({ ...t }));
    }
    if (cloud.listMeta && typeof cloud.listMeta === 'object') {
      // Import ONLY list color & order from cloud; never touch this device's local card collapse/position/size
      const cleanListMeta = {};
      Object.entries(cloud.listMeta).forEach(([lid, m]) => {
        if (!m || typeof m !== 'object') return;
        cleanListMeta[lid] = {
          color: m.color,
          order: typeof m.order === 'number' ? m.order : 0,
        };
      });
      googleMeta.listMeta = cleanListMeta;
    }
    if (cloud.calendarColors && typeof cloud.calendarColors === 'object') {
      googleMeta.calendarColors = Object.assign({}, cloud.calendarColors);
    }
    if (cloud.calendarVisibility && typeof cloud.calendarVisibility === 'object') {
      googleMeta.calendarVisibility = Object.assign({}, cloud.calendarVisibility);
    }
    if (cloud.eventColors && typeof cloud.eventColors === 'object') {
      googleMeta.eventColors = Object.assign({}, cloud.eventColors);
    }
    if (cloud.taskMeta && typeof cloud.taskMeta === 'object') {
      const mergedTaskMeta = {};
      Object.entries(googleMeta.taskMeta || {}).forEach(([tid, localM]) => {
        if (localM && typeof localM === 'object') {
          mergedTaskMeta[tid] = Object.assign({}, localM, { tagIds: [], durationMinutes: null });
        }
      });
      Object.entries(cloud.taskMeta).forEach(([tid, cloudM]) => {
        if (!cloudM || typeof cloudM !== 'object') return;
        const base = mergedTaskMeta[tid] || {};
        mergedTaskMeta[tid] = Object.assign({}, base, {
          tagIds: Array.isArray(cloudM.tagIds) ? [...cloudM.tagIds] : [],
          durationMinutes: typeof cloudM.durationMinutes === 'number' ? cloudM.durationMinutes : null,
        });
      });
      googleMeta.taskMeta = mergedTaskMeta;
    }
    if (Array.isArray(cloud.recentColors)) {
      recentColors = cloud.recentColors
        .filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c))
        .slice(0, MAX_RECENT_COLORS);
      try {
        localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(recentColors));
      } catch (_) {}
    }
  }

  function scheduleCloudSettingsPush(immediate = false) {
    if (!isGoogleSession() || !window.GoogleSync || typeof window.GoogleSync.saveCloudSettings !== 'function') {
      return;
    }
    clearTimeout(cloudPushTimer);
    const runPush = () => {
      cloudPushTimer = null;
      if (!isGoogleSession()) return;
      inFlightWrites += 1;
      window.GoogleSync.saveCloudSettings(buildCloudSettingsPayload())
        .catch((err) => {
          console.warn('Cloud settings sync failed:', err);
        })
        .finally(() => {
          inFlightWrites = Math.max(0, inFlightWrites - 1);
        });
    };
    if (immediate) {
      runPush();
    } else {
      cloudPushTimer = setTimeout(runPush, 1200);
    }
  }

  function saveGoogleMeta(pushToCloud = true) {
    if (googleMode) {
      // Snapshot synced custom tags, list colors/order, and task metadata keyed by Google IDs
      googleMeta.tags = (state.tags || []).map((t) => ({ ...t }));
      state.lists.forEach((l) => {
        googleMeta.listMeta[l.id] = {
          color: l.color,
          order: l.order ?? 0,
        };
      });
      state.tasks.forEach((t) => {
        googleMeta.taskMeta[t.id] = {
          tagIds: Array.isArray(t.tagIds) ? [...t.tagIds] : [],
          durationMinutes: t.durationMinutes ?? null,
          scheduledDate: t.scheduledDate || null,
          scheduledStartMinutes: t.scheduledStartMinutes ?? null,
          googleEventId: t.googleEventId || null,
          googleCalendarId: t.googleCalendarId || null,
        };
      });
      if (pushToCloud) {
        googleMeta.updatedAt = Date.now();
      }
    }
    saveLocalOverviewLayout();
    try {
      localStorage.setItem(GOOGLE_META_KEY, JSON.stringify(googleMeta));
    } catch (err) {
      console.warn('Could not persist Google local metadata.', err);
    }
    if (googleMode && pushToCloud) {
      scheduleCloudSettingsPush(false);
    }
  }

  function getEffectiveCalendarColor(cal) {
    if (!cal) return '#5C728A';
    return (googleMeta.calendarColors && googleMeta.calendarColors[cal.id]) || cal.color || '#5C728A';
  }

  // Active Google session (even if the 1-hour access token momentarily expired and needs refresh)
  function isGoogleSession() {
    return Boolean(googleMode && window.GoogleSync && !window.GoogleSync.isFileProtocol());
  }

  function isGoogleMode() {
    return Boolean(googleMode && window.GoogleSync && window.GoogleSync.isConnected());
  }

  function isUserActivelyEditing() {
    const editModalIds = ['taskModal', 'eventModal', 'listModal', 'tagsModal'];
    for (const mid of editModalIds) {
      const m = document.getElementById(mid);
      if (m && m.classList.contains('open')) return true;
    }
    const active = document.activeElement;
    if (active) {
      const tag = (active.tagName || '').toUpperCase();
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const t = (active.type || 'text').toLowerCase();
        if (!['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(t)) {
          return true;
        }
      }
    }
    return false;
  }

  function getPrimaryWritableCalendarId() {
    const primary = googleCalendars.find((c) => c.primary && c.writable);
    if (primary) return primary.id;
    const anyWritable = googleCalendars.find((c) => c.writable);
    return anyWritable ? anyWritable.id : 'primary';
  }

  function isCalendarVisible(calId) {
    if (!isGoogleSession() || !calId) return true;
    if (Object.prototype.hasOwnProperty.call(googleMeta.calendarVisibility, calId)) {
      return Boolean(googleMeta.calendarVisibility[calId]);
    }
    return true;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.lists) && Array.isArray(parsed.tasks) && Array.isArray(parsed.events)) {
          if (!Array.isArray(parsed.tags)) {
            parsed.tags = DEFAULT_SAMPLE_TAGS.map((t) => ({ ...t }));
          }
          parsed.tasks.forEach((t) => {
            if (!Array.isArray(t.tagIds)) t.tagIds = [];
          });
          parsed.ui = Object.assign(
            {
              activeView: 'overview',
              calendarMode: window.innerWidth <= 600 ? 'day' : 'week',
              activeListId: 'all',
              activeTagId: null,
              tipDismissed: false,
              collapsedCompleted: {},
              collapsedLists: {},
              cardWidths: {},
              cardLayout: {},
              tasksPanelWidth: 350,
              tasksPanelCollapsed: false,
            },
            parsed.ui || {}
          );
          if (!parsed.ui.collapsedLists || typeof parsed.ui.collapsedLists !== 'object') {
            parsed.ui.collapsedLists = {};
          }
          if (!parsed.ui.cardWidths || typeof parsed.ui.cardWidths !== 'object') {
            parsed.ui.cardWidths = {};
          }
          if (!parsed.ui.cardLayout || typeof parsed.ui.cardLayout !== 'object') {
            parsed.ui.cardLayout = {};
          }
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Could not load saved state, using sample data.', err);
    }
    const sample = createSampleData();
    saveState(sample, true);
    return sample;
  }

  function saveState(targetState = state, silent = false) {
    if (googleMode && state && targetState === state) {
      saveGoogleMeta(!silent);
      // Also persist general UI preferences (view, panel width, mode) to local storage
      try {
        const localRaw = localStorage.getItem(STORAGE_KEY);
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          parsed.ui = Object.assign(parsed.ui || {}, {
            activeView: state.ui.activeView,
            calendarMode: state.ui.calendarMode,
            tipDismissed: state.ui.tipDismissed,
            tasksPanelWidth: state.ui.tasksPanelWidth,
            tasksPanelCollapsed: state.ui.tasksPanelCollapsed,
          });
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        }
      } catch (_) {}
      if (!silent) flashSaveBadge();
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targetState));
    } catch (err) {
      console.warn('Could not persist state to localStorage.', err);
    }
    if (!silent) {
      flashSaveBadge();
    }
  }

  function formatSyncClock(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function flashSaveBadge() {
    if (isGoogleMode()) {
      const syncTimeEl = document.getElementById('brandSyncTime');
      if (syncTimeEl) {
        syncTimeEl.textContent = '· נשמר ✓';
        clearTimeout(saveBadgeTimer);
        saveBadgeTimer = setTimeout(() => {
          syncTimeEl.textContent = lastSyncAt ? `· עודכן ב-${formatSyncClock(lastSyncAt)}` : '';
        }, 1500);
      }
      return;
    }
    const badge = document.getElementById('saveBadge');
    if (!badge) return;
    badge.classList.add('saving');
    badge.innerHTML = '<span class="save-dot"></span>נשמר ✓';
    clearTimeout(saveBadgeTimer);
    saveBadgeTimer = setTimeout(() => {
      badge.classList.remove('saving');
      badge.innerHTML = '<span class="save-dot"></span>נשמר אוטומטית';
    }, 1500);
  }

  // =========================================================================
  // Google Sync UI, Pull & Push Helpers
  // =========================================================================

  function updateGoogleHeaderUI() {
    const connected = isGoogleMode();
    const connectBtn = document.getElementById('btnGoogleConnect');
    const connectedGroup = document.getElementById('googleConnectedGroup');
    const accountBtn = document.getElementById('btnGoogleAccount');
    const calFilterWrap = document.getElementById('calendarsFilterWrap');
    const accountLabel = document.getElementById('googleAccountLabel');
    const syncTimeEl = document.getElementById('brandSyncTime');
    const badge = document.getElementById('saveBadge');

    if (connectBtn) connectBtn.hidden = connected;
    if (connectedGroup) connectedGroup.hidden = !connected;
    if (accountBtn) accountBtn.hidden = !connected;
    if (badge) badge.hidden = connected;
    if (calFilterWrap) calFilterWrap.hidden = !connected;

    if (connected) {
      const user = window.GoogleSync.getUser();
      if (accountLabel) {
        accountLabel.textContent = (user && (user.name || user.email)) || 'מחוברת ל-Google';
      }
      if (syncTimeEl) {
        if (inFlightWrites > 0) {
          syncTimeEl.textContent = '· שומר בגוגל...';
        } else if (failedWrites.size > 0) {
          syncTimeEl.textContent = '· שגיאת שמירה (לא סונכרן)';
        } else if (isSyncingGoogle) {
          syncTimeEl.textContent = '· מסנכרן...';
        } else {
          syncTimeEl.textContent = lastSyncAt ? `· עודכן ב-${formatSyncClock(lastSyncAt)}` : '';
        }
      }
      renderCalendarsDropdown();
    } else if (badge) {
      badge.innerHTML = '<span class="save-dot"></span>נשמר אוטומטית';
    }
  }

  function renderCalendarsDropdown() {
    const listEl = document.getElementById('calendarsDropdownList');
    const badgeEl = document.getElementById('calendarsFilterBadge');
    if (!listEl) return;

    const visibleCount = googleCalendars.filter((c) => isCalendarVisible(c.id)).length;
    if (badgeEl) {
      badgeEl.textContent = `${visibleCount}/${googleCalendars.length}`;
    }

    if (googleCalendars.length === 0) {
      listEl.innerHTML = `<div class="empty-state" style="padding:12px">לא נמצאו יומנים</div>`;
      return;
    }

    listEl.innerHTML = googleCalendars
      .map((cal) => {
        const checked = isCalendarVisible(cal.id);
        const effColor = getEffectiveCalendarColor(cal);
        const hasCustom = Boolean(googleMeta.calendarColors && googleMeta.calendarColors[cal.id]);
        const isEditingColor = editingCalendarColorId === cal.id;

        const recentHtml = recentColors.length > 0
          ? `
            <div class="recent-colors-block">
              <span class="recent-colors-label">צבעים אחרונים</span>
              <div class="recent-colors-row">
                ${recentColors
                  .map(
                    (rc) => `
                      <button
                        type="button"
                        class="color-swatch ${rc.toLowerCase() === effColor.toLowerCase() ? 'selected' : ''}"
                        style="background:${rc}"
                        data-cal-pick-color="${escapeHtml(cal.id)}"
                        data-hex="${rc}"
                        title="צבע אחרון (${rc})"
                      ></button>
                    `
                  )
                  .join('')}
              </div>
            </div>
          `
          : '';

        const effColorName = getColorDisplayName(effColor);
        const pickerHtml = isEditingColor
          ? `
            <div class="calendar-color-picker-panel" data-cal-color-panel="${escapeHtml(cal.id)}">
              <div class="cal-picker-color-name">
                <span class="selected-color-dot" style="background:${effColor}"></span>
                <span>צבע נבחר: <strong>${escapeHtml(effColorName)}</strong></span>
              </div>
              <div class="color-swatches">
                ${COLOR_PALETTE.map(
                  (c) => `
                    <button
                      type="button"
                      class="color-swatch ${c.hex.toLowerCase() === effColor.toLowerCase() ? 'selected' : ''}"
                      style="background:${c.hex}"
                      data-cal-pick-color="${escapeHtml(cal.id)}"
                      data-hex="${c.hex}"
                      title="${c.name}"
                    ></button>
                  `
                ).join('')}
              </div>
              ${recentHtml}
              <div class="calendar-color-picker-footer">
                <label class="cal-spectrum-inline">
                  <span class="spectrum-btn">
                    <input type="color" value="${effColor}" data-cal-spectrum="${escapeHtml(cal.id)}" aria-label="צבע חופשי ליומן" />
                  </span>
                  <span>צבע חופשי</span>
                </label>
                ${
                  hasCustom
                    ? `<button type="button" class="btn-link" data-cal-reset-color="${escapeHtml(cal.id)}">צבע מקורי</button>`
                    : ''
                }
              </div>
            </div>
          `
          : '';

        return `
          <div class="calendar-option-item">
            <div class="calendar-option-row" style="--cal-color:${effColor}">
              <label class="calendar-option-check">
                <input type="checkbox" data-cal-visibility="${escapeHtml(cal.id)}" ${checked ? 'checked' : ''} />
                <span class="calendar-option-name" title="${escapeHtml(cal.summary)}">${escapeHtml(cal.summary)}</span>
              </label>
              ${cal.writable ? '' : '<span class="calendar-option-ro">צפייה</span>'}
              <button
                type="button"
                class="calendar-color-btn"
                data-cal-color-toggle="${escapeHtml(cal.id)}"
                style="background:${effColor}"
                title="שינוי צבע היומן"
                aria-label="שינוי צבע היומן"
              ></button>
            </div>
            ${pickerHtml}
          </div>
        `;
      })
      .join('');
  }

  function applyCustomCalendarColor(calId, hex, skipDropdownRender = false) {
    if (!googleMeta.calendarColors) googleMeta.calendarColors = {};
    if (hex) {
      googleMeta.calendarColors[calId] = hex;
    } else {
      delete googleMeta.calendarColors[calId];
    }
    const cal = googleCalendars.find((c) => c.id === calId);
    const effective = getEffectiveCalendarColor(cal);
    const evColors = googleMeta.eventColors || {};
    state.events.forEach((ev) => {
      if (ev.googleCalendarId === calId) {
        const hasExplicitEventColor = Boolean(
          ev.dashboardColor ||
          ev.googleColorId ||
          evColors[ev.rawEventId || ev.id] ||
          (ev.recurringEventId && evColors[ev.recurringEventId])
        );
        if (!hasExplicitEventColor) {
          ev.color = effective;
        }
      }
    });
    saveGoogleMeta(!skipDropdownRender);
    if (!skipDropdownRender) {
      renderCalendarsDropdown();
    } else {
      const btn = document.querySelector(`[data-cal-color-toggle="${CSS.escape(calId)}"]`);
      if (btn) btn.style.background = effective;
      const panel = document.querySelector(`[data-cal-color-panel="${CSS.escape(calId)}"]`);
      if (panel) {
        const dot = panel.querySelector('.cal-picker-color-name .selected-color-dot');
        const strong = panel.querySelector('.cal-picker-color-name strong');
        if (dot) dot.style.background = effective;
        if (strong) strong.textContent = getColorDisplayName(effective);
      }
    }
    renderCalendar();
  }

  async function executeGoogleWrite({ label, action, onSuccess = null, successToast = null }) {
    const writeToken = Symbol(label || 'write');
    const run = async (allowInteractiveAuth = false) => {
      inFlightWrites += 1;
      const syncTimeEl = document.getElementById('brandSyncTime');
      if (syncTimeEl && googleMode) syncTimeEl.textContent = '· שומר בגוגל...';
      try {
        if (allowInteractiveAuth && window.GoogleSync && !window.GoogleSync.isConnected()) {
          const preferredPrompt = window.GoogleSync.hasRememberedSession() ? '' : 'consent';
          await window.GoogleSync.requestSignIn(preferredPrompt).catch(() =>
            preferredPrompt === ''
              ? window.GoogleSync.requestSignIn('consent')
              : Promise.reject(new Error('SIGNIN_FAILED'))
          );
          googleMode = true;
          startAutoSyncTimer();
          updateGoogleHeaderUI();
        }
        const result = await action();
        failedWrites.delete(writeToken);
        if (typeof onSuccess === 'function') {
          await onSuccess(result);
        }
        if (successToast) {
          showToast(successToast);
        } else if (allowInteractiveAuth) {
          showToast('השינוי נשמר וסונכרן לגוגל ✓');
        }
        return { ok: true, result };
      } catch (err) {
        console.error(`Google write failed (${label}):`, err);
        failedWrites.add(writeToken);
        const reason =
          err && err.message === 'TOKEN_EXPIRED'
            ? 'פג תוקף ההתחברות'
            : 'שגיאת רשת או שרת';
        showErrorToast(
          `השמירה לגוגל נכשלה (${label}) – השינוי לא סונכרן (${reason})`,
          () => run(true),
          'נסי שוב'
        );
        return { ok: false, err };
      } finally {
        inFlightWrites = Math.max(0, inFlightWrites - 1);
        updateGoogleHeaderUI();
      }
    };
    return run(false);
  }

  function handleGoogleApiError(err, fallbackMsg = 'אירעה שגיאה בסנכרון עם Google') {
    console.error('Google sync error:', err);
    if (err && err.message === 'TOKEN_EXPIRED') {
      if (window.GoogleSync && typeof window.GoogleSync.trySilentRefresh === 'function') {
        window.GoogleSync.trySilentRefresh().then((ok) => {
          if (ok) {
            googleMode = true;
            startAutoSyncTimer();
            updateGoogleHeaderUI();
          } else {
            updateGoogleHeaderUI();
            showErrorToast(
              'פג תוקף ההתחברות ל-Google – יש להתחבר מחדש כדי להמשיך לסנכרן',
              () => {
                document.getElementById('btnGoogleConnect')?.click();
              },
              'התחבר מחדש'
            );
          }
        });
        return;
      }
      updateGoogleHeaderUI();
      showErrorToast('פג תוקף ההתחברות ל-Google – לחצי על "התחבר עם Google" לחידוש');
      return;
    }
    showErrorToast(fallbackMsg);
  }

  async function ensureFreshSessionAndSync({ silent = true, forceSync = false, minGapMs = 0 } = {}) {
    if (!window.GoogleSync || window.GoogleSync.isFileProtocol()) return;
    if (silent && (inFlightWrites > 0 || failedWrites.size > 0 || isUserActivelyEditing())) return;
    try {
      if (isGoogleMode()) {
        if (window.GoogleSync.isTokenExpiringSoon()) {
          await window.GoogleSync.trySilentRefresh();
        }
        if (forceSync || Date.now() - lastSyncAt >= minGapMs) {
          await syncFromGoogle(silent);
        }
      } else if (window.GoogleSync.hasRememberedSession()) {
        const ok = await window.GoogleSync.trySilentRefresh();
        if (ok) {
          googleMode = true;
          startAutoSyncTimer();
          updateGoogleHeaderUI();
          await syncFromGoogle(silent);
        }
      }
    } catch (err) {
      console.warn('Auto session refresh/sync check failed:', err);
    }
  }

  function startAutoSyncTimer() {
    if (autoSyncTimer) return;
    autoSyncTimer = setInterval(() => {
      if (document.hidden) return;
      ensureFreshSessionAndSync({ silent: true, forceSync: true });
    }, AUTO_SYNC_INTERVAL_MS);
  }

  async function syncFromGoogle(silent = false) {
    if (!window.GoogleSync) return;
    // Protect unsaved work: never let background auto-sync overwrite screen while writing, editing, or holding unsynced changes
    if (silent && (inFlightWrites > 0 || failedWrites.size > 0 || isUserActivelyEditing())) {
      return;
    }
    if (!silent && failedWrites.size > 0) {
      showErrorToast('יש שינויים שעדיין לא נשמרו בגוגל – לחצי על "נסי שוב" בהודעת השגיאה לפני רענון כדי לא לאבד אותם');
      return;
    }
    if (!window.GoogleSync.isConnected()) {
      // If token expired, automatically attempt silent refresh before giving up
      if (window.GoogleSync.hasRememberedSession() && typeof window.GoogleSync.trySilentRefresh === 'function') {
        const ok = await window.GoogleSync.trySilentRefresh();
        if (ok) {
          googleMode = true;
          startAutoSyncTimer();
          updateGoogleHeaderUI();
        } else {
          updateGoogleHeaderUI();
          if (!silent) {
            showErrorToast('פג תוקף ההתחברות ל-Google – לחצי על "התחבר עם Google" לחידוש');
          }
          return;
        }
      } else {
        return;
      }
    }
    if (isSyncingGoogle) return;

    isSyncingGoogle = true;
    const syncBtn = document.getElementById('btnSyncNow');
    const syncTimeEl = document.getElementById('brandSyncTime');
    if (syncBtn) syncBtn.classList.add('syncing');
    if (syncTimeEl) syncTimeEl.textContent = '· מסנכרן...';

    try {
      const rangeStart = addDays(currentDate, -45);
      const rangeEnd = addDays(currentDate, 90);

      const [cals, rawLists, apiColors, cloudSettings] = await Promise.all([
        window.GoogleSync.fetchCalendars(),
        window.GoogleSync.fetchTaskLists(),
        typeof window.GoogleSync.fetchColors === 'function'
          ? window.GoogleSync.fetchColors().catch(() => null)
          : Promise.resolve(null),
        typeof window.GoogleSync.fetchCloudSettings === 'function'
          ? window.GoogleSync.fetchCloudSettings().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (apiColors && apiColors.calendar) {
        COLOR_PALETTE.forEach((entry) => {
          if (entry.calColorId && apiColors.calendar[entry.calColorId]) {
            entry.hex = apiColors.calendar[entry.calColorId];
          }
        });
      }

      // Cross-device settings sync (tags, list colors, calendar colors, recent colors, custom event colors)
      const cloudTs = (cloudSettings && Number(cloudSettings.updatedAt)) || 0;
      const localTs = Number(googleMeta.updatedAt) || 0;
      let shouldPushLocalToCloud = false;
      if (cloudSettings && cloudTs > localTs) {
        applyCloudSettingsPayload(cloudSettings);
      } else if (localTs > cloudTs) {
        shouldPushLocalToCloud = true;
      } else if (!cloudSettings && hasLocalCustomizations()) {
        googleMeta.updatedAt = Date.now();
        shouldPushLocalToCloud = true;
      }

      googleCalendars = cals;
      cals.forEach((c) => {
        if (!Object.prototype.hasOwnProperty.call(googleMeta.calendarVisibility, c.id)) {
          googleMeta.calendarVisibility[c.id] = true;
        }
      });

      const [evResult, rawTasks] = await Promise.all([
        window.GoogleSync.fetchEventsForCalendars(cals, rangeStart, rangeEnd),
        window.GoogleSync.fetchTasksForLists(rawLists),
      ]);

      syncedRangeStart = rangeStart;
      syncedRangeEnd = rangeEnd;

      // Preserve user's existing custom tags on first connect
      if (!Array.isArray(googleMeta.tags)) {
        googleMeta.tags = (state.tags || DEFAULT_SAMPLE_TAGS).map((t) => ({ ...t }));
      }

      // Merge Google Task Lists with synced color/order + strictly device-local collapse/position/size
      const mergedLists = rawLists.map((gl, idx) => {
        const meta = googleMeta.listMeta[gl.id] || {};
        const localLay = localOverviewLayout[gl.id] || {};
        const color = meta.color || COLOR_PALETTE[idx % COLOR_PALETTE.length].hex;
        const order = typeof meta.order === 'number' ? meta.order : idx;
        if (typeof localLay.w === 'number') state.ui.cardWidths[gl.id] = localLay.w;
        if (typeof localLay.collapsed === 'boolean') {
          state.ui.collapsedLists[gl.id] = localLay.collapsed;
        }
        if (!state.ui.cardLayout) state.ui.cardLayout = {};
        const prevLay = state.ui.cardLayout[gl.id] || {};
        state.ui.cardLayout[gl.id] = {
          x: typeof localLay.x === 'number' ? localLay.x : prevLay.x,
          y: typeof localLay.y === 'number' ? localLay.y : prevLay.y,
          w: typeof localLay.w === 'number' ? localLay.w : (prevLay.w || 310),
          h: localLay.h === null ? null : typeof localLay.h === 'number' ? localLay.h : (prevLay.h || null),
          z: typeof localLay.z === 'number' ? localLay.z : (prevLay.z || idx + 1),
        };
        if (state.ui.cardLayout[gl.id].z > canvasMaxZ) {
          canvasMaxZ = state.ui.cardLayout[gl.id].z;
        }
        return {
          id: gl.id,
          name: gl.name,
          color,
          order,
        };
      });

      // Apply event & calendar colors with cross-device priority:
      // 1) event's own cloud-synced `dashboardColor` -> 2) synced `eventColors` map -> 3) explicit Google event colorId (1..11) -> 4) custom calendar color -> 5) Google calendar color
      const evColorsMap = googleMeta.eventColors || {};
      const calColorsMap = googleMeta.calendarColors || {};
      const syncedEvents = (evResult.events || []).map((ev) => {
        if (ev.dashboardColor) {
          return Object.assign({}, ev, { color: ev.dashboardColor });
        }
        const customEvCol =
          evColorsMap[ev.rawEventId || ev.id] ||
          (ev.recurringEventId && evColorsMap[ev.recurringEventId]);
        if (customEvCol) {
          return Object.assign({}, ev, { color: customEvCol });
        }
        if (ev.googleColorId) {
          return ev; // Keep explicit official Google Calendar color (1..11)
        }
        const customCalCol = ev.googleCalendarId && calColorsMap[ev.googleCalendarId];
        return customCalCol ? Object.assign({}, ev, { color: customCalCol }) : ev;
      });

      // Merge Google Tasks with saved local metadata (tags, duration) + live linked Google Calendar events
      const linkedBlocks = evResult.linkedTaskBlocks || {};
      const rangeStartKey = toDateKey(rangeStart);
      const rangeEndKey = toDateKey(rangeEnd);

      const mergedTasks = rawTasks.map((gt) => {
        const meta = googleMeta.taskMeta[gt.id] || {};
        const liveBlock = linkedBlocks[gt.id];

        let scheduledDate = meta.scheduledDate || null;
        let scheduledStartMinutes = meta.scheduledStartMinutes ?? null;
        let durationMinutes = typeof meta.durationMinutes === 'number' ? meta.durationMinutes : null;
        let googleEventId = meta.googleEventId || null;
        let googleCalendarId = meta.googleCalendarId || null;

        if (liveBlock) {
          // Live event exists in Google Calendar -> always reflect latest time/duration from Google!
          scheduledDate = liveBlock.date;
          scheduledStartMinutes = liveBlock.startMinutes;
          durationMinutes = liveBlock.durationMinutes;
          googleEventId = liveBlock.googleEventId;
          googleCalendarId = liveBlock.googleCalendarId;
        } else if (googleEventId && scheduledDate && scheduledDate >= rangeStartKey && scheduledDate <= rangeEndKey) {
          // Event was deleted externally in Google Calendar -> clear schedule cleanly
          scheduledDate = null;
          scheduledStartMinutes = null;
          googleEventId = null;
          googleCalendarId = null;
        }

        return {
          id: gt.id,
          listId: gt.listId,
          title: gt.title,
          notes: gt.notes || '',
          completed: gt.completed,
          durationMinutes,
          scheduledDate,
          scheduledStartMinutes,
          googleEventId,
          googleCalendarId,
          tagIds: Array.isArray(meta.tagIds) ? meta.tagIds : [],
          order: gt.order,
        };
      });

      // Post-fetch guard: if user started editing or saving while fetch was in flight, do NOT overwrite their live changes!
      if (silent && (inFlightWrites > 0 || failedWrites.size > 0 || isUserActivelyEditing())) {
        return;
      }

      googleMode = true;
      startAutoSyncTimer();
      state.lists = mergedLists;
      state.tasks = mergedTasks;
      state.events = syncedEvents;
      state.tags = googleMeta.tags.map((t) => ({ ...t }));
      lastSyncAt = Date.now();

      saveGoogleMeta(false);
      if (shouldPushLocalToCloud) {
        scheduleCloudSettingsPush(true);
      }
      updateGoogleHeaderUI();
      renderAll();

      if (!silent) {
        showToast('הסנכרון עם Google הושלם בהצלחה');
      }
    } catch (err) {
      handleGoogleApiError(err, 'לא הצלחתי לסנכרן כרגע עם Google');
    } finally {
      isSyncingGoogle = false;
      if (syncBtn) syncBtn.classList.remove('syncing');
      updateGoogleHeaderUI();
    }
  }

  function ensureDateRangeSynced() {
    if (!isGoogleMode()) return;
    if (!syncedRangeStart || !syncedRangeEnd) {
      syncFromGoogle(true);
      return;
    }
    const marginStart = addDays(syncedRangeStart, 10);
    const marginEnd = addDays(syncedRangeEnd, -10);
    if (currentDate < marginStart || currentDate > marginEnd) {
      syncFromGoogle(true);
    }
  }

  async function syncTaskScheduleToGoogle(task) {
    if (!isGoogleSession() || !task) return;
    const calId = task.googleCalendarId || getPrimaryWritableCalendarId();
    const listColor = getTaskColor(task);
    await executeGoogleWrite({
      label: 'עדכון שיבוץ המשימה ביומן',
      action: async () => {
        if (task.scheduledDate && task.scheduledStartMinutes !== null && task.scheduledStartMinutes !== undefined) {
          if (task.googleEventId) {
            await window.GoogleSync.updateCalendarEvent(calId, task.googleEventId, {
              title: task.title,
              date: task.scheduledDate,
              startMinutes: task.scheduledStartMinutes,
              durationMinutes: task.durationMinutes || 60,
              notes: task.notes || '',
              color: listColor,
            });
          } else {
            const created = await window.GoogleSync.createCalendarEvent(calId, {
              title: task.title,
              date: task.scheduledDate,
              startMinutes: task.scheduledStartMinutes,
              durationMinutes: task.durationMinutes || 60,
              notes: task.notes || '',
              color: listColor,
              dashboardTaskId: task.id,
              dashboardListId: task.listId,
            });
            if (created && created.id) {
              task.googleEventId = created.id;
              task.googleCalendarId = calId;
              saveGoogleMeta();
            }
          }
        } else if (task.googleEventId) {
          const evId = task.googleEventId;
          task.googleEventId = null;
          task.googleCalendarId = null;
          saveGoogleMeta();
          await window.GoogleSync.deleteCalendarEvent(calId, evId);
        }
      },
    });
  }

  function openGoogleModal() {
    const isFile = window.GoogleSync && window.GoogleSync.isFileProtocol();
    const connected = isGoogleMode();
    const clientId = (window.GoogleSync && window.GoogleSync.getClientId()) || '';

    document.getElementById('googleFileWarning').hidden = !isFile;
    document.getElementById('googleModalConnectedInfo').hidden = !connected;
    document.getElementById('btnGoogleDisconnect').hidden = !connected;
    document.getElementById('googleClientIdInput').value = clientId;
    document.getElementById('btnGoogleSignInSubmit').textContent = connected ? 'התחבר מחדש / החלף חשבון' : 'התחבר עם Google';

    if (connected) {
      const user = window.GoogleSync.getUser();
      document.getElementById('googleModalEmail').textContent = (user && (user.email || user.name)) || '';
      document.getElementById('googleModalLastSync').textContent = lastSyncAt
        ? `סנכרון אחרון: ${formatSyncClock(lastSyncAt)} (רענון אוטומטי כל 3 דקות)`
        : 'רענון אוטומטי פעיל כל 3 דקות';
    }

    const verBadge = document.getElementById('appVersionBadge');
    if (verBadge) verBadge.textContent = `גרסה ${APP_VERSION}`;

    openModal('googleModal');
  }

  function getSortedLists() {
    return [...state.lists].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  function getListById(id) {
    return state.lists.find((l) => l.id === id) || null;
  }

  function getTagById(id) {
    return (state.tags || []).find((t) => t.id === id) || null;
  }

  function getTaskTags(task) {
    if (!Array.isArray(task.tagIds)) return [];
    return task.tagIds.map((id) => getTagById(id)).filter(Boolean);
  }

  function getTaskColor(task) {
    const list = getListById(task.listId);
    return list ? list.color : '#466995';
  }

  // =========================================================================
  // Toast Notifications (with optional Undo)
  // =========================================================================

  function showErrorToast(message, retryAction = null, retryLabel = 'נסי שוב') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast toast-error';
    toast.setAttribute('role', 'alert');

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'toast-actions';

    if (typeof retryAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-retry';
      btn.textContent = retryLabel;
      btn.addEventListener('click', () => {
        toast.remove();
        retryAction();
      });
      actionsWrap.appendChild(btn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'סגירה');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => toast.remove());
    actionsWrap.appendChild(closeBtn);

    toast.appendChild(actionsWrap);
    container.appendChild(toast);

    // Keep error toast visible much longer (16s) so failed saves are never missed silently
    setTimeout(() => {
      if (!toast.isConnected) return;
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 200ms ease, transform 200ms ease';
      setTimeout(() => toast.remove(), 220);
    }, 16000);
  }

  function showToast(message, undoAction = null, undoLabel = 'ביטול') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    if (typeof undoAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = undoLabel;
      btn.addEventListener('click', () => {
        undoAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 200ms ease, transform 200ms ease';
      setTimeout(() => toast.remove(), 220);
    }, undoAction ? 4500 : 2800);
  }

  // =========================================================================
  // View Switching & Top Bar
  // =========================================================================

  function applyActiveView() {
    const view = state.ui.activeView || 'schedule';
    document.querySelectorAll('.view-tab').forEach((tab) => {
      const isMatch = tab.dataset.view === view;
      tab.classList.toggle('active', isMatch);
      tab.setAttribute('aria-selected', String(isMatch));
    });

    document.getElementById('viewSchedule').classList.toggle('active', view === 'schedule');
    document.getElementById('viewOverview').classList.toggle('active', view === 'overview');

    if (view === 'schedule') {
      renderScheduleView();
    } else {
      renderOverviewView();
    }
  }

  // =========================================================================
  // RENDER: Schedule View (Tasks Panel + Calendar)
  // =========================================================================

  function applyTasksPanelLayout() {
    const layout = document.getElementById('scheduleLayout');
    if (!layout) return;
    const width = clamp(Number(state.ui.tasksPanelWidth) || 350, 230, 560);
    layout.style.setProperty('--tasks-panel-width', `${width}px`);
    layout.classList.toggle('tasks-panel-collapsed', Boolean(state.ui.tasksPanelCollapsed));
  }

  function renderScheduleView() {
    applyTasksPanelLayout();
    renderPanelListTabs();
    renderTagFilterBar('panelTagFilters', true);
    renderPanelTasks();
    renderCalendar();
    updateMobileCounts();

    const dragTip = document.getElementById('dragTip');
    if (dragTip) {
      dragTip.classList.toggle('hidden', Boolean(state.ui.tipDismissed));
    }
  }

  function renderTagFilterBar(containerId, compact = false) {
    const el = document.getElementById(containerId);
    if (!el) return;

    const tags = state.tags || [];
    if (tags.length === 0) {
      el.innerHTML = '';
      return;
    }

    if (state.ui.activeTagId && !tags.some((t) => t.id === state.ui.activeTagId)) {
      state.ui.activeTagId = null;
    }

    let html = `<span class="tag-filter-label">${compact ? 'תגים:' : `${ICONS.tag(13)}<span>סינון לפי תג:</span>`}</span>`;
    tags.forEach((tag) => {
      const isActive = state.ui.activeTagId === tag.id;
      const contrast = getContrastTextColor(tag.color);
      const bg = isActive ? tag.color : hexToRgba(tag.color, 0.22);
      const border = isActive ? tag.color : hexToRgba(tag.color, 0.55);
      const textCol = isActive ? contrast : 'var(--text-primary)';
      html += `
        <button
          type="button"
          class="tag-filter-chip ${isActive ? 'active' : ''}"
          data-action="filter-tag"
          data-tag-id="${tag.id}"
          style="background:${bg}; border-color:${border}; color:${isActive ? tag.color : textCol};"
          title="${isActive ? 'לחצי לביטול הסינון' : `הצגת משימות עם התג ${escapeHtml(tag.name)}`}"
        >
          <span style="color:${textCol}">${escapeHtml(tag.name)}</span>
        </button>
      `;
    });

    if (state.ui.activeTagId) {
      html += `<button type="button" class="tag-filter-clear" data-action="clear-tag-filter">נקה סינון ×</button>`;
    }

    el.innerHTML = html;
  }

  function updateMobileCounts() {
    const openCount = state.tasks.filter((t) => !t.completed).length;
    const badge = document.getElementById('mobileTasksCount');
    if (badge) badge.textContent = String(openCount);
    const collapsedBadge = document.getElementById('collapsedTasksCount');
    if (collapsedBadge) collapsedBadge.textContent = String(openCount);
  }

  function renderPanelListTabs() {
    const container = document.getElementById('panelListTabs');
    if (!container) return;

    const lists = getSortedLists();
    // Validate activeListId still exists
    if (state.ui.activeListId !== 'all' && !lists.some((l) => l.id === state.ui.activeListId)) {
      state.ui.activeListId = 'all';
    }

    const allOpenCount = state.tasks.filter((t) => !t.completed).length;
    let html = `
      <button type="button" class="list-tab-pill ${state.ui.activeListId === 'all' ? 'active' : ''}" data-list-tab="all" role="tab">
        <span>הכול</span>
        <span class="list-tab-count">${allOpenCount}</span>
      </button>
    `;

    lists.forEach((list) => {
      const count = state.tasks.filter((t) => t.listId === list.id && !t.completed).length;
      const isActive = state.ui.activeListId === list.id;
      html += `
        <button type="button" class="list-tab-pill ${isActive ? 'active' : ''}" data-list-tab="${list.id}" role="tab">
          <span class="list-dot" style="background:${list.color}"></span>
          <span>${escapeHtml(list.name)}</span>
          <span class="list-tab-count">${count}</span>
        </button>
      `;
    });

    container.innerHTML = html;

    // Update quick-add placeholder to reflect selected list
    const input = document.getElementById('panelQuickAddInput');
    if (input) {
      if (state.ui.activeListId === 'all') {
        const firstList = lists[0];
        input.placeholder = firstList
          ? `הוסיפי משימה חדשה (תתווסף ל"${firstList.name}")...`
          : 'הוסיפי משימה חדשה...';
      } else {
        const activeList = getListById(state.ui.activeListId);
        input.placeholder = activeList
          ? `הוסיפי משימה ל"${activeList.name}"...`
          : 'הוסיפי משימה חדשה...';
      }
    }
  }

  function buildTaskCardHtml(task, options = {}) {
    const { showListChip = false, context = 'panel' } = options;
    const list = getListById(task.listId);
    const color = list ? list.color : '#466995';
    const isScheduled = Boolean(task.scheduledDate && task.scheduledStartMinutes !== null && task.scheduledStartMinutes !== undefined);

    const scheduleChipHtml = isScheduled
      ? `<span class="task-chip task-chip-scheduled" title="משימה משובצת ביומן">
           ${ICONS.calendar(12)}
           <span>${escapeHtml(formatShortScheduleHe(task.scheduledDate, task.scheduledStartMinutes))}</span>
           <button type="button" class="chip-unschedule-btn" data-action="unschedule-task" data-task-id="${task.id}" title="הסר מהיומן (המשימה תישאר ברשימה)" aria-label="הסר מהיומן">×</button>
         </span>`
      : '';

    const listChipHtml = showListChip && list
      ? `<span class="task-chip">
           <span class="list-dot" style="background:${list.color}"></span>
           ${escapeHtml(list.name)}
         </span>`
      : '';

    const durationChipHtml = task.durationMinutes
      ? `<span class="task-chip">${ICONS.clock(12)}<span>${formatDurationHe(task.durationMinutes)}</span></span>`
      : '';

    const tagsHtml = getTaskTags(task)
      .map((tag) => {
        const contrast = getContrastTextColor(tag.color);
        return `
          <span
            class="task-tag-pill"
            style="background:${tag.color}; color:${contrast};"
          >
            <span>${escapeHtml(tag.name)}</span>
          </span>
        `;
      })
      .join('');

    const notesHtml = task.notes
      ? `<div class="task-notes-preview">${escapeHtml(task.notes)}</div>`
      : '';

    return `
      <div
        class="task-item ${task.completed ? 'completed' : ''}"
        draggable="true"
        data-task-id="${task.id}"
        data-list-id="${task.listId}"
        data-context="${context}"
        style="--task-color: ${color}"
      >
        <span class="task-grip" title="גררי לשיבוץ ביומן או לשינוי מיקום" aria-hidden="true">
          <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor">
            <circle cx="3" cy="3" r="1.3"></circle>
            <circle cx="9" cy="3" r="1.3"></circle>
            <circle cx="3" cy="8" r="1.3"></circle>
            <circle cx="9" cy="8" r="1.3"></circle>
            <circle cx="3" cy="13" r="1.3"></circle>
            <circle cx="9" cy="13" r="1.3"></circle>
          </svg>
        </span>
        <input
          type="checkbox"
          class="task-checkbox"
          data-action="toggle-complete"
          data-task-id="${task.id}"
          ${task.completed ? 'checked' : ''}
          aria-label="סימון משימה כבוצעה"
        />
        <div class="task-body">
          <div class="task-title">${escapeHtml(task.title)}</div>
          ${notesHtml}
          <div class="task-meta">
            ${scheduleChipHtml}
            ${listChipHtml}
            ${durationChipHtml}
            ${tagsHtml}
          </div>
        </div>
        <div class="task-actions">
          <button type="button" class="task-action-btn" data-action="schedule-task" data-task-id="${task.id}" title="${isScheduled ? 'שינוי שעה ביומן' : 'שיבוץ ביומן'}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="3"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </button>
          <button type="button" class="task-action-btn" data-action="edit-task" data-task-id="${task.id}" title="עריכת משימה">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
            </svg>
          </button>
          <button type="button" class="task-action-btn delete" data-action="delete-task" data-task-id="${task.id}" title="מחיקת משימה">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
            </svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderPanelTasks() {
    const container = document.getElementById('panelTasksContainer');
    if (!container) return;

    const filterListId = state.ui.activeListId;
    const filterTagId = state.ui.activeTagId;
    const filtered = state.tasks
      .filter((t) => filterListId === 'all' || t.listId === filterListId)
      .filter((t) => !filterTagId || (Array.isArray(t.tagIds) && t.tagIds.includes(filterTagId)))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const activeTasks = filtered.filter((t) => !t.completed);
    const completedTasks = filtered.filter((t) => t.completed);

    if (activeTasks.length === 0 && completedTasks.length === 0) {
      if (filterTagId) {
        const tag = getTagById(filterTagId);
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">${ICONS.tag(20)}</div>
            <div>אין משימות עם התג "${escapeHtml(tag ? tag.name : '')}" בתצוגה זו.</div>
            <button type="button" class="btn btn-subtle btn-xs" style="margin-top:10px" data-action="clear-tag-filter">הצג את כל המשימות</button>
          </div>
        `;
        return;
      }
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${ICONS.inbox(20)}</div>
          <div>אין כאן משימות כרגע.<br/>הוסיפי משימה חדשה למעלה כדי להתחיל!</div>
        </div>
      `;
      return;
    }

    let html = activeTasks
      .map((t) => buildTaskCardHtml(t, { showListChip: filterListId === 'all', context: 'panel' }))
      .join('');

    if (activeTasks.length === 0) {
      html += `
        <div class="empty-state" style="padding: 16px 10px;">
          <div class="empty-state-icon" style="width:36px;height:36px;color:var(--success);background:#e8f6f0;">${ICONS.checkCircle(18)}</div>
          <div>כל המשימות ברשימה הזו הושלמו!</div>
        </div>
      `;
    }

    if (completedTasks.length > 0) {
      const collapseKey = `panel_${filterListId}`;
      const isExpanded = Boolean(state.ui.collapsedCompleted[collapseKey]);
      html += `
        <div class="completed-section">
          <button type="button" class="completed-toggle" data-toggle-completed="${collapseKey}">
            <span>${isExpanded ? '▾' : '◂'}</span>
            <span>הושלמו (${completedTasks.length})</span>
          </button>
          <div class="completed-list" ${isExpanded ? '' : 'hidden'}>
            ${completedTasks.map((t) => buildTaskCardHtml(t, { showListChip: filterListId === 'all', context: 'panel' })).join('')}
          </div>
        </div>
      `;
    }

    container.innerHTML = html;
  }

  // =========================================================================
  // Calendar Rendering
  // =========================================================================

  function getVisibleDays() {
    if (state.ui.calendarMode === 'day') {
      return [new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate())];
    }
    const start = getStartOfWeek(currentDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }

  function formatCalendarTitle(days) {
    if (state.ui.calendarMode === 'month') {
      return `${MONTH_HE[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    }
    if (days.length === 1) {
      const d = days[0];
      return `${DAY_FULL_HE[d.getDay()]}, ${d.getDate()} ב${MONTH_HE[d.getMonth()]} ${d.getFullYear()}`;
    }
    const first = days[0];
    const last = days[days.length - 1];
    if (first.getMonth() === last.getMonth()) {
      return `${first.getDate()}–${last.getDate()} ב${MONTH_HE[first.getMonth()]} ${first.getFullYear()}`;
    }
    return `${first.getDate()} ב${MONTH_HE[first.getMonth()]} – ${last.getDate()} ב${MONTH_HE[last.getMonth()]} ${last.getFullYear()}`;
  }

  function computeOverlapLayout(items) {
    // Google Calendar-style overlap:
    // - Longer/earlier background events keep full width.
    // - Shorter/later overlapping events cascade ON TOP with slight right indent & crisp border.
    // - Side-by-side equal split happens ONLY for events starting at the exact same startMinutes.
    const sorted = [...items].sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
      return b.durationMinutes - a.durationMinutes;
    });

    const layout = new Map();
    const placed = []; // { start, end, level }

    // Group items ONLY when they share BOTH the exact same start AND exact same end time
    const groups = [];
    sorted.forEach((item) => {
      const lastGroup = groups[groups.length - 1];
      if (
        lastGroup &&
        lastGroup.startMinutes === item.startMinutes &&
        lastGroup.durationMinutes === item.durationMinutes
      ) {
        lastGroup.items.push(item);
      } else {
        groups.push({
          startMinutes: item.startMinutes,
          durationMinutes: item.durationMinutes,
          items: [item],
        });
      }
    });

    groups.forEach((group) => {
      const start = group.startMinutes;
      // Find earlier events that are still active when this group starts
      const overlappingEarlier = placed.filter((p) => p.end > start);
      const level = overlappingEarlier.length === 0
        ? 0
        : 1 + Math.max(...overlappingEarlier.map((p) => p.level));

      // Each cascade level indents slightly from the right (RTL), capped so items stay readable
      const indentPct = Math.min(level * 12, 42);
      const availWidth = 100 - indentPct;
      const count = group.items.length;
      const subWidth = availWidth / count;

      group.items.forEach((item, idx) => {
        layout.set(item.key, {
          rightPct: indentPct + idx * subWidth,
          widthPct: subWidth,
          zIndex: 5 + level * 2 + idx,
          isCascaded: level > 0,
        });
        placed.push({
          start: item.startMinutes,
          end: item.startMinutes + item.durationMinutes,
          level,
        });
      });
    });

    return layout;
  }

  function renderMonthCalendar(todayKey) {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);

    const gridStart = getStartOfWeek(firstOfMonth);
    const gridEnd = addDays(getStartOfWeek(lastOfMonth), 6);

    // Header (Sunday..Saturday)
    const headerEl = document.getElementById('calendarDaysHeader');
    headerEl.className = 'calendar-days-header mode-month';
    headerEl.innerHTML = DAY_SHORT_HE.map(
      (name) => `<div class="cal-day-head"><span class="cal-day-name">${name}</span></div>`
    ).join('');

    // Build all day cells
    const gridEl = document.getElementById('calendarGrid');
    gridEl.className = 'calendar-grid mode-month';

    let cellsHtml = '';
    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    while (cursor <= gridEnd) {
      const dateKey = toDateKey(cursor);
      const isToday = dateKey === todayKey;
      const isOutside = cursor.getMonth() !== month;
      const isWeekend = cursor.getDay() === 5 || cursor.getDay() === 6;

      // Collect meetings and scheduled tasks for this day (filtered by visible calendars)
      const items = [];
      state.events
        .filter((ev) => ev.date === dateKey && isCalendarVisible(ev.googleCalendarId))
        .forEach((ev) => {
          items.push({
            itemType: 'event',
            id: ev.id,
            title: ev.title,
            allDay: Boolean(ev.allDay),
            isRecurring: Boolean(ev.isRecurring || ev.recurringEventId),
            writable: ev.writable !== false,
            startMinutes: ev.allDay ? -1 : ev.startMinutes,
            color: ev.color || '#5C728A',
            completed: false,
          });
        });
      state.tasks
        .filter((t) => t.scheduledDate === dateKey && t.scheduledStartMinutes !== null && t.scheduledStartMinutes !== undefined)
        .forEach((t) => {
          const list = getListById(t.listId);
          items.push({
            itemType: 'task',
            id: t.id,
            title: t.title,
            startMinutes: t.scheduledStartMinutes,
            color: list ? list.color : '#466995',
            tags: getTaskTags(t),
            completed: Boolean(t.completed),
          });
        });

      items.sort((a, b) => a.startMinutes - b.startMinutes);

      const maxVisible = 3;
      const visibleItems = items.slice(0, maxVisible);
      const hiddenCount = Math.max(0, items.length - maxVisible);

      const pillsHtml = visibleItems
        .map((item) => {
          const bg = item.color;
          const textColor = getContrastTextColor(item.color);
          const monthTagsHtml = item.tags && item.tags.length > 0
            ? `<div class="month-pill-tags">${item.tags
                .map((tag) => {
                  const tagText = getContrastTextColor(tag.color);
                  return `
                    <span class="month-tag-pill" style="background:${tag.color}; color:${tagText};">
                      <span>${escapeHtml(tag.name)}</span>
                    </span>
                  `;
                })
                .join('')}</div>`
            : '';
          const timeLabel = item.allDay ? 'כל היום' : formatMinutes(item.startMinutes);
          const repeatIconHtml = item.isRecurring
            ? `<span class="month-repeat-icon" title="אירוע מחזורי">${ICONS.repeat(10)}</span>`
            : '';
          return `
            <div
              class="month-pill ${item.completed ? 'is-completed' : ''}"
              draggable="${item.writable === false || item.allDay ? 'false' : 'true'}"
              data-month-item-type="${item.itemType}"
              data-month-item-id="${item.id}"
              style="background:${bg}; color:${textColor};"
              title="${escapeHtml(item.title)} (${timeLabel})"
            >
              <div class="month-pill-main">
                ${repeatIconHtml}
                <span class="month-pill-time">${timeLabel}</span>
                <span class="month-pill-title">${item.itemType === 'task' ? (item.completed ? '✓ ' : '• ') : ''}${escapeHtml(item.title)}</span>
              </div>
              ${monthTagsHtml}
            </div>
          `;
        })
        .join('');

      const moreHtml = hiddenCount > 0
        ? `<button type="button" class="month-more-btn" data-action="jump-to-day" data-date="${dateKey}">+${hiddenCount} נוספים</button>`
        : '';

      cellsHtml += `
        <div
          class="month-day-cell ${isToday ? 'is-today' : ''} ${isOutside ? 'is-outside' : ''} ${isWeekend ? 'is-weekend' : ''}"
          data-month-date="${dateKey}"
        >
          <div class="month-cell-top">
            <button type="button" class="month-day-btn" data-action="jump-to-day" data-date="${dateKey}" title="לחצי למעבר ליום זה">
              ${cursor.getDate()}
            </button>
            <button type="button" class="month-add-btn" data-action="add-event-on-day" data-date="${dateKey}" title="הוספת פגישה ביום זה">+</button>
          </div>
          <div class="month-items-list">
            ${pillsHtml}
            ${moreHtml}
          </div>
        </div>
      `;

      cursor.setDate(cursor.getDate() + 1);
    }

    gridEl.innerHTML = cellsHtml;
  }

  function renderCalendar() {
    const mode = state.ui.calendarMode || 'week';
    const todayKey = toDateKey(new Date());

    // Update mode toggle buttons
    document.getElementById('btnModeDay').classList.toggle('active', mode === 'day');
    document.getElementById('btnModeWeek').classList.toggle('active', mode === 'week');
    document.getElementById('btnModeMonth').classList.toggle('active', mode === 'month');

    // Update wrapper class for mobile horizontal scroll in week mode
    const wrapper = document.getElementById('calendarWrapper');
    wrapper.classList.toggle('mode-week-mobile', mode === 'week');

    if (mode === 'month') {
      document.getElementById('calendarRangeTitle').textContent = formatCalendarTitle([]);
      const existingAllDay = document.getElementById('calAllDayStrip');
      if (existingAllDay) existingAllDay.remove();
      renderMonthCalendar(todayKey);
      return;
    }

    const days = getVisibleDays();

    // Update calendar title
    document.getElementById('calendarRangeTitle').textContent = formatCalendarTitle(days);

    // Render Days Header
    const headerEl = document.getElementById('calendarDaysHeader');
    headerEl.className = `calendar-days-header mode-${mode}`;
    let headerHtml = `<div class="cal-corner"></div>`;
    days.forEach((d) => {
      const key = toDateKey(d);
      const isToday = key === todayKey;
      headerHtml += `
        <div class="cal-day-head ${isToday ? 'is-today' : ''}" data-date="${key}">
          <span class="cal-day-name">${mode === 'day' ? DAY_FULL_HE[d.getDay()] : DAY_SHORT_HE[d.getDay()]}</span>
          <span class="cal-day-num">${d.getDate()}</span>
        </div>
      `;
    });
    headerEl.innerHTML = headerHtml;

    // Render All-Day Events Strip (when any visible day has all-day events)
    const oldAllDay = document.getElementById('calAllDayStrip');
    if (oldAllDay) oldAllDay.remove();
    const visibleDateKeys = days.map((d) => toDateKey(d));
    const hasAnyAllDay = state.events.some(
      (ev) => ev.allDay && visibleDateKeys.includes(ev.date) && isCalendarVisible(ev.googleCalendarId)
    );
    if (hasAnyAllDay) {
      const strip = document.createElement('div');
      strip.id = 'calAllDayStrip';
      strip.className = `cal-allday-strip mode-${mode}`;
      let stripHtml = `<div class="cal-allday-label">כל היום</div>`;
      visibleDateKeys.forEach((dk) => {
        const adEvents = state.events.filter(
          (ev) => ev.allDay && ev.date === dk && isCalendarVisible(ev.googleCalendarId)
        );
        stripHtml += `<div class="cal-allday-cell">${adEvents
          .map((ev) => {
            const bg = ev.color || '#4986E7';
            const tc = getContrastTextColor(bg);
            return `<div class="cal-allday-pill" data-allday-event-id="${ev.id}" style="background:${bg};color:${tc}" title="${escapeHtml(ev.title)}">${escapeHtml(ev.title)}</div>`;
          })
          .join('')}</div>`;
      });
      strip.innerHTML = stripHtml;
      headerEl.insertAdjacentElement('afterend', strip);
    }

    // Render Grid (Time Axis + Day Columns)
    const gridEl = document.getElementById('calendarGrid');
    gridEl.className = `calendar-grid mode-${mode}`;

    let timeAxisHtml = `<div class="time-axis">`;
    for (let h = START_HOUR; h < END_HOUR; h++) {
      timeAxisHtml += `<div class="time-label">${String(h).padStart(2, '0')}:00</div>`;
    }
    timeAxisHtml += `</div>`;

    let columnsHtml = '';
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    days.forEach((d) => {
      const dateKey = toDateKey(d);
      const isToday = dateKey === todayKey;
      const isWeekend = d.getDay() === 5 || d.getDay() === 6;

      // Hour slots
      let slotsHtml = '';
      for (let h = START_HOUR; h < END_HOUR; h++) {
        slotsHtml += `<div class="hour-slot" data-date="${dateKey}" data-hour="${h}" title="לחצי להוספת פגישה בשעה ${String(h).padStart(2, '0')}:00"></div>`;
      }

      // Collect items for this day: both Events and Scheduled Tasks
      const dayItems = [];

      state.events
        .filter((ev) => ev.date === dateKey && !ev.allDay && isCalendarVisible(ev.googleCalendarId))
        .forEach((ev) => {
          dayItems.push({
            key: `event_${ev.id}`,
            itemType: 'event',
            id: ev.id,
            title: ev.title,
            isRecurring: Boolean(ev.isRecurring || ev.recurringEventId),
            writable: ev.writable !== false,
            startMinutes: ev.startMinutes,
            durationMinutes: ev.durationMinutes || 60,
            color: ev.color || '#5C728A',
            completed: false,
            notes: ev.notes || '',
          });
        });

      state.tasks
        .filter((t) => t.scheduledDate === dateKey && t.scheduledStartMinutes !== null && t.scheduledStartMinutes !== undefined)
        .forEach((t) => {
          const list = getListById(t.listId);
          dayItems.push({
            key: `task_${t.id}`,
            itemType: 'task',
            id: t.id,
            title: t.title,
            startMinutes: t.scheduledStartMinutes,
            durationMinutes: t.durationMinutes || 60,
            color: list ? list.color : '#466995',
            tags: getTaskTags(t),
            completed: Boolean(t.completed),
            notes: t.notes || '',
          });
        });

      const overlapLayout = computeOverlapLayout(dayItems);

      let itemsHtml = '';
      dayItems.forEach((item) => {
        const minStart = START_HOUR * 60;
        const maxEnd = END_HOUR * 60;
        const clampedStart = clamp(item.startMinutes, minStart, maxEnd - MIN_DURATION);
        const clampedDuration = clamp(item.durationMinutes, MIN_DURATION, maxEnd - clampedStart);

        const topPx = ((clampedStart - minStart) / 60) * HOUR_HEIGHT;
        const heightPx = Math.max(26, (clampedDuration / 60) * HOUR_HEIGHT - 2);

        const pos = overlapLayout.get(item.key) || { rightPct: 0, widthPct: 100, zIndex: 5, isCascaded: false };
        const widthPct = pos.widthPct;
        const rightPct = pos.rightPct;

        const bg = item.itemType === 'task' ? hexToRgba(item.color, 0.94) : item.color;
        const textColor = getContrastTextColor(item.color);
        const timeRange = `${formatMinutes(clampedStart)}–${formatMinutes(clampedStart + clampedDuration)}`;
        const isShort = clampedDuration <= 35;

        const checkHtml = item.itemType === 'task'
          ? `<input type="checkbox" class="cal-task-check" data-action="cal-toggle-task" data-task-id="${item.id}" ${item.completed ? 'checked' : ''} style="color:${textColor}" title="סימון כבוצעה" />`
          : '';

        const unscheduleBtnHtml = item.itemType === 'task'
          ? `<button type="button" class="cal-unschedule-btn" data-action="unschedule-task" data-task-id="${item.id}" title="הסר מהיומן (המשימה תישאר ברשימה)" aria-label="הסר מהיומן">${ICONS.undo(12)}</button>`
          : item.isRecurring
            ? `<span class="cal-repeat-icon" title="אירוע מחזורי">${ICONS.repeat(11)}</span>`
            : '';

        const calTagsHtml = item.itemType === 'task' && item.tags && item.tags.length > 0
          ? `<div class="cal-item-tags">${item.tags
              .map((tag) => {
                const tagText = getContrastTextColor(tag.color);
                return `
                  <span class="cal-tag-pill" style="background:${tag.color}; color:${tagText};">
                    <span>${escapeHtml(tag.name)}</span>
                  </span>
                `;
              })
              .join('')}</div>`
          : '';

        itemsHtml += `
          <div
            class="cal-item ${item.itemType === 'task' ? 'is-task' : 'is-event'} ${item.completed ? 'is-completed' : ''} ${isShort ? 'is-short' : ''} ${pos.isCascaded ? 'is-cascaded' : ''}"
            draggable="true"
            data-item-type="${item.itemType}"
            data-item-id="${item.id}"
            data-date="${dateKey}"
            data-start="${clampedStart}"
            data-duration="${clampedDuration}"
            style="
              top: ${topPx}px;
              height: ${heightPx}px;
              right: calc(${rightPct}% + 3px);
              width: calc(${widthPct}% - 6px);
              z-index: ${pos.zIndex};
              background-color: ${bg};
              color: ${textColor};
            "
            title="${escapeHtml(item.title)} (${timeRange})"
          >
            <div class="cal-item-top">
              <div class="cal-item-lead">
                ${checkHtml}
                <div class="cal-item-title">${escapeHtml(item.title)}</div>
              </div>
              ${unscheduleBtnHtml}
            </div>
            <div class="cal-item-time">${timeRange}</div>
            ${calTagsHtml}
            <div class="cal-resize-handle" data-resize-handle="true" title="גררי למעלה או למטה לשינוי אורך הזמן"></div>
          </div>
        `;
      });

      // Current time indicator line
      let nowHtml = '';
      if (isToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60) {
        const nowTop = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
        nowHtml = `<div class="now-indicator" style="top:${nowTop}px"></div>`;
      }

      columnsHtml += `
        <div class="day-column ${isToday ? 'is-today' : ''} ${isWeekend ? 'is-weekend' : ''}" data-date="${dateKey}">
          ${slotsHtml}
          ${itemsHtml}
          ${nowHtml}
        </div>
      `;
    });

    gridEl.innerHTML = timeAxisHtml + columnsHtml;
  }

  function scrollCalendarToMorning() {
    const scrollEl = document.getElementById('calendarBodyScroll');
    if (scrollEl) {
      // Scroll gently to 08:00 (1 hour below 07:00)
      scrollEl.scrollTop = HOUR_HEIGHT * 1;
    }
  }

  // =========================================================================
  // RENDER: Overview Grid View
  // =========================================================================

  function renderOverviewView() {
    const grid = document.getElementById('overviewGrid');
    const summaryEl = document.getElementById('overviewSummary');
    if (!grid) return;

    renderTagFilterBar('overviewTagFilters', false);

    const lists = getSortedLists();
    const totalOpen = state.tasks.filter((t) => !t.completed).length;
    const totalScheduled = state.tasks.filter((t) => !t.completed && t.scheduledDate).length;

    if (summaryEl) {
      summaryEl.textContent = `${totalOpen} משימות פתוחות · ${totalScheduled} משובצות ביומן · ${lists.length} רשימות`;
    }

    if (lists.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">${ICONS.layoutGrid(20)}</div>
          <div>עדיין אין רשימות משימות. לחצי על "+ רשימה חדשה" כדי ליצור את הראשונה!</div>
        </div>
      `;
      return;
    }

    const q = searchQuery.trim().toLowerCase();
    const filterTagId = state.ui.activeTagId;

    grid.innerHTML = lists.map((list, index) => {
      const listTasks = state.tasks
        .filter((t) => t.listId === list.id)
        .filter((t) => !q || t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q))
        .filter((t) => !filterTagId || (Array.isArray(t.tagIds) && t.tagIds.includes(filterTagId)))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      const activeTasks = listTasks.filter((t) => !t.completed);
      const completedTasks = listTasks.filter((t) => t.completed);
      const isCollapsed = Boolean(state.ui.collapsedLists[list.id]);

      let tasksHtml = activeTasks
        .map((t) => buildTaskCardHtml(t, { showListChip: false, context: 'overview' }))
        .join('');

      if (activeTasks.length === 0) {
        tasksHtml = `<div class="list-drop-empty">${q || filterTagId ? 'לא נמצאו משימות תואמות' : 'גררי לכאן משימה או הוסיפי חדשה למעלה'}</div>`;
      }

      if (completedTasks.length > 0) {
        const collapseKey = `overview_${list.id}`;
        const isExpanded = Boolean(state.ui.collapsedCompleted[collapseKey]);
        tasksHtml += `
          <div class="completed-section">
            <button type="button" class="completed-toggle" data-toggle-completed="${collapseKey}">
              <span>${isExpanded ? '▾' : '◂'}</span>
              <span>הושלמו (${completedTasks.length})</span>
            </button>
            <div class="completed-list" ${isExpanded ? '' : 'hidden'}>
              ${completedTasks.map((t) => buildTaskCardHtml(t, { showListChip: false, context: 'overview' })).join('')}
            </div>
          </div>
        `;
      }

      const collapsedCountText = activeTasks.length === 0
        ? 'ריקה'
        : activeTasks.length === 1
          ? 'משימה אחת'
          : `${activeTasks.length} משימות`;

      if (!state.ui.cardLayout) state.ui.cardLayout = {};
      const lay = state.ui.cardLayout[list.id] || {};
      const savedW = lay.w || (state.ui.cardWidths && state.ui.cardWidths[list.id]) || 310;
      const savedH = lay.h || null;
      const hasPos = typeof lay.x === 'number' && typeof lay.y === 'number';
      const zIdx = typeof lay.z === 'number' ? lay.z : index + 1;
      const inlinePosStyle = hasPos ? `right:${lay.x}px; top:${lay.y}px;` : '';
      const inlineHeightStyle = savedH && !isCollapsed ? `height:${savedH}px;` : '';

      return `
        <article
          class="list-card ${isCollapsed ? 'is-collapsed' : ''} ${savedH && !isCollapsed ? 'has-custom-height' : ''}"
          data-list-card="${list.id}"
          style="--list-color:${list.color}; --card-width:${savedW}px; ${inlinePosStyle} ${inlineHeightStyle} z-index:${zIdx};"
        >
          <div class="list-card-header" data-list-drag-handle="${list.id}" title="לחצי למזעור/הרחבה, או גררי בחופשיות לכל מקום על המסך">
            <div class="list-card-title-group">
              <span class="list-card-grip" aria-hidden="true">
                <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor">
                  <circle cx="3" cy="3" r="1.3"></circle>
                  <circle cx="9" cy="3" r="1.3"></circle>
                  <circle cx="3" cy="8" r="1.3"></circle>
                  <circle cx="9" cy="8" r="1.3"></circle>
                  <circle cx="3" cy="13" r="1.3"></circle>
                  <circle cx="9" cy="13" r="1.3"></circle>
                </svg>
              </span>
              <div class="list-card-title-trigger" data-action="toggle-collapse-list" data-list-id="${list.id}">
                <span class="list-dot" style="background:${list.color}"></span>
                <h3 class="list-card-title">${escapeHtml(list.name)}</h3>
                <span class="list-card-count">${activeTasks.length}</span>
                <span class="list-collapsed-meta">· ${collapsedCountText}</span>
              </div>
            </div>
            <div class="list-card-controls">
              <div class="mobile-reorder-btns">
                <button type="button" class="task-action-btn" data-action="move-list-up" data-list-id="${list.id}" title="הזז למעלה" ${index === 0 ? 'disabled style="opacity:0.3"' : ''}>↑</button>
                <button type="button" class="task-action-btn" data-action="move-list-down" data-list-id="${list.id}" title="הזז למטה" ${index === lists.length - 1 ? 'disabled style="opacity:0.3"' : ''}>↓</button>
              </div>
              <button type="button" class="task-action-btn list-card-edit-btn" data-action="edit-list" data-list-id="${list.id}" title="עריכת רשימה וצבע">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </button>
              <button type="button" class="list-collapse-btn" data-action="toggle-collapse-list" data-list-id="${list.id}" title="${isCollapsed ? 'הרחבת רשימה' : 'מזעור רשימה'}" aria-label="${isCollapsed ? 'הרחבת רשימה' : 'מזעור רשימה'}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </button>
            </div>
          </div>

          <form class="list-card-add" data-overview-add="${list.id}">
            <input type="text" placeholder="הוסיפי משימה ל${escapeHtml(list.name)}..." autocomplete="off" />
            <button type="submit" class="btn btn-subtle btn-icon-sm" title="הוספת משימה">+</button>
          </form>

          <div class="list-card-tasks" data-list-dropzone="${list.id}">
            ${tasksHtml}
          </div>

          <div class="list-resize-edge" data-list-resize="${list.id}" data-resize-mode="w" title="גררי לשינוי רוחב (לחיצה כפולה לאיפוס)"></div>
          <div class="list-resize-bottom" data-list-resize="${list.id}" data-resize-mode="h" title="גררי לשינוי גובה (לחיצה כפולה לאיפוס)"></div>
          <div class="list-resize-corner" data-list-resize="${list.id}" data-resize-mode="wh" title="גררי לשינוי רוחב וגובה יחד (לחיצה כפולה לאיפוס גובה)"></div>
        </article>
      `;
    }).join('');

    ensureFreeCanvasPositions();
  }

  function ensureFreeCanvasPositions() {
    const grid = document.getElementById('overviewGrid');
    if (!grid || window.innerWidth <= 960) return;

    if (!state.ui.cardLayout) state.ui.cardLayout = {};
    const cards = Array.from(grid.querySelectorAll('.list-card'));
    if (cards.length === 0) return;

    const gap = 18;
    const defaultColW = 310;
    const gridW = Math.max(grid.clientWidth, defaultColW);
    const numCols = Math.max(1, Math.floor((gridW + gap) / (defaultColW + gap)));
    const colHeights = new Array(numCols).fill(0);

    // Seed column heights with already-positioned cards so brand-new cards avoid overlapping them
    let changed = false;
    cards.forEach((card) => {
      const id = card.dataset.listCard;
      const lay = state.ui.cardLayout[id];
      if (lay && typeof lay.x === 'number' && typeof lay.y === 'number') {
        const colIdx = clamp(Math.round(lay.x / (defaultColW + gap)), 0, numCols - 1);
        const cardH = card.offsetHeight || 220;
        colHeights[colIdx] = Math.max(colHeights[colIdx], lay.y + cardH + gap);
      }
    });

    // Pack any unpositioned card neatly into the shortest masonry column (no empty gaps!)
    cards.forEach((card, idx) => {
      const id = card.dataset.listCard;
      const lay = state.ui.cardLayout[id] || {};
      if (typeof lay.x !== 'number' || typeof lay.y !== 'number') {
        let bestCol = 0;
        for (let c = 1; c < numCols; c++) {
          if (colHeights[c] < colHeights[bestCol]) bestCol = c;
        }
        const x = bestCol * (defaultColW + gap);
        const y = colHeights[bestCol];
        const w = lay.w || defaultColW;
        const h = lay.h || null;
        const z = typeof lay.z === 'number' ? lay.z : idx + 1;

        state.ui.cardLayout[id] = { x, y, w, h, z };
        card.style.right = `${x}px`;
        card.style.top = `${y}px`;
        card.style.zIndex = String(z);

        const measuredH = card.offsetHeight || 220;
        colHeights[bestCol] = y + measuredH + gap;
        changed = true;
      }
    });

    if (changed) {
      saveState(state, true);
    }

    updateCanvasMinHeight();
  }

  function updateCanvasMinHeight() {
    const grid = document.getElementById('overviewGrid');
    if (!grid || window.innerWidth <= 960) return;
    let maxBottom = 500;
    grid.querySelectorAll('.list-card').forEach((card) => {
      const topVal = parseFloat(card.style.top) || 0;
      const bottom = topVal + (card.offsetHeight || 200);
      if (bottom > maxBottom) maxBottom = bottom;
    });
    grid.style.minHeight = `${Math.ceil(maxBottom + 80)}px`;
  }

  function renderAll() {
    if (state.ui.activeView === 'schedule') {
      renderScheduleView();
    } else {
      renderOverviewView();
    }
    updateMobileCounts();
  }

  // =========================================================================
  // Data Mutations (Tasks, Events, Lists)
  // =========================================================================

  function addTask(title, listId) {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const lists = getSortedLists();
    let targetListId = listId;
    if (!targetListId || targetListId === 'all' || !getListById(targetListId)) {
      if (lists.length === 0) {
        const newList = { id: uid('list'), name: 'כללי', color: COLOR_PALETTE[0].hex, order: 0 };
        state.lists.push(newList);
        targetListId = newList.id;
      } else {
        targetListId = lists[0].id;
      }
    }

    const listTasks = state.tasks.filter((t) => t.listId === targetListId);
    const minOrder = listTasks.reduce((min, t) => Math.min(min, t.order ?? 0), 0);

    const tempId = uid('task');
    const newTask = {
      id: tempId,
      listId: targetListId,
      title: cleanTitle,
      notes: '',
      completed: false,
      durationMinutes: null,
      scheduledDate: null,
      scheduledStartMinutes: null,
      tagIds: state.ui.activeTagId ? [state.ui.activeTagId] : [],
      order: minOrder - 1,
    };
    state.tasks.push(newTask);

    saveState();
    renderAll();

    if (isGoogleSession()) {
      executeGoogleWrite({
        label: 'הוספת משימה',
        action: () => window.GoogleSync.createTask(targetListId, { title: newTask.title, notes: newTask.notes || '' }),
        onSuccess: (created) => {
          if (created && created.id) {
            const oldTempId = newTask.id;
            newTask.id = created.id;
            if (oldTempId !== created.id) {
              delete googleMeta.taskMeta[oldTempId];
            }
            saveGoogleMeta();
            renderAll();
          }
        },
      });
    }
  }

  function toggleTaskComplete(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.completed = !task.completed;
    saveState();
    renderAll();

    if (isGoogleSession()) {
      executeGoogleWrite({
        label: 'עדכון סטטוס משימה',
        action: async () => {
          if (String(task.id).startsWith('task_')) {
            const created = await window.GoogleSync.createTask(task.listId, { title: task.title, notes: task.notes || '' });
            if (created && created.id) {
              const oldId = task.id;
              task.id = created.id;
              delete googleMeta.taskMeta[oldId];
              saveGoogleMeta();
            }
          }
          return window.GoogleSync.updateTask(task.listId, task.id, {
            status: task.completed ? 'completed' : 'needsAction',
            completed: task.completed ? new Date().toISOString() : null,
          });
        },
      });
    }
  }

  function scheduleTask(taskId, dateKey, startMinutes, showFeedback = true) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const prevDate = task.scheduledDate;
    const prevStart = task.scheduledStartMinutes;

    const dur = task.durationMinutes || 60;
    const clampedStart = clamp(startMinutes, START_HOUR * 60, END_HOUR * 60 - dur);

    task.scheduledDate = dateKey;
    task.scheduledStartMinutes = clampedStart;
    saveState();
    renderAll();
    syncTaskScheduleToGoogle(task);

    if (showFeedback) {
      showToast(
        `המשימה שובצה ל${formatShortScheduleHe(dateKey, clampedStart)}`,
        () => {
          task.scheduledDate = prevDate;
          task.scheduledStartMinutes = prevStart;
          saveState();
          renderAll();
          syncTaskScheduleToGoogle(task);
        },
        'ביטול'
      );
    }
  }

  function unscheduleTask(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || !task.scheduledDate) return;

    const prevDate = task.scheduledDate;
    const prevStart = task.scheduledStartMinutes;

    task.scheduledDate = null;
    task.scheduledStartMinutes = null;
    saveState();
    renderAll();
    syncTaskScheduleToGoogle(task);

    showToast(
      'המשימה הוסרה מהיומן ונשארה ברשימה שלך',
      () => {
        task.scheduledDate = prevDate;
        task.scheduledStartMinutes = prevStart;
        saveState();
        renderAll();
        syncTaskScheduleToGoogle(task);
      },
      'החזר ליומן'
    );
  }

  function deleteTask(taskId) {
    const idx = state.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const [removed] = state.tasks.splice(idx, 1);
    saveState();
    renderAll();

    if (isGoogleSession()) {
      const oldCalId = removed.googleCalendarId || getPrimaryWritableCalendarId();
      if (!String(removed.id).startsWith('task_')) {
        executeGoogleWrite({
          label: 'מחיקת משימה',
          action: async () => {
            if (removed.googleEventId) {
              await window.GoogleSync.deleteCalendarEvent(oldCalId, removed.googleEventId).catch(() => {});
            }
            return window.GoogleSync.deleteTask(removed.listId, removed.id);
          },
          successToast: `המשימה "${removed.title}" נמחקה`,
        });
      } else {
        showToast(`המשימה "${removed.title}" נמחקה`);
      }
      return;
    }

    showToast(
      `המשימה "${removed.title}" נמחקה`,
      () => {
        state.tasks.splice(idx, 0, removed);
        saveState();
        renderAll();
      },
      'שחזור'
    );
  }

  function moveEvent(eventId, dateKey, startMinutes) {
    const ev = state.events.find((e) => e.id === eventId);
    if (!ev) return;
    if (isGoogleSession() && ev.writable === false) {
      showToast('אירוע זה נמצא ביומן לצפייה בלבד ולא ניתן להזיז אותו');
      return;
    }

    const dur = ev.durationMinutes || 60;
    const clampedStart = clamp(startMinutes, START_HOUR * 60, END_HOUR * 60 - dur);

    // If recurring event, prompt the 3-option scope modal (this / following / all)
    if (ev.isRecurring || ev.recurringEventId) {
      askRecurrenceScope(
        'הזזת אירוע מחזורי',
        'אירוע זה הוא חלק מסדרה מחזורית. על אילו אירועים להחיל את השינוי?',
        async (scope) => {
          const snapshot = { ...ev };
          ev.date = dateKey;
          ev.startMinutes = clampedStart;
          renderAll();

          if (isGoogleSession()) {
            const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
            await executeGoogleWrite({
              label: 'הזזת אירוע מחזורי',
              action: () =>
                window.GoogleSync.updateRecurringEvent(calId, snapshot, scope, {
                  date: dateKey,
                  startMinutes: clampedStart,
                  durationMinutes: dur,
                }),
              onSuccess: async () => {
                showToast(
                  scope === 'this'
                    ? `האירוע הועבר ל${formatShortScheduleHe(dateKey, clampedStart)}`
                    : scope === 'following'
                      ? 'האירוע והבאים אחריו עודכנו'
                      : 'כל האירועים בסדרה עודכנו'
                );
                await syncFromGoogle(true);
              },
            });
          } else {
            applyLocalRecurringMove(snapshot, scope, dateKey, clampedStart, dur);
          }
        },
        () => renderAll()
      );
      return;
    }

    const prevDate = ev.date;
    const prevStart = ev.startMinutes;

    ev.date = dateKey;
    ev.startMinutes = clampedStart;
    saveState();
    renderAll();

    if (isGoogleSession()) {
      const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
      executeGoogleWrite({
        label: 'הזזת פגישה',
        action: () =>
          window.GoogleSync.updateCalendarEvent(calId, ev.rawEventId || ev.id, {
            date: ev.date,
            startMinutes: ev.startMinutes,
            durationMinutes: ev.durationMinutes || 60,
          }),
      });
    }

    showToast(
      `הפגישה הועברה ל${formatShortScheduleHe(dateKey, clampedStart)}`,
      () => {
        ev.date = prevDate;
        ev.startMinutes = prevStart;
        saveState();
        renderAll();
        if (isGoogleSession()) {
          const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
          executeGoogleWrite({
            label: 'ביטול הזזת פגישה',
            action: () =>
              window.GoogleSync.updateCalendarEvent(calId, ev.rawEventId || ev.id, {
                date: ev.date,
                startMinutes: ev.startMinutes,
                durationMinutes: ev.durationMinutes || 60,
              }),
          });
        }
      },
      'ביטול'
    );
  }

  function applyLocalRecurringMove(origEv, scope, newDate, newStart, newDur) {
    const groupId = origEv.recurringEventId;
    if (scope === 'this' || !groupId) {
      saveState();
      renderAll();
      return;
    }
    const dayDelta = Math.round((parseDateKey(newDate) - parseDateKey(origEv.date)) / 86400000);
    state.events.forEach((item) => {
      if (item.recurringEventId !== groupId) return;
      if (scope === 'following' && item.date < origEv.date) return;
      if (item.id !== origEv.id) {
        item.date = toDateKey(addDays(parseDateKey(item.date), dayDelta));
        item.startMinutes = newStart;
        item.durationMinutes = newDur;
      }
    });
    saveState();
    renderAll();
    showToast(scope === 'following' ? 'האירוע והבאים אחריו עודכנו' : 'כל הסדרה עודכנה');
  }

  function moveTaskToList(taskId, targetListId, beforeTaskId = null) {
    const task = state.tasks.find((t) => t.id === taskId);
    const targetList = getListById(targetListId);
    if (!task || !targetList) return;

    const oldListId = task.listId;
    const oldTaskId = task.id;
    const changedList = oldListId !== targetListId;
    task.listId = targetListId;

    // Reorder tasks in target list
    const siblings = state.tasks
      .filter((t) => t.listId === targetListId && t.id !== taskId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    if (beforeTaskId) {
      const insertIdx = siblings.findIndex((t) => t.id === beforeTaskId);
      if (insertIdx !== -1) {
        siblings.splice(insertIdx, 0, task);
      } else {
        siblings.push(task);
      }
    } else {
      siblings.push(task);
    }

    siblings.forEach((t, i) => {
      t.order = i;
    });

    saveState();
    renderAll();

    if (changedList) {
      if (isGoogleSession()) {
        // Google Tasks requires creating in target list and deleting from source list
        executeGoogleWrite({
          label: 'העברת משימה לרשימה אחרת',
          action: async () => {
            const created = await window.GoogleSync.createTask(targetListId, { title: task.title, notes: task.notes || '' });
            if (created && created.id) {
              const newId = created.id;
              if (task.completed) {
                await window.GoogleSync.updateTask(targetListId, newId, {
                  status: 'completed',
                  completed: new Date().toISOString(),
                }).catch(() => {});
              }
              task.id = newId;
              delete googleMeta.taskMeta[oldTaskId];
              saveGoogleMeta();
              if (!String(oldTaskId).startsWith('task_')) {
                await window.GoogleSync.deleteTask(oldListId, oldTaskId).catch(() => {});
              }
              renderAll();
            }
          },
          successToast: `המשימה הועברה לרשימה "${targetList.name}"`,
        });
      } else {
        showToast(`המשימה הועברה לרשימה "${targetList.name}"`);
      }
    }
  }

  function reorderLists(draggedListId, targetListId) {
    if (draggedListId === targetListId) return;
    const lists = getSortedLists();
    const fromIdx = lists.findIndex((l) => l.id === draggedListId);
    const toIdx = lists.findIndex((l) => l.id === targetListId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = lists.splice(fromIdx, 1);
    lists.splice(toIdx, 0, moved);
    lists.forEach((l, idx) => {
      l.order = idx;
    });

    saveState();
    renderAll();
  }

  function shiftListOrder(listId, delta) {
    const lists = getSortedLists();
    const idx = lists.findIndex((l) => l.id === listId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= lists.length) return;
    reorderLists(listId, lists[targetIdx].id);
  }

  // =========================================================================
  // Modals Helpers
  // =========================================================================

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => {
      m.classList.remove('open');
      m.setAttribute('aria-hidden', 'true');
    });
  }

  function renderColorSwatches(containerId, selectedHex, onSelect) {
    const el = document.getElementById(containerId);
    if (!el) return;

    const normSelected = (selectedHex || COLOR_PALETTE[0].hex).toLowerCase();
    const isPreset = COLOR_PALETTE.some((c) => c.hex.toLowerCase() === normSelected);
    const isRecent = recentColors.some((rc) => rc.toLowerCase() === normSelected);
    const inputId = `${containerId}_spectrum`;
    const selectedName = getColorDisplayName(normSelected);

    const recentHtml = recentColors.length > 0
      ? `
        <div class="recent-colors-block">
          <span class="recent-colors-label">צבעים אחרונים מהספקטרום</span>
          <div class="recent-colors-row">
            ${recentColors
              .map(
                (rc) => `
                  <button
                    type="button"
                    class="color-swatch ${rc.toLowerCase() === normSelected ? 'selected' : ''}"
                    style="background:${rc}"
                    data-color="${rc}"
                    title="צבע אחרון (${rc})"
                    aria-label="צבע אחרון ${rc}"
                  ></button>
                `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    el.innerHTML = `
      <div class="selected-color-bar">
        <span class="selected-color-dot" style="background:${normSelected}"></span>
        <span class="selected-color-name">${escapeHtml(selectedName)}</span>
      </div>
      <div class="color-swatches">
        ${COLOR_PALETTE.map(
          (c) => `
            <button
              type="button"
              class="color-swatch ${c.hex.toLowerCase() === normSelected ? 'selected' : ''}"
              style="background:${c.hex}"
              data-color="${c.hex}"
              title="${c.name}"
              aria-label="${c.name}"
            ></button>
          `
        ).join('')}
      </div>
      ${recentHtml}
      <div class="custom-color-row">
        <span class="spectrum-btn ${!isPreset && !isRecent ? 'selected' : ''}" title="בחירת צבע חופשי מספקטרום הצבעים">
          <input type="color" id="${inputId}" value="${normSelected}" aria-label="בחירת צבע חופשי" />
        </span>
        <span class="custom-color-preview" style="background:${normSelected}"></span>
        <label for="${inputId}" class="custom-color-label">בחירה חופשית מספקטרום הצבעים</label>
      </div>
    `;

    const colorInput = el.querySelector(`#${inputId}`);
    const spectrumWrap = el.querySelector('.spectrum-btn');
    const previewDot = el.querySelector('.custom-color-preview');
    const barDot = el.querySelector('.selected-color-dot');
    const barName = el.querySelector('.selected-color-name');

    el.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.color;
        onSelect(hex);
        el.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        if (spectrumWrap) spectrumWrap.classList.remove('selected');
        if (colorInput) colorInput.value = hex;
        if (previewDot) previewDot.style.background = hex;
        if (barDot) barDot.style.background = hex;
        if (barName) barName.textContent = getColorDisplayName(hex);
      });
    });

    if (colorInput) {
      colorInput.addEventListener('input', (ev) => {
        const hex = ev.target.value;
        onSelect(hex);
        el.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('selected'));
        if (spectrumWrap) spectrumWrap.classList.add('selected');
        if (previewDot) previewDot.style.background = hex;
        if (barDot) barDot.style.background = hex;
        if (barName) barName.textContent = getColorDisplayName(hex);
      });
      colorInput.addEventListener('change', (ev) => {
        const hex = ev.target.value;
        recordRecentColor(hex);
        renderColorSwatches(containerId, hex, onSelect);
      });
    }
  }

  function renderTaskModalTagPicker() {
    const el = document.getElementById('taskModalTagsPicker');
    if (!el) return;

    const tags = state.tags || [];
    if (tags.length === 0) {
      el.innerHTML = `<span class="tags-empty-hint">עדיין אין תגים. לחצי על "+ ניהול / תג חדש" כדי ליצור תג צבעוני.</span>`;
      return;
    }

    el.innerHTML = tags
      .map((tag) => {
        const isSelected = editingTaskTagIds.has(tag.id);
        const contrast = getContrastTextColor(tag.color);
        const bg = isSelected ? tag.color : hexToRgba(tag.color, 0.22);
        const border = isSelected ? tag.color : hexToRgba(tag.color, 0.55);
        const textCol = isSelected ? contrast : 'var(--text-primary)';
        return `
          <button
            type="button"
            class="tag-select-chip ${isSelected ? 'selected' : ''}"
            data-action="toggle-task-modal-tag"
            data-tag-id="${tag.id}"
            style="background:${bg}; border-color:${border}; color:${textCol};"
          >
            <span>${escapeHtml(tag.name)}</span>
            ${isSelected ? '<span class="tag-select-check">✓</span>' : ''}
          </button>
        `;
      })
      .join('');
  }

  function resetTagForm() {
    document.getElementById('tagEditId').value = '';
    document.getElementById('tagNameInput').value = '';
    document.getElementById('tagFormLabel').textContent = 'יצירת תג חדש';
    document.getElementById('btnSaveTag').textContent = 'הוספת תג';
    document.getElementById('btnCancelTagEdit').hidden = true;
    selectedTagColor = COLOR_PALETTE[(state.tags.length + 3) % COLOR_PALETTE.length].hex;
    renderColorSwatches('tagColorSwatches', selectedTagColor, (hex) => {
      selectedTagColor = hex;
    });
  }

  function renderTagsManageList() {
    const el = document.getElementById('tagsManageList');
    if (!el) return;

    const tags = state.tags || [];
    if (tags.length === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:16px 8px">אין עדיין תגים. צרי את התג הראשון שלך למעלה!</div>`;
      return;
    }

    el.innerHTML = tags
      .map((tag) => {
        const count = state.tasks.filter((t) => Array.isArray(t.tagIds) && t.tagIds.includes(tag.id)).length;
        const countText = count === 0 ? 'לא משויך' : count === 1 ? 'משימה אחת' : `${count} משימות`;
        const contrast = getContrastTextColor(tag.color);
        return `
          <div class="tag-manage-row">
            <div class="tag-manage-info">
              <span
                class="task-tag-pill"
                style="background:${tag.color}; color:${contrast}; font-size:12.5px; padding:3px 11px;"
              >
                <span>${escapeHtml(tag.name)}</span>
              </span>
              <span class="tag-manage-count">${countText}</span>
            </div>
            <div class="tag-manage-actions">
              <button type="button" class="task-action-btn" data-action="edit-tag" data-tag-id="${tag.id}" title="עריכת תג">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </button>
              <button type="button" class="task-action-btn delete" data-action="delete-tag" data-tag-id="${tag.id}" title="מחיקת תג">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                  <path d="M10 11v6"></path>
                  <path d="M14 11v6"></path>
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openTagsModal() {
    resetTagForm();
    renderTagsManageList();
    openModal('tagsModal');
    setTimeout(() => document.getElementById('tagNameInput').focus(), 50);
  }

  function openTaskModal(taskId, focusSchedule = false) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    document.getElementById('taskModalTitle').textContent = focusSchedule ? 'שיבוץ ועריכת משימה' : 'עריכת משימה';
    document.getElementById('taskEditId').value = task.id;
    document.getElementById('taskTitleInput').value = task.title;
    document.getElementById('taskNotesInput').value = task.notes || '';

    // Populate list select
    const listSelect = document.getElementById('taskListSelect');
    listSelect.innerHTML = getSortedLists()
      .map((l) => `<option value="${l.id}" ${l.id === task.listId ? 'selected' : ''}>${escapeHtml(l.name)}</option>`)
      .join('');

    // Ensure duration option exists (or select empty "ללא זמן מוגדר" when unset)
    const durSelect = document.getElementById('taskDurationSelect');
    const durVal = task.durationMinutes ? String(task.durationMinutes) : '';
    if (durVal && !Array.from(durSelect.options).some((o) => o.value === durVal)) {
      const opt = document.createElement('option');
      opt.value = durVal;
      opt.textContent = formatDurationHe(Number(durVal));
      durSelect.appendChild(opt);
    }
    durSelect.value = durVal;

    const isScheduled = Boolean(task.scheduledDate && task.scheduledStartMinutes !== null && task.scheduledStartMinutes !== undefined);
    const dateInput = document.getElementById('taskScheduleDate');
    const timeInput = document.getElementById('taskScheduleTime');

    if (isScheduled) {
      dateInput.value = task.scheduledDate;
      timeInput.value = formatMinutes(task.scheduledStartMinutes);
    } else if (focusSchedule) {
      dateInput.value = toDateKey(currentDate);
      timeInput.value = '10:00';
    } else {
      dateInput.value = '';
      timeInput.value = '';
    }

    document.getElementById('taskUnscheduleBox').hidden = !isScheduled;

    editingTaskTagIds = new Set(Array.isArray(task.tagIds) ? task.tagIds : []);
    renderTaskModalTagPicker();

    openModal('taskModal');
    setTimeout(() => {
      if (focusSchedule) {
        dateInput.focus();
      } else {
        document.getElementById('taskTitleInput').focus();
      }
    }, 50);
  }

  // =========================================================================
  // Recurrence Form (RRULE Builder / Parser) & 3-Option Scope Modal
  // =========================================================================

  function updateRecurrenceFormUI() {
    const preset = document.getElementById('eventRecurrenceSelect').value;
    const customBox = document.getElementById('customRecurrenceBox');
    customBox.hidden = preset !== 'custom';

    const freq = document.getElementById('recFreqSelect').value;
    document.getElementById('recWeekdaysWrap').hidden = freq !== 'WEEKLY';

    const endType = document.querySelector('input[name="recEndType"]:checked')?.value || 'never';
    document.getElementById('recEndDateInput').disabled = endType !== 'until';
    document.getElementById('recEndCountInput').disabled = endType !== 'count';
  }

  function resetRecurrenceForm(dateKey) {
    document.getElementById('eventRecurrenceSelect').value = 'none';
    document.getElementById('recIntervalInput').value = '1';
    document.getElementById('recFreqSelect').value = 'WEEKLY';

    const dayIdx = parseDateKey(dateKey || toDateKey(currentDate)).getDay();
    const defaultDayCode = RRULE_DAY_CODES[dayIdx];
    document.querySelectorAll('[data-rec-day]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.recDay === defaultDayCode);
    });

    const neverRadio = document.querySelector('input[name="recEndType"][value="never"]');
    if (neverRadio) neverRadio.checked = true;
    document.getElementById('recEndDateInput').value = toDateKey(addDays(parseDateKey(dateKey || toDateKey(currentDate)), 60));
    document.getElementById('recEndCountInput').value = '10';
    editingEventOriginalRRuleStr = '';
    updateRecurrenceFormUI();
  }

  function applyRRuleToForm(recurrenceArr, fallbackDateKey) {
    resetRecurrenceForm(fallbackDateKey);
    const ruleLine = (recurrenceArr || []).find((l) => l.startsWith('RRULE:'));
    if (!ruleLine) return;

    editingEventOriginalRRuleStr = ruleLine;
    const parts = {};
    ruleLine
      .slice(6)
      .split(';')
      .forEach((kv) => {
        const [k, v] = kv.split('=');
        if (k && v) parts[k.toUpperCase()] = v;
      });

    const freq = parts.FREQ || 'WEEKLY';
    const interval = Number(parts.INTERVAL) || 1;
    const byday = parts.BYDAY ? parts.BYDAY.split(',').map((s) => s.trim()) : [];
    const hasEnd = Boolean(parts.UNTIL || parts.COUNT);
    const dayCode = RRULE_DAY_CODES[parseDateKey(fallbackDateKey || toDateKey(currentDate)).getDay()];

    // Detect clean presets first
    if (!hasEnd && freq === 'DAILY' && interval === 1) {
      document.getElementById('eventRecurrenceSelect').value = 'daily';
    } else if (!hasEnd && freq === 'WEEKLY' && interval === 1 && (byday.length === 0 || (byday.length === 1 && byday[0] === dayCode))) {
      document.getElementById('eventRecurrenceSelect').value = 'weekly';
    } else if (!hasEnd && freq === 'WEEKLY' && interval === 2 && (byday.length === 0 || (byday.length === 1 && byday[0] === dayCode))) {
      document.getElementById('eventRecurrenceSelect').value = 'biweekly';
    } else if (!hasEnd && freq === 'MONTHLY' && interval === 1 && byday.length === 0) {
      document.getElementById('eventRecurrenceSelect').value = 'monthly';
    } else if (!hasEnd && freq === 'YEARLY' && interval === 1) {
      document.getElementById('eventRecurrenceSelect').value = 'yearly';
    } else {
      document.getElementById('eventRecurrenceSelect').value = 'custom';
      document.getElementById('recIntervalInput').value = String(interval);
      document.getElementById('recFreqSelect').value = freq;
      if (byday.length > 0) {
        document.querySelectorAll('[data-rec-day]').forEach((btn) => {
          btn.classList.toggle('selected', byday.includes(btn.dataset.recDay));
        });
      }
      if (parts.UNTIL) {
        const m = parts.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);
        if (m) {
          const untilRadio = document.querySelector('input[name="recEndType"][value="until"]');
          if (untilRadio) untilRadio.checked = true;
          document.getElementById('recEndDateInput').value = `${m[1]}-${m[2]}-${m[3]}`;
        }
      } else if (parts.COUNT) {
        const countRadio = document.querySelector('input[name="recEndType"][value="count"]');
        if (countRadio) countRadio.checked = true;
        document.getElementById('recEndCountInput').value = String(Number(parts.COUNT) || 10);
      }
    }
    updateRecurrenceFormUI();
  }

  function buildRecurrenceFromForm(dateKey) {
    const preset = document.getElementById('eventRecurrenceSelect').value;
    if (!preset || preset === 'none') return [];

    const dayCode = RRULE_DAY_CODES[parseDateKey(dateKey || toDateKey(currentDate)).getDay()];
    if (preset === 'daily') return ['RRULE:FREQ=DAILY'];
    if (preset === 'weekly') return [`RRULE:FREQ=WEEKLY;BYDAY=${dayCode}`];
    if (preset === 'biweekly') return [`RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=${dayCode}`];
    if (preset === 'monthly') return ['RRULE:FREQ=MONTHLY'];
    if (preset === 'yearly') return ['RRULE:FREQ=YEARLY'];

    // Custom RRULE
    const freq = document.getElementById('recFreqSelect').value || 'WEEKLY';
    const interval = clamp(Number(document.getElementById('recIntervalInput').value) || 1, 1, 99);
    const pieces = [`FREQ=${freq}`];
    if (interval > 1) pieces.push(`INTERVAL=${interval}`);

    if (freq === 'WEEKLY') {
      const selectedDays = Array.from(document.querySelectorAll('[data-rec-day].selected')).map((b) => b.dataset.recDay);
      if (selectedDays.length > 0) {
        pieces.push(`BYDAY=${selectedDays.join(',')}`);
      } else {
        pieces.push(`BYDAY=${dayCode}`);
      }
    }

    const endType = document.querySelector('input[name="recEndType"]:checked')?.value || 'never';
    if (endType === 'until') {
      const endDate = document.getElementById('recEndDateInput').value;
      if (endDate) {
        pieces.push(`UNTIL=${endDate.replace(/-/g, '')}T235959Z`);
      }
    } else if (endType === 'count') {
      const count = clamp(Number(document.getElementById('recEndCountInput').value) || 10, 1, 365);
      pieces.push(`COUNT=${count}`);
    }

    return [`RRULE:${pieces.join(';')}`];
  }

  function askRecurrenceScope(title, subtitle, onConfirm, onCancel = null) {
    document.getElementById('recurrenceScopeTitle').textContent = title;
    document.getElementById('recurrenceScopeSubtitle').textContent = subtitle;
    const defaultRadio = document.querySelector('input[name="recurrenceScope"][value="this"]');
    if (defaultRadio) defaultRadio.checked = true;
    pendingRecurrenceAction = { onConfirm, onCancel };
    openModal('recurrenceScopeModal');
  }

  function cancelRecurrenceScope() {
    const pending = pendingRecurrenceAction;
    pendingRecurrenceAction = null;
    closeModal('recurrenceScopeModal');
    if (pending && typeof pending.onCancel === 'function') {
      pending.onCancel();
    }
  }

  function openEventModal(eventId = null, prefillDate = null, prefillStartMinutes = null) {
    const isEdit = Boolean(eventId);
    const ev = isEdit ? state.events.find((e) => e.id === eventId) : null;

    if (ev && isGoogleSession() && ev.writable === false) {
      showToast(`"${ev.title}" (${ev.calendarName || 'יומן צפייה'}) — אירוע לצפייה בלבד`);
      return;
    }

    const eventDateKey = ev ? ev.date : (prefillDate || toDateKey(currentDate));
    document.getElementById('eventModalTitle').textContent = isEdit
      ? (ev && (ev.isRecurring || ev.recurringEventId) ? 'עריכת פגישה מחזורית' : 'עריכת פגישה')
      : 'פגישה חדשה';
    document.getElementById('eventEditId').value = ev ? ev.id : '';
    document.getElementById('eventTitleInput').value = ev ? ev.title : '';
    document.getElementById('eventDateInput').value = eventDateKey;
    document.getElementById('eventTimeInput').value = ev
      ? formatMinutes(ev.startMinutes)
      : formatMinutes(prefillStartMinutes ?? 10 * 60);
    document.getElementById('eventNotesInput').value = ev ? (ev.notes || '') : '';

    // Show writable Google Calendars dropdown when creating an event in Google mode
    const calField = document.getElementById('eventCalendarField');
    const calSelect = document.getElementById('eventCalendarSelect');
    const writableCals = googleCalendars.filter((c) => c.writable);
    if (isGoogleSession() && !isEdit && writableCals.length > 0) {
      calField.hidden = false;
      const defaultCalId = getPrimaryWritableCalendarId();
      calSelect.innerHTML = writableCals
        .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === defaultCalId ? 'selected' : ''}>${escapeHtml(c.summary)}</option>`)
        .join('');
    } else {
      calField.hidden = true;
    }

    const durSelect = document.getElementById('eventDurationSelect');
    const durVal = String(ev ? (ev.durationMinutes || 60) : 60);
    if (!Array.from(durSelect.options).some((o) => o.value === durVal)) {
      const opt = document.createElement('option');
      opt.value = durVal;
      opt.textContent = formatDurationHe(Number(durVal));
      durSelect.appendChild(opt);
    }
    durSelect.value = durVal;

    // Recurrence form state
    resetRecurrenceForm(eventDateKey);
    if (ev && Array.isArray(ev.recurrence) && ev.recurrence.length > 0) {
      applyRRuleToForm(ev.recurrence, eventDateKey);
    } else if (ev && ev.recurringEventId && isGoogleSession()) {
      // Load master series RRULE from Google Calendar on demand
      const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
      const targetEvId = ev.id;
      window.GoogleSync.fetchCalendarEvent(calId, ev.recurringEventId)
        .then((master) => {
          if (document.getElementById('eventEditId').value !== targetEvId) return;
          if (master && Array.isArray(master.recurrence)) {
            ev.recurrence = master.recurrence;
            applyRRuleToForm(master.recurrence, eventDateKey);
          }
        })
        .catch(() => {});
    }

    const defaultNewEventColor = isGoogleSession() && !isEdit && writableCals.length > 0
      ? getEffectiveCalendarColor(writableCals.find((c) => c.id === calSelect.value) || writableCals[0])
      : '#4986E7';
    selectedEventColor = ev ? ev.color : defaultNewEventColor;
    renderColorSwatches('eventColorSwatches', selectedEventColor, (hex) => {
      selectedEventColor = hex;
    });

    document.getElementById('btnDeleteEventModal').hidden = !isEdit;
    openModal('eventModal');
    setTimeout(() => document.getElementById('eventTitleInput').focus(), 50);
  }

  function openListModal(listId = null) {
    const isEdit = Boolean(listId);
    const list = isEdit ? getListById(listId) : null;

    document.getElementById('listModalTitle').textContent = isEdit ? 'עריכת רשימה' : 'רשימה חדשה';
    document.getElementById('listEditId').value = list ? list.id : '';
    document.getElementById('listNameInput').value = list ? list.name : '';

    const nextDefaultColor = COLOR_PALETTE[state.lists.length % COLOR_PALETTE.length].hex;
    selectedListColor = list ? list.color : nextDefaultColor;
    renderColorSwatches('listColorSwatches', selectedListColor, (hex) => {
      selectedListColor = hex;
    });

    document.getElementById('btnDeleteListModal').hidden = !isEdit || state.lists.length <= 1;
    openModal('listModal');
    setTimeout(() => document.getElementById('listNameInput').focus(), 50);
  }

  function openConfirmModal(title, message, onConfirm) {
    document.getElementById('confirmModalTitle').textContent = title;
    document.getElementById('confirmModalMessage').textContent = message;
    confirmCallback = onConfirm;
    openModal('confirmModal');
  }

  // =========================================================================
  // Drag & Drop Helpers (Calendar + Overview)
  // =========================================================================

  function clearDropPreviews() {
    if (activeDropPreview) {
      activeDropPreview.remove();
      activeDropPreview = null;
    }
    document.querySelectorAll('.day-column.drag-over, .month-day-cell.drag-over').forEach((el) => el.classList.remove('drag-over'));
    document.querySelectorAll('.list-card.task-drop-target, .list-card.list-drag-over').forEach((el) => {
      el.classList.remove('task-drop-target', 'list-drag-over');
    });
    document.querySelectorAll('.task-item.task-drag-over-top').forEach((el) => {
      el.classList.remove('task-drag-over-top');
    });
  }

  function computeSnappedMinutesFromEvent(e, colEl, durationMinutes, grabOffsetPx = 0) {
    // colEl.getBoundingClientRect().top already accounts for scroll offset, header, and all-day strip
    const rect = colEl.getBoundingClientRect();
    const topEdgeRelY = (e.clientY - grabOffsetPx) - rect.top;
    const rawMinutes = START_HOUR * 60 + (topEdgeRelY / HOUR_HEIGHT) * 60;
    const snapped = Math.round(rawMinutes / SNAP_MINUTES) * SNAP_MINUTES;
    return clamp(snapped, START_HOUR * 60, END_HOUR * 60 - durationMinutes);
  }

  function updateCalendarDropPreview(colEl, startMinutes, durationMinutes, title) {
    if (!activeDropPreview) {
      activeDropPreview = document.createElement('div');
      activeDropPreview.className = 'drop-preview';
    }
    if (activeDropPreview.parentElement !== colEl) {
      document.querySelectorAll('.day-column.drag-over, .month-day-cell.drag-over').forEach((el) => el.classList.remove('drag-over'));
      colEl.classList.add('drag-over');
      colEl.appendChild(activeDropPreview);
    }

    const topPx = ((startMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
    const heightPx = Math.max(26, (durationMinutes / 60) * HOUR_HEIGHT - 2);
    activeDropPreview.style.top = `${topPx}px`;
    activeDropPreview.style.height = `${heightPx}px`;
    activeDropPreview.innerHTML = `
      <span class="drop-preview-time">${formatMinutes(startMinutes)}–${formatMinutes(startMinutes + durationMinutes)}</span>
      <span class="drop-preview-title">${escapeHtml(title)}</span>
    `;
  }

  // =========================================================================
  // Calendar Block Vertical Resize (Smooth Pointer Events)
  // =========================================================================

  function initCalendarResize(e, handleEl) {
    const blockEl = handleEl.closest('.cal-item');
    if (!blockEl) return;

    e.preventDefault();
    e.stopPropagation();

    const itemType = blockEl.dataset.itemType;
    const itemId = blockEl.dataset.itemId;
    const startMinutes = Number(blockEl.dataset.start);
    const initialDuration = Number(blockEl.dataset.duration);
    const startY = e.clientY;
    let newDuration = initialDuration;

    blockEl.setAttribute('draggable', 'false');
    blockEl.classList.add('resizing');

    const timeLabelEl = blockEl.querySelector('.cal-item-time');

    function onPointerMove(moveEvent) {
      const deltaY = moveEvent.clientY - startY;
      const deltaMinutes = Math.round(((deltaY / HOUR_HEIGHT) * 60) / SNAP_MINUTES) * SNAP_MINUTES;
      const maxDuration = END_HOUR * 60 - startMinutes;
      newDuration = clamp(initialDuration + deltaMinutes, MIN_DURATION, maxDuration);

      const newHeightPx = Math.max(26, (newDuration / 60) * HOUR_HEIGHT - 2);
      blockEl.style.height = `${newHeightPx}px`;
      blockEl.classList.toggle('is-short', newDuration <= 35);
      if (timeLabelEl) {
        timeLabelEl.textContent = `${formatMinutes(startMinutes)}–${formatMinutes(startMinutes + newDuration)}`;
      }
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      blockEl.classList.remove('resizing');
      blockEl.setAttribute('draggable', 'true');

      if (newDuration !== initialDuration) {
        justResized = true;
        setTimeout(() => {
          justResized = false;
        }, 120);

        if (itemType === 'task') {
          const task = state.tasks.find((t) => t.id === itemId);
          if (task) {
            task.durationMinutes = newDuration;
            syncTaskScheduleToGoogle(task);
          }
        } else {
          const ev = state.events.find((x) => x.id === itemId);
          if (ev) {
            if (isGoogleSession() && ev.writable === false) {
              showToast('אירוע זה נמצא ביומן לצפייה בלבד');
              renderAll();
              return;
            }
            if (ev.isRecurring || ev.recurringEventId) {
              askRecurrenceScope(
                'שינוי אורך אירוע מחזורי',
                'אירוע זה הוא חלק מסדרה מחזורית. על אילו אירועים להחיל את שינוי אורך הזמן?',
                async (scope) => {
                  const snapshot = { ...ev };
                  ev.durationMinutes = newDuration;
                  renderAll();
                  if (isGoogleSession()) {
                    const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
                    await executeGoogleWrite({
                      label: 'שינוי אורך אירוע מחזורי',
                      action: () =>
                        window.GoogleSync.updateRecurringEvent(calId, snapshot, scope, {
                          date: ev.date,
                          startMinutes: ev.startMinutes,
                          durationMinutes: newDuration,
                        }),
                      onSuccess: async () => {
                        showToast(`אורך הזמן עודכן ל-${formatDurationHe(newDuration)}`);
                        await syncFromGoogle(true);
                      },
                    });
                  } else {
                    applyLocalRecurringMove(snapshot, scope, ev.date, ev.startMinutes, newDuration);
                  }
                },
                () => renderAll()
              );
              return;
            }
            ev.durationMinutes = newDuration;
            if (isGoogleSession()) {
              const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
              executeGoogleWrite({
                label: 'שינוי אורך פגישה',
                action: () =>
                  window.GoogleSync.updateCalendarEvent(calId, ev.rawEventId || ev.id, {
                    date: ev.date,
                    startMinutes: ev.startMinutes,
                    durationMinutes: ev.durationMinutes,
                  }),
              });
            }
          }
        }
        saveState();
        renderAll();
        showToast(`אורך הזמן עודכן ל-${formatDurationHe(newDuration)}`);
      }
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  // =========================================================================
  // Schedule View: Tasks Panel Width Resizer
  // =========================================================================

  function initTasksPaneResize(e) {
    const layout = document.getElementById('scheduleLayout');
    const panel = document.getElementById('tasksPanel');
    if (!layout || !panel || state.ui.tasksPanelCollapsed) return;

    e.preventDefault();
    const startX = e.clientX;
    const startWidth = panel.getBoundingClientRect().width;
    const maxWidth = Math.min(580, Math.round(layout.clientWidth * 0.55));
    let finalWidth = Math.round(startWidth);

    layout.classList.add('resizing-panes');

    function onPointerMove(moveEvent) {
      // In RTL, tasks panel is on the right: dragging LEFT widens it, dragging RIGHT narrows it
      const deltaX = startX - moveEvent.clientX;
      finalWidth = clamp(Math.round(startWidth + deltaX), 230, maxWidth);
      layout.style.setProperty('--tasks-panel-width', `${finalWidth}px`);
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      layout.classList.remove('resizing-panes');

      if (Math.abs(finalWidth - startWidth) > 2) {
        state.ui.tasksPanelWidth = finalWidth;
        saveState(state, true);
      }
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  // =========================================================================
  // Overview Card Width & Height Resize (Exact 1:1 Free Canvas Resize)
  // =========================================================================

  function initListCardResize(e, handleEl) {
    if (window.innerWidth <= 960) return;
    const card = handleEl.closest('.list-card');
    const gridEl = document.getElementById('overviewGrid');
    if (!card || !gridEl) return;

    e.preventDefault();
    e.stopPropagation();

    const listId = handleEl.dataset.listResize;
    const mode = handleEl.dataset.resizeMode || 'w'; // 'w', 'h', or 'wh'
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = card.getBoundingClientRect();
    const startW = startRect.width;
    const startH = startRect.height;
    const maxW = Math.max(480, gridEl.clientWidth);

    let finalW = Math.round(startW);
    let finalH = Math.round(startH);
    let resizedW = false;
    let resizedH = false;

    if (!state.ui.cardLayout) state.ui.cardLayout = {};
    const lay = state.ui.cardLayout[listId] || {};

    card.style.setProperty('--card-width', `${finalW}px`);
    if (mode === 'h' || mode === 'wh') {
      card.style.height = `${finalH}px`;
      card.classList.add('has-custom-height');
    }
    card.classList.add('resizing-card');

    function onPointerMove(moveEvent) {
      if (mode === 'w' || mode === 'wh') {
        // In RTL, dragging left widens, dragging right narrows
        const deltaX = startX - moveEvent.clientX;
        finalW = clamp(Math.round(startW + deltaX), 210, maxW);
        card.style.setProperty('--card-width', `${finalW}px`);
        resizedW = true;
      }
      if (mode === 'h' || mode === 'wh') {
        const deltaY = moveEvent.clientY - startY;
        finalH = clamp(Math.round(startH + deltaY), 140, 1200);
        card.style.height = `${finalH}px`;
        resizedH = true;
      }
      updateCanvasMinHeight();
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      card.classList.remove('resizing-card');

      const nextLay = Object.assign({}, lay);
      if (resizedW && Math.abs(finalW - startW) > 2) {
        nextLay.w = finalW;
        state.ui.cardWidths[listId] = finalW;
      }
      if (resizedH && Math.abs(finalH - startH) > 2) {
        nextLay.h = finalH;
      }
      state.ui.cardLayout[listId] = nextLay;
      saveLocalOverviewLayout();
      saveState(state, true);
      updateCanvasMinHeight();
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  // =========================================================================
  // Overview List Card Free Canvas Dragging (Desktop Free Positioning)
  // =========================================================================

  function initListCardFreeDrag(e, headerEl) {
    if (window.innerWidth <= 960) return;
    if (e.button !== 0) return;
    if (e.target.closest('button, input, textarea, select, [data-list-resize]')) return;
    if (e.pointerType === 'touch' && !e.target.closest('.list-card-grip')) return;

    const card = headerEl.closest('.list-card');
    const gridEl = document.getElementById('overviewGrid');
    if (!card || !gridEl) return;

    const listId = card.dataset.listCard;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startRight = parseFloat(card.style.right) || 0;
    const startTop = parseFloat(card.style.top) || 0;
    const cardW = card.offsetWidth || 310;

    let hasStarted = false;
    let curX = startRight;
    let curY = startTop;

    function onPointerMove(moveEvent) {
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;

      if (!hasStarted) {
        if (Math.hypot(dx, dy) < 5) return;
        hasStarted = true;
        justDraggedListCard = true;
        canvasMaxZ += 1;
        card.style.zIndex = String(canvasMaxZ);
        card.classList.add('is-canvas-dragging');
      }

      moveEvent.preventDefault();
      // In RTL, right offset increases as cursor moves LEFT (dx negative)
      const maxX = Math.max(0, gridEl.clientWidth - Math.min(cardW, gridEl.clientWidth));
      curX = clamp(Math.round(startRight - dx), 0, maxX);
      curY = Math.max(0, Math.round(startTop + dy));

      card.style.right = `${curX}px`;
      card.style.top = `${curY}px`;
      updateCanvasMinHeight();
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      if (!hasStarted) return;

      card.classList.remove('is-canvas-dragging');

      if (!state.ui.cardLayout) state.ui.cardLayout = {};
      const prev = state.ui.cardLayout[listId] || {};
      state.ui.cardLayout[listId] = Object.assign({}, prev, {
        x: curX,
        y: curY,
        w: prev.w || (state.ui.cardWidths && state.ui.cardWidths[listId]) || 310,
        z: canvasMaxZ,
      });

      // Keep Free Canvas card positions strictly local per device (do not push to cloud)
      saveLocalOverviewLayout();
      saveState(state, true);
      updateCanvasMinHeight();

      setTimeout(() => {
        justDraggedListCard = false;
      }, 150);
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  // =========================================================================
  // Event Binding
  // =========================================================================

  // =========================================================================
  // Mobile UX Helpers: Calendar Swipe & Calendars Bottom Sheet
  // =========================================================================

  function navigateCalendarPeriod(direction, animate = false) {
    // direction: +1 = next day/week/month, -1 = previous day/week/month
    if (state.ui.calendarMode === 'month') {
      currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + direction, 1);
    } else {
      const step = state.ui.calendarMode === 'day' ? direction : direction * 7;
      currentDate = addDays(currentDate, step);
    }
    renderCalendar();
    ensureDateRangeSynced();

    if (animate) {
      const gridEl = document.getElementById('calendarGrid');
      if (gridEl) {
        const cls = direction > 0 ? 'cal-swipe-next' : 'cal-swipe-prev';
        gridEl.classList.remove('cal-swipe-next', 'cal-swipe-prev');
        void gridEl.offsetWidth;
        gridEl.classList.add(cls);
        setTimeout(() => gridEl.classList.remove(cls), 200);
      }
    }
  }

  function setupMobileCalendarSwipe() {
    const wrapper = document.getElementById('calendarWrapper');
    if (!wrapper) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let tracking = false;

    wrapper.addEventListener(
      'touchstart',
      (e) => {
        if (window.innerWidth > 960 || e.touches.length !== 1) {
          tracking = false;
          return;
        }
        // In weekly mode on narrow phones, allow native horizontal scrolling across the 7 days
        const scrollEl = document.getElementById('calendarBodyScroll');
        if (state.ui.calendarMode === 'week' && scrollEl && scrollEl.scrollWidth > scrollEl.clientWidth + 10) {
          tracking = false;
          return;
        }
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
        tracking = true;
      },
      { passive: true }
    );

    wrapper.addEventListener(
      'touchend',
      (e) => {
        if (!tracking || !e.changedTouches || e.changedTouches.length !== 1) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        const dt = Date.now() - touchStartTime;

        if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 650) {
          // RTL Hebrew calendar: swiping right pulls the next day (from left) in; swiping left pulls previous day (from right) in
          navigateCalendarPeriod(dx > 0 ? 1 : -1, true);
        }
      },
      { passive: true }
    );
  }

  function setCalendarsDropdownOpen(open) {
    const calDropdown = document.getElementById('calendarsDropdown');
    const calBackdrop = document.getElementById('calendarsBackdrop');
    const calFilterBtn = document.getElementById('btnCalendarsFilter');
    if (calDropdown) calDropdown.hidden = !open;
    if (calBackdrop) calBackdrop.hidden = !open;
    if (calFilterBtn) calFilterBtn.setAttribute('aria-expanded', String(open));
  }

  function bindEvents() {
    // 1. Top View Switcher
    document.querySelectorAll('.view-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.ui.activeView = tab.dataset.view;
        saveState(state, true);
        applyActiveView();
      });
    });

    // 2. Top Header Actions & Google Sync Controls
    document.getElementById('btnGoogleConnect').addEventListener('click', () => {
      if (window.GoogleSync && !window.GoogleSync.isFileProtocol() && window.GoogleSync.getClientId()) {
        // If previously connected, try zero-consent prompt '' first for smooth 1-tap reconnect
        const preferredPrompt = window.GoogleSync.hasRememberedSession() ? '' : 'consent';
        window.GoogleSync.requestSignIn(preferredPrompt)
          .catch(() => (preferredPrompt === '' ? window.GoogleSync.requestSignIn('consent') : Promise.reject(new Error('SIGNIN_FAILED'))))
          .then(() => {
            startAutoSyncTimer();
            return syncFromGoogle(false);
          })
          .catch((err) => {
            if (err && (err.message === 'MISSING_CLIENT_ID' || err.message === 'FILE_PROTOCOL')) {
              openGoogleModal();
            } else {
              openGoogleModal();
              showToast('לא הושלמה ההתחברות ל-Google — בדקי את המזהה (Client ID)');
            }
          });
      } else {
        openGoogleModal();
      }
    });

    document.getElementById('btnGoogleAccount').addEventListener('click', () => openGoogleModal());
    document.getElementById('btnSyncNow').addEventListener('click', () => syncFromGoogle(false));
    document.getElementById('btnSyncNowModal').addEventListener('click', () => {
      closeModal('googleModal');
      syncFromGoogle(false);
    });

    document.getElementById('btnForceRefreshApp').addEventListener('click', async () => {
      if (cloudPushTimer && isGoogleSession() && window.GoogleSync && typeof window.GoogleSync.saveCloudSettings === 'function') {
        clearTimeout(cloudPushTimer);
        cloudPushTimer = null;
        await window.GoogleSync.saveCloudSettings(buildCloudSettingsPayload()).catch(() => {});
      }
      const cleanUrl = `${window.location.origin}${window.location.pathname}?r=${Date.now()}`;
      window.location.replace(cleanUrl);
    });

    document.getElementById('googleConfigForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!window.GoogleSync) return;
      if (window.GoogleSync.isFileProtocol()) {
        showToast('יש להפעיל דרך start-dashboard.bat כדי לפתוח ב-localhost:8080');
        return;
      }
      const rawId = document.getElementById('googleClientIdInput').value.trim();
      if (!rawId) {
        showToast('אנא הדביקי את ה-Client ID מ-Google Cloud Console');
        return;
      }
      window.GoogleSync.setClientId(rawId);
      window.GoogleSync.requestSignIn('consent')
        .then(() => {
          closeModal('googleModal');
          startAutoSyncTimer();
          syncFromGoogle(false);
        })
        .catch((err) => {
          console.error('Google Sign-In failed:', err);
          showToast(`ההתחברות נכשלה — ודאי שה-Client ID נכון וש-${window.location.origin} מאושר ב-Google Cloud`);
        });
    });

    document.getElementById('btnGoogleDisconnect').addEventListener('click', () => {
      if (window.GoogleSync) window.GoogleSync.signOut();
      googleMode = false;
      failedWrites.clear();
      googleCalendars = [];
      lastSyncAt = 0;
      syncedRangeStart = null;
      syncedRangeEnd = null;
      state = loadState();
      closeModal('googleModal');
      updateGoogleHeaderUI();
      applyActiveView();
      showToast('התנתקת מ-Google וחזרת למצב המקומי');
    });

    // Calendars Filter Dropdown / Mobile Bottom Sheet
    const calFilterBtn = document.getElementById('btnCalendarsFilter');
    const calDropdown = document.getElementById('calendarsDropdown');
    calFilterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setCalendarsDropdownOpen(calDropdown.hidden);
    });

    document.getElementById('calendarsBackdrop').addEventListener('click', () => {
      setCalendarsDropdownOpen(false);
    });

    document.getElementById('btnCloseCalendarsDropdown').addEventListener('click', (e) => {
      e.stopPropagation();
      setCalendarsDropdownOpen(false);
    });

    document.getElementById('btnSelectAllCalendars').addEventListener('click', (e) => {
      e.stopPropagation();
      googleCalendars.forEach((c) => {
        googleMeta.calendarVisibility[c.id] = true;
      });
      saveGoogleMeta();
      renderCalendarsDropdown();
      renderCalendar();
    });

    const calDropdownListEl = document.getElementById('calendarsDropdownList');
    calDropdownListEl.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-cal-visibility]');
      if (cb) {
        const calId = cb.dataset.calVisibility;
        googleMeta.calendarVisibility[calId] = cb.checked;
        saveGoogleMeta();
        renderCalendarsDropdown();
        renderCalendar();
        return;
      }
      const spec = e.target.closest('[data-cal-spectrum]');
      if (spec) {
        recordRecentColor(spec.value);
        applyCustomCalendarColor(spec.dataset.calSpectrum, spec.value, false);
      }
    });

    calDropdownListEl.addEventListener('input', (e) => {
      const spec = e.target.closest('[data-cal-spectrum]');
      if (spec) {
        applyCustomCalendarColor(spec.dataset.calSpectrum, spec.value, true);
      }
    });

    calDropdownListEl.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-cal-color-toggle]');
      if (toggleBtn) {
        e.stopPropagation();
        const calId = toggleBtn.dataset.calColorToggle;
        editingCalendarColorId = editingCalendarColorId === calId ? null : calId;
        renderCalendarsDropdown();
        return;
      }
      const swatchBtn = e.target.closest('[data-cal-pick-color]');
      if (swatchBtn) {
        e.stopPropagation();
        applyCustomCalendarColor(swatchBtn.dataset.calPickColor, swatchBtn.dataset.hex);
        return;
      }
      const resetBtn = e.target.closest('[data-cal-reset-color]');
      if (resetBtn) {
        e.stopPropagation();
        applyCustomCalendarColor(resetBtn.dataset.calResetColor, null);
      }
    });

    document.getElementById('btnNewEventTop').addEventListener('click', () => {
      openEventModal(null, toDateKey(currentDate), 10 * 60);
    });

    // 3. Mobile Pane Switcher (Schedule View)
    document.querySelectorAll('.mobile-pane-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pane = btn.dataset.pane;
        document.querySelectorAll('.mobile-pane-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('scheduleLayout').dataset.mobilePane = pane;
      });
    });

    // 4. Tasks Panel Controls
    document.getElementById('panelListTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-list-tab]');
      if (!btn) return;
      state.ui.activeListId = btn.dataset.listTab;
      saveState(state, true);
      renderPanelListTabs();
      renderPanelTasks();
    });

    document.getElementById('btnAddListPanel').addEventListener('click', () => openListModal(null));
    document.getElementById('btnAddListOverview').addEventListener('click', () => openListModal(null));
    document.getElementById('btnManageTagsPanel').addEventListener('click', () => openTagsModal());
    document.getElementById('btnManageTagsOverview').addEventListener('click', () => openTagsModal());
    document.getElementById('btnManageTagsFromTask').addEventListener('click', () => openTagsModal());

    // Tasks Panel Vertical Collapse & Expand (Desktop)
    document.getElementById('btnCollapseTasksPanel').addEventListener('click', () => {
      state.ui.tasksPanelCollapsed = true;
      saveState(state, true);
      applyTasksPanelLayout();
    });

    document.getElementById('tasksPanelCollapsedBar').addEventListener('click', () => {
      state.ui.tasksPanelCollapsed = false;
      saveState(state, true);
      applyTasksPanelLayout();
    });

    // Tasks Panel Draggable Width Divider (Desktop)
    const tasksResizer = document.getElementById('tasksPaneResizer');
    tasksResizer.addEventListener('pointerdown', (e) => {
      initTasksPaneResize(e);
    });
    tasksResizer.addEventListener('dblclick', () => {
      state.ui.tasksPanelWidth = 350;
      saveState(state, true);
      applyTasksPanelLayout();
      showToast('רוחב חלון המשימות הוחזר לברירת המחדל');
    });

    document.getElementById('panelQuickAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('panelQuickAddInput');
      if (!input.value.trim()) return;
      addTask(input.value, state.ui.activeListId);
      input.value = '';
      input.focus();
    });

    document.getElementById('btnCloseTip').addEventListener('click', () => {
      state.ui.tipDismissed = true;
      saveState(state, true);
      document.getElementById('dragTip').classList.add('hidden');
    });

    // 5. Calendar Toolbar Navigation & Mode
    document.getElementById('btnToday').addEventListener('click', () => {
      currentDate = new Date();
      renderCalendar();
      ensureDateRangeSynced();
    });

    document.getElementById('btnPrevPeriod').addEventListener('click', () => {
      navigateCalendarPeriod(-1, false);
    });

    document.getElementById('btnNextPeriod').addEventListener('click', () => {
      navigateCalendarPeriod(1, false);
    });

    document.querySelectorAll('[data-cal-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ui.calendarMode = btn.dataset.calMode;
        saveState(state, true);
        renderCalendar();
      });
    });

    // 6. Delegated Clicks across Tasks Panel & Overview Grid
    document.addEventListener('click', (e) => {
      // Close calendars dropdown if clicking outside it
      const calDd = document.getElementById('calendarsDropdown');
      if (calDd && !calDd.hidden && !e.target.closest('#calendarsFilterWrap')) {
        setCalendarsDropdownOpen(false);
      }

      // Clicking an all-day event pill
      const allDayPill = e.target.closest('[data-allday-event-id]');
      if (allDayPill) {
        openEventModal(allDayPill.dataset.alldayEventId);
        return;
      }

      // Close modal buttons & backdrop
      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        if (closeBtn.dataset.closeModal === 'recurrenceScopeModal') {
          cancelRecurrenceScope();
        } else {
          closeModal(closeBtn.dataset.closeModal);
        }
        return;
      }
      if (e.target.classList.contains('modal-backdrop')) {
        if (e.target.id === 'recurrenceScopeModal') {
          cancelRecurrenceScope();
        } else {
          closeModal(e.target.id);
        }
        return;
      }

      // Toggle completed collapsible section
      const compToggle = e.target.closest('[data-toggle-completed]');
      if (compToggle) {
        const key = compToggle.dataset.toggleCompleted;
        state.ui.collapsedCompleted[key] = !state.ui.collapsedCompleted[key];
        saveState(state, true);
        renderAll();
        return;
      }

      // Action buttons (Tasks, Lists, Calendar Unschedule)
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.dataset.action;
        const taskId = actionEl.dataset.taskId;
        const listId = actionEl.dataset.listId;

        if (action === 'toggle-complete' || action === 'cal-toggle-task') {
          e.stopPropagation();
          toggleTaskComplete(taskId);
          return;
        }
        if (action === 'unschedule-task') {
          e.stopPropagation();
          unscheduleTask(taskId);
          return;
        }
        if (action === 'schedule-task') {
          e.stopPropagation();
          openTaskModal(taskId, true);
          return;
        }
        if (action === 'edit-task') {
          e.stopPropagation();
          openTaskModal(taskId, false);
          return;
        }
        if (action === 'delete-task') {
          e.stopPropagation();
          deleteTask(taskId);
          return;
        }
        if (action === 'edit-list') {
          e.stopPropagation();
          openListModal(listId);
          return;
        }
        if (action === 'move-list-up') {
          e.stopPropagation();
          shiftListOrder(listId, -1);
          return;
        }
        if (action === 'move-list-down') {
          e.stopPropagation();
          shiftListOrder(listId, 1);
          return;
        }
        if (action === 'toggle-collapse-list') {
          e.stopPropagation();
          if (justDraggedListCard) return;
          state.ui.collapsedLists[listId] = !state.ui.collapsedLists[listId];
          saveState(state, true);
          renderOverviewView();
          return;
        }
        if (action === 'filter-tag') {
          e.stopPropagation();
          const tagId = actionEl.dataset.tagId;
          state.ui.activeTagId = state.ui.activeTagId === tagId ? null : tagId;
          saveState(state, true);
          renderAll();
          return;
        }
        if (action === 'clear-tag-filter') {
          e.stopPropagation();
          state.ui.activeTagId = null;
          saveState(state, true);
          renderAll();
          return;
        }
        if (action === 'toggle-task-modal-tag') {
          e.stopPropagation();
          const tagId = actionEl.dataset.tagId;
          if (editingTaskTagIds.has(tagId)) {
            editingTaskTagIds.delete(tagId);
          } else {
            editingTaskTagIds.add(tagId);
          }
          renderTaskModalTagPicker();
          return;
        }
        if (action === 'edit-tag') {
          e.stopPropagation();
          const tag = getTagById(actionEl.dataset.tagId);
          if (!tag) return;
          document.getElementById('tagEditId').value = tag.id;
          document.getElementById('tagNameInput').value = tag.name;
          document.getElementById('tagFormLabel').textContent = 'עריכת תג';
          document.getElementById('btnSaveTag').textContent = 'שמירת שינויים';
          document.getElementById('btnCancelTagEdit').hidden = false;
          selectedTagColor = tag.color;
          renderColorSwatches('tagColorSwatches', selectedTagColor, (hex) => {
            selectedTagColor = hex;
          });
          document.getElementById('tagNameInput').focus();
          return;
        }
        if (action === 'delete-tag') {
          e.stopPropagation();
          const tagId = actionEl.dataset.tagId;
          const tag = getTagById(tagId);
          if (!tag) return;
          state.tags = state.tags.filter((t) => t.id !== tagId);
          state.tasks.forEach((t) => {
            if (Array.isArray(t.tagIds)) {
              t.tagIds = t.tagIds.filter((id) => id !== tagId);
            }
          });
          editingTaskTagIds.delete(tagId);
          if (state.ui.activeTagId === tagId) state.ui.activeTagId = null;
          saveState();
          renderTagsManageList();
          renderTaskModalTagPicker();
          renderAll();
          showToast(`התג "${tag.name}" נמחק`);
          return;
        }
        if (action === 'jump-to-day') {
          e.stopPropagation();
          const dateKey = actionEl.dataset.date;
          if (dateKey) {
            currentDate = parseDateKey(dateKey);
            state.ui.calendarMode = 'day';
            saveState(state, true);
            renderCalendar();
            scrollCalendarToMorning();
          }
          return;
        }
        if (action === 'add-event-on-day') {
          e.stopPropagation();
          const dateKey = actionEl.dataset.date;
          openEventModal(null, dateKey, 10 * 60);
          return;
        }
      }

      // Clicking anywhere on a minimized list card header expands it (if not dragged)
      const collapsedHeader = e.target.closest('.list-card.is-collapsed .list-card-header');
      if (collapsedHeader && !e.target.closest('button')) {
        if (justDraggedListCard) return;
        const card = collapsedHeader.closest('.list-card');
        if (card) {
          const listId = card.dataset.listCard;
          state.ui.collapsedLists[listId] = false;
          saveState(state, true);
          renderOverviewView();
        }
        return;
      }

      // Clicking a pill inside Monthly View opens its edit modal
      const monthPill = e.target.closest('.month-pill');
      if (monthPill) {
        const itemType = monthPill.dataset.monthItemType;
        const itemId = monthPill.dataset.monthItemId;
        if (itemType === 'task') {
          openTaskModal(itemId, false);
        } else {
          openEventModal(itemId);
        }
        return;
      }

      // Clicking a task's body text opens its edit modal directly
      const taskBody = e.target.closest('.task-body');
      if (taskBody) {
        const taskItem = taskBody.closest('.task-item');
        if (taskItem) {
          openTaskModal(taskItem.dataset.taskId, false);
          return;
        }
      }

      // Clicking a calendar block opens its edit modal
      const calItem = e.target.closest('.cal-item');
      if (calItem) {
        if (justResized) return;
        if (e.target.closest('[data-resize-handle]')) return;
        const itemType = calItem.dataset.itemType;
        const itemId = calItem.dataset.itemId;
        if (itemType === 'task') {
          openTaskModal(itemId, false);
        } else {
          openEventModal(itemId);
        }
        return;
      }

      // Clicking empty area inside a Monthly View day cell jumps to that day
      const monthCell = e.target.closest('.month-day-cell');
      if (monthCell) {
        const dateKey = monthCell.dataset.monthDate;
        if (dateKey) {
          currentDate = parseDateKey(dateKey);
          state.ui.calendarMode = 'day';
          saveState(state, true);
          renderCalendar();
          scrollCalendarToMorning();
        }
        return;
      }

      // Clicking an empty calendar hour slot opens New Event Modal at that time
      const hourSlot = e.target.closest('.hour-slot');
      if (hourSlot) {
        const dateKey = hourSlot.dataset.date;
        const hour = Number(hourSlot.dataset.hour);
        openEventModal(null, dateKey, hour * 60);
      }
    });

    // 7. Overview Quick-Add Forms & Search
    document.getElementById('overviewGrid').addEventListener('submit', (e) => {
      const form = e.target.closest('[data-overview-add]');
      if (!form) return;
      e.preventDefault();
      const listId = form.dataset.overviewAdd;
      const input = form.querySelector('input');
      if (!input || !input.value.trim()) return;
      addTask(input.value, listId);
      input.value = '';
    });

    document.getElementById('overviewSearchInput').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderOverviewView();
    });

    // 8. Calendar Vertical Resize & Overview Card Resize / Live Drag
    document.getElementById('calendarGrid').addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('[data-resize-handle]');
      if (handle) {
        initCalendarResize(e, handle);
      }
    });

    const overviewGridEl = document.getElementById('overviewGrid');
    overviewGridEl.addEventListener('pointerdown', (e) => {
      const resizeHandle = e.target.closest('[data-list-resize]');
      if (resizeHandle) {
        initListCardResize(e, resizeHandle);
        return;
      }
      const listHeader = e.target.closest('[data-list-drag-handle]');
      if (listHeader) {
        initListCardFreeDrag(e, listHeader);
      }
    });

    overviewGridEl.addEventListener('dblclick', (e) => {
      const resizeHandle = e.target.closest('[data-list-resize]');
      if (resizeHandle) {
        const listId = resizeHandle.dataset.listResize;
        const mode = resizeHandle.dataset.resizeMode || 'w';
        if (!state.ui.cardLayout) state.ui.cardLayout = {};
        const lay = state.ui.cardLayout[listId] || {};
        if (mode === 'w') {
          lay.w = 310;
          delete state.ui.cardWidths[listId];
          showToast('רוחב הרשימה הוחזר לברירת המחדל');
        } else {
          lay.h = null;
          showToast('גובה הרשימה הוחזר לאוטומטי');
        }
        state.ui.cardLayout[listId] = lay;
        // Keep card size resets strictly local per device (do not push to cloud)
        saveLocalOverviewLayout();
        saveState(state, true);
        renderOverviewView();
      }
    });

    // 9. Unified Drag & Drop Handling (Tasks & Calendar Items)
    document.addEventListener('dragstart', (e) => {
      // Do not start drag if user grabbed a resize handle or interactive control
      if (e.target.closest('[data-resize-handle], [data-list-resize]') || e.target.closest('button, input, textarea, select')) {
        e.preventDefault();
        return;
      }

      // Case A: Dragging a Task Item (from Panel OR from Overview)
      const taskItem = e.target.closest('.task-item');
      if (taskItem) {
        const taskId = taskItem.dataset.taskId;
        const task = state.tasks.find((t) => t.id === taskId);
        if (!task) return;
        const context = taskItem.dataset.context;

        if (context === 'panel') {
          const rect = taskItem.getBoundingClientRect();
          const grabOffsetPx = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
          dragState = {
            type: 'task-to-calendar',
            taskId: task.id,
            title: task.title,
            durationMinutes: task.durationMinutes || 60,
            grabOffsetPx,
          };
        } else {
          dragState = {
            type: 'overview-task',
            taskId: task.id,
            sourceListId: task.listId,
          };
        }
        taskItem.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `task:${taskId}`);
        return;
      }

      // Case C: Dragging an Existing Calendar Block (Task or Meeting)
      const calItem = e.target.closest('.cal-item');
      if (calItem) {
        const itemType = calItem.dataset.itemType;
        const itemId = calItem.dataset.itemId;
        const rect = calItem.getBoundingClientRect();
        const grabOffsetPx = Math.max(0, Math.min(e.clientY - rect.top, rect.height));

        let title = '';
        let durationMinutes = Number(calItem.dataset.duration) || 60;
        if (itemType === 'task') {
          const t = state.tasks.find((x) => x.id === itemId);
          title = t ? t.title : '';
        } else {
          const ev = state.events.find((x) => x.id === itemId);
          title = ev ? ev.title : '';
        }

        dragState = {
          type: 'cal-item',
          itemType,
          id: itemId,
          title,
          durationMinutes,
          grabOffsetPx,
        };
        calItem.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `cal:${itemType}:${itemId}`);
        return;
      }

      // Case D: Dragging a pill inside Monthly View to another day
      const monthPill = e.target.closest('.month-pill');
      if (monthPill) {
        const itemType = monthPill.dataset.monthItemType;
        const itemId = monthPill.dataset.monthItemId;
        dragState = {
          type: 'month-item',
          itemType,
          id: itemId,
        };
        monthPill.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `month:${itemType}:${itemId}`);
      }
    });

    document.addEventListener('dragover', (e) => {
      if (!dragState) return;

      // Monthly View Day Cell Drop Target
      if (dragState.type === 'task-to-calendar' || dragState.type === 'cal-item' || dragState.type === 'month-item') {
        const monthCell = e.target.closest('.month-day-cell');
        if (monthCell) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          document.querySelectorAll('.month-day-cell.drag-over').forEach((el) => {
            if (el !== monthCell) el.classList.remove('drag-over');
          });
          monthCell.classList.add('drag-over');
          return;
        }
      }

      // Calendar Column Drop Target (for panel tasks OR calendar items)
      if (dragState.type === 'task-to-calendar' || dragState.type === 'cal-item') {
        const colEl = e.target.closest('.day-column');
        if (colEl) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const startMinutes = computeSnappedMinutesFromEvent(
            e,
            colEl,
            dragState.durationMinutes,
            dragState.grabOffsetPx || 0
          );
          updateCalendarDropPreview(colEl, startMinutes, dragState.durationMinutes, dragState.title);
          return;
        }
      }

      // Overview Task Drop Target (onto another list card or task item)
      if (dragState.type === 'overview-task') {
        const card = e.target.closest('.list-card');
        if (card) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          document.querySelectorAll('.list-card.task-drop-target').forEach((c) => {
            if (c !== card) c.classList.remove('task-drop-target');
          });
          card.classList.add('task-drop-target');

          document.querySelectorAll('.task-item.task-drag-over-top').forEach((el) => el.classList.remove('task-drag-over-top'));
          const hoveredTask = e.target.closest('.task-item');
          if (hoveredTask && hoveredTask.dataset.taskId !== dragState.taskId && hoveredTask.dataset.context === 'overview') {
            hoveredTask.classList.add('task-drag-over-top');
          }
          return;
        }
      }
    });

    document.addEventListener('drop', (e) => {
      if (!dragState) return;

      // Drop onto Monthly View Day Cell
      if (dragState.type === 'task-to-calendar' || dragState.type === 'cal-item' || dragState.type === 'month-item') {
        const monthCell = e.target.closest('.month-day-cell');
        if (monthCell) {
          e.preventDefault();
          const dateKey = monthCell.dataset.monthDate;
          if (dragState.type === 'task-to-calendar') {
            const task = state.tasks.find((t) => t.id === dragState.taskId);
            const startMins =
              task && task.scheduledStartMinutes !== null && task.scheduledStartMinutes !== undefined
                ? task.scheduledStartMinutes
                : 9 * 60;
            scheduleTask(dragState.taskId, dateKey, startMins);
          } else if (dragState.itemType === 'task') {
            const task = state.tasks.find((t) => t.id === dragState.id);
            const startMins =
              task && task.scheduledStartMinutes !== null && task.scheduledStartMinutes !== undefined
                ? task.scheduledStartMinutes
                : 9 * 60;
            scheduleTask(dragState.id, dateKey, startMins);
          } else {
            const ev = state.events.find((x) => x.id === dragState.id);
            if (ev) moveEvent(ev.id, dateKey, ev.startMinutes);
          }
        }
      }

      // Drop onto Calendar Day Column
      if (dragState.type === 'task-to-calendar' || dragState.type === 'cal-item') {
        const colEl = e.target.closest('.day-column');
        if (colEl) {
          e.preventDefault();
          const dateKey = colEl.dataset.date;
          const startMinutes = computeSnappedMinutesFromEvent(
            e,
            colEl,
            dragState.durationMinutes,
            dragState.grabOffsetPx || 0
          );

          if (dragState.type === 'task-to-calendar') {
            scheduleTask(dragState.taskId, dateKey, startMinutes);
          } else if (dragState.itemType === 'task') {
            scheduleTask(dragState.id, dateKey, startMinutes);
          } else {
            moveEvent(dragState.id, dateKey, startMinutes);
          }
        }
      }

      // Drop Task onto Overview List Card
      if (dragState.type === 'overview-task') {
        const card = e.target.closest('.list-card');
        if (card) {
          e.preventDefault();
          const targetListId = card.dataset.listCard;
          const hoveredTask = e.target.closest('.task-item');
          const beforeTaskId =
            hoveredTask && hoveredTask.dataset.taskId !== dragState.taskId && hoveredTask.dataset.context === 'overview'
              ? hoveredTask.dataset.taskId
              : null;
          moveTaskToList(dragState.taskId, targetListId, beforeTaskId);
        }
      }

      clearDropPreviews();
      dragState = null;
    });

    document.addEventListener('dragend', () => {
      document.querySelectorAll('.dragging, .list-dragging').forEach((el) => {
        el.classList.remove('dragging', 'list-dragging');
      });
      clearDropPreviews();
      dragState = null;
    });

    // 10. Task Modal Form Submit & Actions
    document.getElementById('taskForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('taskEditId').value;
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;

      const title = document.getElementById('taskTitleInput').value.trim();
      if (!title) return;

      const prevListId = task.listId;
      const newListId = document.getElementById('taskListSelect').value;

      task.title = title;
      task.listId = newListId;
      const durVal = document.getElementById('taskDurationSelect').value;
      task.durationMinutes = durVal ? Number(durVal) : null;
      task.notes = document.getElementById('taskNotesInput').value.trim();
      task.tagIds = Array.from(editingTaskTagIds);

      const dateVal = document.getElementById('taskScheduleDate').value;
      const timeVal = document.getElementById('taskScheduleTime').value;

      if (dateVal) {
        const parsedStart = parseTimeString(timeVal || '09:00');
        if (parsedStart !== null) {
          task.scheduledDate = dateVal;
          task.scheduledStartMinutes = clamp(parsedStart, START_HOUR * 60, END_HOUR * 60 - (task.durationMinutes || 60));
        }
      } else {
        task.scheduledDate = null;
        task.scheduledStartMinutes = null;
      }

      saveState();
      closeModal('taskModal');
      renderAll();

      if (isGoogleSession()) {
        if (prevListId !== newListId || String(task.id).startsWith('task_')) {
          const oldId = task.id;
          const isMove = prevListId !== newListId && !String(oldId).startsWith('task_');
          executeGoogleWrite({
            label: isMove ? 'העברת ועדכון משימה' : 'שמירת משימה והערות',
            action: async () => {
              const created = await window.GoogleSync.createTask(newListId, { title: task.title, notes: task.notes || '' });
              if (created && created.id) {
                task.id = created.id;
                delete googleMeta.taskMeta[oldId];
                saveGoogleMeta();
                if (isMove) {
                  await window.GoogleSync.deleteTask(prevListId, oldId).catch(() => {});
                }
                renderAll();
              }
            },
            successToast: 'המשימה נשמרה וסונכרנה לגוגל',
          });
        } else {
          executeGoogleWrite({
            label: 'עדכון משימה והערות',
            action: () =>
              window.GoogleSync.updateTask(task.listId, task.id, {
                title: task.title,
                notes: task.notes || '',
              }),
            successToast: 'המשימה נשמרה וסונכרנה לגוגל',
          });
        }
        syncTaskScheduleToGoogle(task);
      } else {
        showToast('המשימה נשמרה');
      }
    });

    document.getElementById('btnUnscheduleInModal').addEventListener('click', () => {
      const id = document.getElementById('taskEditId').value;
      closeModal('taskModal');
      unscheduleTask(id);
    });

    document.getElementById('btnDeleteTaskModal').addEventListener('click', () => {
      const id = document.getElementById('taskEditId').value;
      closeModal('taskModal');
      deleteTask(id);
    });

    // 11. Event Modal Recurrence Controls, Form Submit & Delete
    document.getElementById('eventRecurrenceSelect').addEventListener('change', updateRecurrenceFormUI);
    document.getElementById('recFreqSelect').addEventListener('change', updateRecurrenceFormUI);
    document.querySelectorAll('input[name="recEndType"]').forEach((r) => {
      r.addEventListener('change', updateRecurrenceFormUI);
    });
    document.getElementById('recWeekdaysGroup').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rec-day]');
      if (!btn) return;
      btn.classList.toggle('selected');
      // Keep at least one day selected
      if (document.querySelectorAll('[data-rec-day].selected').length === 0) {
        btn.classList.add('selected');
      }
    });

    document.getElementById('recurrenceScopeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const scope = document.querySelector('input[name="recurrenceScope"]:checked')?.value || 'this';
      const pending = pendingRecurrenceAction;
      pendingRecurrenceAction = null;
      closeModal('recurrenceScopeModal');
      if (pending && typeof pending.onConfirm === 'function') {
        pending.onConfirm(scope);
      }
    });

    document.getElementById('btnCancelRecurrenceScope').addEventListener('click', () => {
      cancelRecurrenceScope();
    });

    document.getElementById('eventForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('eventEditId').value;
      const title = document.getElementById('eventTitleInput').value.trim();
      const date = document.getElementById('eventDateInput').value;
      const timeStr = document.getElementById('eventTimeInput').value;
      const durationMinutes = Number(document.getElementById('eventDurationSelect').value) || 60;
      const notes = document.getElementById('eventNotesInput').value.trim();
      const recurrence = buildRecurrenceFromForm(date);

      const parsedStart = parseTimeString(timeStr);
      if (!title || !date || parsedStart === null) return;
      const startMinutes = clamp(parsedStart, START_HOUR * 60, END_HOUR * 60 - durationMinutes);
      recordRecentColor(selectedEventColor);
      const chosenOfficialColorId =
        window.GoogleSync && typeof window.GoogleSync.findExactEventColorId === 'function'
          ? window.GoogleSync.findExactEventColorId(selectedEventColor)
          : null;

      if (id) {
        const ev = state.events.find((x) => x.id === id);
        if (!ev) return;

        // Recurring event edit -> ask 3-option scope modal!
        if (ev.isRecurring || ev.recurringEventId) {
          closeModal('eventModal');
          const nextRRuleStr = recurrence[0] || '';
          const ruleChanged = nextRRuleStr !== editingEventOriginalRRuleStr;
          askRecurrenceScope(
            'עריכת אירוע מחזורי',
            'אירוע זה הוא חלק מסדרה מחזורית. על אילו אירועים להחיל את השינוי?',
            async (scope) => {
              const snapshot = { ...ev };
              ev.title = title;
              ev.date = date;
              ev.startMinutes = startMinutes;
              ev.durationMinutes = durationMinutes;
              ev.color = selectedEventColor;
              ev.googleColorId = chosenOfficialColorId;
              ev.notes = notes;
              renderAll();

              if (isGoogleSession()) {
                const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
                await executeGoogleWrite({
                  label: 'עדכון אירוע מחזורי',
                  action: () =>
                    window.GoogleSync.updateRecurringEvent(calId, snapshot, scope, {
                      title,
                      date,
                      startMinutes,
                      durationMinutes,
                      notes,
                      color: selectedEventColor,
                      recurrence: ruleChanged ? recurrence : undefined,
                    }),
                  onSuccess: async (res) => {
                    if (scope === 'this') {
                      saveCustomEventColor(snapshot.rawEventId || snapshot.id, selectedEventColor);
                    } else if (scope === 'all') {
                      if (googleMeta.eventColors && snapshot.rawEventId) {
                        delete googleMeta.eventColors[snapshot.rawEventId];
                      }
                      saveCustomEventColor(snapshot.recurringEventId || snapshot.id, selectedEventColor);
                    } else {
                      const nextSeriesKey = (res && res.id) || snapshot.recurringEventId || snapshot.rawEventId || snapshot.id;
                      saveCustomEventColor(nextSeriesKey, selectedEventColor);
                    }
                    showToast(
                      scope === 'this'
                        ? 'האירוע עודכן'
                        : scope === 'following'
                          ? 'הסדרה פוצלה ועודכנה מכאן והלאה'
                          : 'כל האירועים בסדרה עודכנו'
                    );
                    await syncFromGoogle(true);
                  },
                });
              } else {
                const groupId = snapshot.recurringEventId;
                if (scope !== 'this' && groupId) {
                  const dayDelta = Math.round((parseDateKey(date) - parseDateKey(snapshot.date)) / 86400000);
                  state.events.forEach((item) => {
                    if (item.recurringEventId !== groupId) return;
                    if (scope === 'following' && item.date < snapshot.date) return;
                    item.title = title;
                    item.startMinutes = startMinutes;
                    item.durationMinutes = durationMinutes;
                    item.color = selectedEventColor;
                    item.notes = notes;
                    if (item.id !== snapshot.id && dayDelta !== 0) {
                      item.date = toDateKey(addDays(parseDateKey(item.date), dayDelta));
                    }
                  });
                }
                saveState();
                renderAll();
                showToast('הפגישה המחזורית עודכנה');
              }
            },
            () => renderAll()
          );
          return;
        }

        // Regular (non-recurring) event edit (may also be converted INTO a recurring series!)
        ev.title = title;
        ev.date = date;
        ev.startMinutes = startMinutes;
        ev.durationMinutes = durationMinutes;
        ev.color = selectedEventColor;
        ev.googleColorId = chosenOfficialColorId;
        ev.notes = notes;
        if (recurrence.length > 0) {
          ev.isRecurring = true;
          ev.recurrence = recurrence;
        }
        if (isGoogleSession()) {
          const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
          saveCustomEventColor(ev.rawEventId || ev.id, selectedEventColor);
          executeGoogleWrite({
            label: 'עדכון פגישה',
            action: () =>
              window.GoogleSync.updateCalendarEvent(calId, ev.rawEventId || ev.id, {
                title: ev.title,
                date: ev.date,
                startMinutes: ev.startMinutes,
                durationMinutes: ev.durationMinutes,
                notes: ev.notes,
                color: ev.color,
                recurrence: recurrence.length > 0 ? recurrence : undefined,
              }),
            onSuccess: () => {
              if (recurrence.length > 0) syncFromGoogle(true);
            },
            successToast: 'הפגישה עודכנה וסונכרנה לגוגל',
          });
        } else {
          showToast('הפגישה עודכנה');
        }
      } else {
        const chosenCalId = isGoogleSession()
          ? (document.getElementById('eventCalendarSelect').value || getPrimaryWritableCalendarId())
          : null;
        const chosenCal = googleCalendars.find((c) => c.id === chosenCalId);
        const isRec = recurrence.length > 0;
        const newEv = {
          id: uid('ev'),
          googleCalendarId: chosenCalId,
          calendarName: chosenCal ? chosenCal.summary : '',
          writable: true,
          allDay: false,
          isRecurring: isRec,
          recurrence: isRec ? recurrence : null,
          title,
          date,
          startMinutes,
          durationMinutes,
          color: selectedEventColor,
          googleColorId: chosenOfficialColorId,
          notes,
        };
        state.events.push(newEv);

        if (isGoogleSession()) {
          executeGoogleWrite({
            label: isRec ? 'יצירת פגישה מחזורית' : 'יצירת פגישה',
            action: () =>
              window.GoogleSync.createCalendarEvent(chosenCalId, {
                title,
                date,
                startMinutes,
                durationMinutes,
                notes,
                color: selectedEventColor,
                recurrence: isRec ? recurrence : undefined,
              }),
            onSuccess: (created) => {
              if (created && created.id) {
                newEv.id = created.id;
                newEv.rawEventId = created.id;
                saveCustomEventColor(created.id, selectedEventColor);
                if (isRec) {
                  syncFromGoogle(true);
                } else {
                  renderAll();
                }
              }
            },
            successToast: isRec ? 'הפגישה המחזורית נוספה ליומן' : 'הפגישה נוספה ליומן',
          });
        } else {
          showToast(isRec ? 'הפגישה המחזורית נוספה ליומן' : 'הפגישה נוספה ליומן');
          if (isRec) {
            // Local demo mode: also populate a few upcoming occurrences so local testing works cleanly
            const groupId = uid('rec');
            newEv.recurringEventId = groupId;
            const preset = document.getElementById('eventRecurrenceSelect').value;
            const stepDays = preset === 'daily' ? 1 : preset === 'biweekly' ? 14 : preset === 'weekly' ? 7 : 0;
            if (stepDays > 0) {
              for (let k = 1; k <= 8; k++) {
                state.events.push({
                  ...newEv,
                  id: uid('ev'),
                  date: toDateKey(addDays(parseDateKey(date), stepDays * k)),
                });
              }
            }
          }
        }
      }

      saveState();
      closeModal('eventModal');
      renderAll();
    });

    document.getElementById('btnDeleteEventModal').addEventListener('click', () => {
      const id = document.getElementById('eventEditId').value;
      const idx = state.events.findIndex((x) => x.id === id);
      if (idx === -1) return;
      const ev = state.events[idx];

      // Recurring event delete -> prompt 3-option scope modal!
      if (ev.isRecurring || ev.recurringEventId) {
        closeModal('eventModal');
        askRecurrenceScope(
          'מחיקת אירוע מחזורי',
          'אירוע זה הוא חלק מסדרה מחזורית. מה ברצונך למחוק?',
          async (scope) => {
            if (isGoogleSession()) {
              const calId = ev.googleCalendarId || getPrimaryWritableCalendarId();
              await executeGoogleWrite({
                label: 'מחיקת אירוע מחזורי',
                action: () => window.GoogleSync.deleteRecurringEvent(calId, ev, scope),
                onSuccess: async () => {
                  showToast(
                    scope === 'this'
                      ? 'האירוע נמחק'
                      : scope === 'following'
                        ? 'האירוע והבאים אחריו נמחקו'
                        : 'כל האירועים בסדרה נמחקו'
                  );
                  await syncFromGoogle(true);
                },
              });
            } else {
              const groupId = ev.recurringEventId;
              if (scope === 'this' || !groupId) {
                state.events = state.events.filter((x) => x.id !== ev.id);
              } else if (scope === 'all') {
                state.events = state.events.filter((x) => x.recurringEventId !== groupId);
              } else {
                state.events = state.events.filter((x) => x.recurringEventId !== groupId || x.date < ev.date);
              }
              saveState();
              renderAll();
              showToast('המחיקה הושלמה');
            }
          }
        );
        return;
      }

      const [removed] = state.events.splice(idx, 1);
      saveState();
      closeModal('eventModal');
      renderAll();

      if (isGoogleSession()) {
        const calId = removed.googleCalendarId || getPrimaryWritableCalendarId();
        executeGoogleWrite({
          label: 'מחיקת פגישה',
          action: () => window.GoogleSync.deleteCalendarEvent(calId, removed.rawEventId || removed.id),
          successToast: `הפגישה "${removed.title}" נמחקה`,
        });
        return;
      }

      showToast(
        `הפגישה "${removed.title}" נמחקה`,
        () => {
          state.events.splice(idx, 0, removed);
          saveState();
          renderAll();
        },
        'שחזור'
      );
    });

    // 12. List Modal Form Submit & Delete
    document.getElementById('listForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('listEditId').value;
      const name = document.getElementById('listNameInput').value.trim();
      if (!name) return;
      recordRecentColor(selectedListColor);

      if (id) {
        const list = getListById(id);
        if (list) {
          list.name = name;
          list.color = selectedListColor;
          if (isGoogleSession()) {
            executeGoogleWrite({
              label: 'עדכון רשימה',
              action: () => window.GoogleSync.updateTaskList(list.id, name),
              successToast: 'הרשימה עודכנה',
            });
          } else {
            showToast('הרשימה עודכנה');
          }
        }
      } else {
        const maxOrder = state.lists.reduce((m, l) => Math.max(m, l.order ?? 0), -1);
        const newList = {
          id: uid('list'),
          name,
          color: selectedListColor,
          order: maxOrder + 1,
        };
        state.lists.push(newList);

        if (isGoogleSession()) {
          executeGoogleWrite({
            label: 'יצירת רשימה',
            action: () => window.GoogleSync.createTaskList(name),
            onSuccess: (created) => {
              if (created && created.id) {
                newList.id = created.id;
                saveGoogleMeta();
                renderAll();
              }
            },
            successToast: `הרשימה "${name}" נוצרה`,
          });
        } else {
          showToast(`הרשימה "${name}" נוצרה`);
        }
      }

      saveState();
      closeModal('listModal');
      renderAll();
    });

    document.getElementById('btnDeleteListModal').addEventListener('click', () => {
      const id = document.getElementById('listEditId').value;
      const list = getListById(id);
      if (!list || state.lists.length <= 1) return;

      const count = state.tasks.filter((t) => t.listId === id).length;
      closeModal('listModal');

      const msg = count > 0
        ? `לרשימה "${list.name}" יש ${count} משימות. מחיקת הרשימה תמחק גם אותן. להמשיך?`
        : `למחוק את הרשימה "${list.name}"?`;

      openConfirmModal('מחיקת רשימה', msg, () => {
        state.lists = state.lists.filter((l) => l.id !== id);
        state.tasks = state.tasks.filter((t) => t.listId !== id);
        if (state.ui.activeListId === id) {
          state.ui.activeListId = 'all';
        }
        saveState();
        renderAll();
        if (isGoogleSession()) {
          executeGoogleWrite({
            label: 'מחיקת רשימה',
            action: () => window.GoogleSync.deleteTaskList(id),
            successToast: `הרשימה "${list.name}" נמחקה`,
          });
        } else {
          showToast(`הרשימה "${list.name}" נמחקה`);
        }
      });
    });

    // 13. Tags Manager Form Submit & Cancel
    document.getElementById('tagForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('tagEditId').value;
      const name = document.getElementById('tagNameInput').value.trim();
      if (!name) return;
      recordRecentColor(selectedTagColor);

      if (id) {
        const tag = getTagById(id);
        if (tag) {
          tag.name = name;
          tag.color = selectedTagColor;
        }
        showToast(`התג "${name}" עודכן`);
      } else {
        const newTag = {
          id: uid('tag'),
          name,
          color: selectedTagColor,
        };
        state.tags.push(newTag);
        // If Task Modal is currently open in background, auto-attach newly created tag to it!
        if (document.getElementById('taskModal').classList.contains('open')) {
          editingTaskTagIds.add(newTag.id);
        }
        showToast(`התג "${name}" נוצר`);
      }

      saveState();
      resetTagForm();
      renderTagsManageList();
      renderTaskModalTagPicker();
      renderAll();
    });

    document.getElementById('btnCancelTagEdit').addEventListener('click', () => {
      resetTagForm();
    });

    // 14. Confirm Modal Action
    document.getElementById('btnConfirmAction').addEventListener('click', () => {
      const cb = confirmCallback;
      confirmCallback = null;
      closeModal('confirmModal');
      if (typeof cb === 'function') cb();
    });

    // 15. Escape Key closes topmost open modal or calendars sheet
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const calDd = document.getElementById('calendarsDropdown');
        if (calDd && !calDd.hidden) {
          setCalendarsDropdownOpen(false);
          return;
        }
        const openModals = Array.from(document.querySelectorAll('.modal-backdrop.open'));
        if (openModals.length > 0) {
          const topId = openModals[openModals.length - 1].id;
          if (topId === 'recurrenceScopeModal') {
            cancelRecurrenceScope();
          } else {
            closeModal(topId);
          }
        }
      }
    });
  }

  // =========================================================================
  // Initialization
  // =========================================================================

  function init() {
    // Always open on "מבט-על" (Overview) by default on app launch
    state.ui.activeView = 'overview';

    bindEvents();
    setupMobileCalendarSwipe();
    updateGoogleHeaderUI();
    applyActiveView();
    scrollCalendarToMorning();

    // Auto-restore Google connection from localStorage, or attempt Silent Refresh if expired
    if (window.GoogleSync && !window.GoogleSync.isFileProtocol()) {
      if (typeof window.GoogleSync.setOnTokenRefreshed === 'function') {
        window.GoogleSync.setOnTokenRefreshed(() => {
          googleMode = true;
          startAutoSyncTimer();
          updateGoogleHeaderUI();
          syncFromGoogle(true);
        });
      }
      const authStatus = window.GoogleSync.restoreSession();
      if (authStatus === 'valid') {
        googleMode = true;
        updateGoogleHeaderUI();
        syncFromGoogle(true);
      } else if (authStatus === 'expired') {
        // Attempt silent background token refresh before requiring manual tap
        window.GoogleSync.trySilentRefresh().then((ok) => {
          if (ok) {
            googleMode = true;
            startAutoSyncTimer();
            updateGoogleHeaderUI();
            syncFromGoogle(true);
          }
        });
      }
    }

    // Keep current-time red line fresh every minute
    setInterval(() => {
      if (state.ui.activeView === 'schedule') {
        renderCalendar();
      }
    }, 60 * 1000);

    // Resilient background auto-refresh timer every 3 minutes (never stops permanently on token expiry)
    startAutoSyncTimer();

    // Immediately check token (silent refresh if needed) & pull latest updates whenever returning to tab/app
    const handleReturnToApp = () => {
      if (document.hidden || !window.GoogleSync || window.GoogleSync.isFileProtocol()) return;
      const now = Date.now();
      if (now - lastResumeCheckAt < 4000) return; // Deduplicate back-to-back visibilitychange + focus
      lastResumeCheckAt = now;
      ensureFreshSessionAndSync({ silent: true, forceSync: false, minGapMs: 5000 });
    };

    document.addEventListener('visibilitychange', handleReturnToApp);
    window.addEventListener('focus', handleReturnToApp);
    window.addEventListener('online', handleReturnToApp);

    // Keep Free Canvas accurate on window resize
    window.addEventListener('resize', () => {
      if (state.ui.activeView === 'overview') {
        ensureFreeCanvasPositions();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
