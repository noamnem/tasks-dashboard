/* ==========================================================================
   Google Calendar & Google Tasks Two-Way Sync Module (Client-Side GIS)
   ========================================================================== */

(() => {
  'use strict';

  const CLIENT_ID_STORAGE_KEY = 'personal_dashboard_google_client_id_v1';
  const AUTH_STORAGE_KEY = 'personal_dashboard_google_auth_v1';
  const PROACTIVE_REFRESH_MARGIN_MS = 8 * 60 * 1000; // Proactive silent refresh ~8 minutes before token expiry

  const SCOPES = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ');

  // Unified Single Source of Truth for Google Calendar's 24 official palette colors:
  // - calColorId: exact ID in Google Calendar API `colors.calendar` ("1".."24")
  // - eventColorId: exact ID in Google Calendar API `colors.event` ("1".."11") for the 11 native event colors, or null for the 13 calendar-only colors
  // - fallbackEventColorId: closest native `colors.event` ID ("1".."11") sent to Google when picking one of the 13 calendar-only colors on a single event
  // - hex: exact official `colors.calendar` hex matching Google Calendar's 24-color palette
  // - name: exact official Google Calendar Hebrew color name
  const GOOGLE_PALETTE_24 = [
    { calColorId: '21', eventColorId: null, fallbackEventColorId: '4',  hex: '#CCA6AC', name: 'רדיקיו' },
    { calColorId: '22', eventColorId: null, fallbackEventColorId: '4',  hex: '#F691B2', name: 'פריחת הדובדבן' },
    { calColorId: '2',  eventColorId: '4',  fallbackEventColorId: '4',  hex: '#D06B64', name: 'פלמינגו' },
    { calColorId: '3',  eventColorId: '11', fallbackEventColorId: '11', hex: '#F83A22', name: 'עגבנייה' },
    { calColorId: '4',  eventColorId: '6',  fallbackEventColorId: '6',  hex: '#FA573C', name: 'מנדרינה' },
    { calColorId: '5',  eventColorId: null, fallbackEventColorId: '6',  hex: '#FF7537', name: 'דלעת' },
    { calColorId: '6',  eventColorId: null, fallbackEventColorId: '5',  hex: '#FFAD46', name: 'מנגו' },
    { calColorId: '12', eventColorId: '5',  fallbackEventColorId: '5',  hex: '#FAD165', name: 'בננה' },
    { calColorId: '11', eventColorId: null, fallbackEventColorId: '5',  hex: '#FBE983', name: 'אתרוג' },
    { calColorId: '10', eventColorId: null, fallbackEventColorId: '10', hex: '#B3DC6C', name: 'אבוקדו' },
    { calColorId: '9',  eventColorId: null, fallbackEventColorId: '10', hex: '#7BD148', name: 'פיסטוק' },
    { calColorId: '8',  eventColorId: '10', fallbackEventColorId: '10', hex: '#16A765', name: 'בזיליקום' },
    { calColorId: '13', eventColorId: '2',  fallbackEventColorId: '2',  hex: '#92E1C0', name: 'מרווה' },
    { calColorId: '7',  eventColorId: null, fallbackEventColorId: '2',  hex: '#42D692', name: 'אקליפטוס' },
    { calColorId: '14', eventColorId: '7',  fallbackEventColorId: '7',  hex: '#9FE1E7', name: 'טווס' },
    { calColorId: '15', eventColorId: null, fallbackEventColorId: '9',  hex: '#9FC6E7', name: 'קובלט' },
    { calColorId: '17', eventColorId: '1',  fallbackEventColorId: '1',  hex: '#9A9CFF', name: 'לבנדר' },
    { calColorId: '16', eventColorId: '9',  fallbackEventColorId: '9',  hex: '#4986E7', name: 'אוכמניות' },
    { calColorId: '18', eventColorId: null, fallbackEventColorId: '1',  hex: '#B99AFF', name: 'ויסטריה' },
    { calColorId: '24', eventColorId: null, fallbackEventColorId: '3',  hex: '#A47AE2', name: 'אחלמה' },
    { calColorId: '23', eventColorId: '3',  fallbackEventColorId: '3',  hex: '#CD74E6', name: 'ענבים' },
    { calColorId: '1',  eventColorId: null, fallbackEventColorId: '8',  hex: '#AC725E', name: 'קקאו' },
    { calColorId: '19', eventColorId: '8',  fallbackEventColorId: '8',  hex: '#C2C2C2', name: 'גרפיט' },
    { calColorId: '20', eventColorId: null, fallbackEventColorId: '8',  hex: '#CABDBF', name: 'לבנה' },
  ];

  // Fast explicit lookup maps keyed ONLY by exact Google colorId (never by array index)
  const PALETTE_BY_CAL_ID = {};
  const PALETTE_BY_EVENT_ID = {};
  GOOGLE_PALETTE_24.forEach((entry) => {
    PALETTE_BY_CAL_ID[entry.calColorId] = entry;
    if (entry.eventColorId) {
      PALETTE_BY_EVENT_ID[entry.eventColorId] = entry;
    }
  });

  let colorsLoadedFromApi = false;
  const CLOUD_SYNC_TAG = 'v1';
  const CLOUD_SYNC_DATE_START = '2000-01-01';
  const CLOUD_SYNC_DATE_END = '2000-01-02';
  const CLOUD_SYNC_MAX_DESC_CHARS = 7800;
  let cachedCloudSyncEventId = null;

  let accessToken = null;
  let tokenExpiresAt = 0;
  let userProfile = null;
  let wasPreviouslyConnected = false;
  let tokenClient = null;
  let initializedClientId = null;
  let silentRefreshPromise = null;
  let proactiveRefreshTimer = null;
  let onTokenRefreshedCallback = null;

  // =========================================================================
  // Helpers
  // =========================================================================

  function isFileProtocol() {
    return window.location.protocol === 'file:';
  }

  function getClientId() {
    try {
      const saved = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch (_) {}
    if (window.DASHBOARD_CONFIG && window.DASHBOARD_CONFIG.GOOGLE_CLIENT_ID) {
      return String(window.DASHBOARD_CONFIG.GOOGLE_CLIENT_ID).trim();
    }
    return '';
  }

  function setClientId(clientId) {
    const clean = String(clientId || '').trim();
    try {
      if (clean) {
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
      }
    } catch (_) {}
    if (initializedClientId !== clean) {
      tokenClient = null;
      initializedClientId = null;
    }
  }

  function restoreSession() {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return 'none';
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return 'none';

      userProfile = parsed.userProfile || null;
      wasPreviouslyConnected = Boolean(parsed.wasConnected);

      if (parsed.accessToken && parsed.expiresAt && Date.now() < parsed.expiresAt - 30000) {
        accessToken = parsed.accessToken;
        tokenExpiresAt = parsed.expiresAt;
        scheduleProactiveRefresh();
        return 'valid';
      }
      if (wasPreviouslyConnected) {
        return 'expired';
      }
    } catch (_) {}
    return 'none';
  }

  function persistSession(keepRemembered = true) {
    try {
      if (accessToken) {
        wasPreviouslyConnected = true;
        localStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({
            accessToken,
            expiresAt: tokenExpiresAt,
            userProfile,
            wasConnected: true,
          })
        );
      } else if (keepRemembered && wasPreviouslyConnected) {
        // Keep userProfile + wasConnected flag so Silent Refresh can run on next open
        localStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({
            accessToken: null,
            expiresAt: 0,
            userProfile,
            wasConnected: true,
          })
        );
      } else {
        wasPreviouslyConnected = false;
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch (_) {}
  }

  function isConnected() {
    return Boolean(accessToken && Date.now() < tokenExpiresAt - 15000);
  }

  function isTokenExpiringSoon() {
    return Boolean(accessToken && Date.now() >= tokenExpiresAt - PROACTIVE_REFRESH_MARGIN_MS);
  }

  function setOnTokenRefreshed(fn) {
    onTokenRefreshedCallback = typeof fn === 'function' ? fn : null;
  }

  function clearProactiveRefreshTimer() {
    if (proactiveRefreshTimer) {
      clearTimeout(proactiveRefreshTimer);
      proactiveRefreshTimer = null;
    }
  }

  function scheduleProactiveRefresh() {
    clearProactiveRefreshTimer();
    if (!accessToken || !tokenExpiresAt) return;
    const msUntilProactive = tokenExpiresAt - Date.now() - PROACTIVE_REFRESH_MARGIN_MS;
    const delay = Math.max(15000, msUntilProactive);
    proactiveRefreshTimer = setTimeout(async () => {
      proactiveRefreshTimer = null;
      if (!accessToken || !wasPreviouslyConnected) return;
      if (document.hidden) return; // Will refresh immediately on visibilitychange / focus when returning
      const ok = await trySilentRefresh();
      if (ok && typeof onTokenRefreshedCallback === 'function') {
        try {
          onTokenRefreshedCallback();
        } catch (_) {}
      }
    }, delay);
  }

  function hasRememberedSession() {
    return wasPreviouslyConnected;
  }

  function getUser() {
    return userProfile;
  }

  function waitForGisReady(timeoutMs = 5000) {
    return new Promise((resolve) => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) {
        resolve(true);
        return;
      }
      const start = Date.now();
      const timer = setInterval(() => {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) {
          clearInterval(timer);
          resolve(true);
        } else if (Date.now() - start >= timeoutMs) {
          clearInterval(timer);
          resolve(false);
        }
      }, 150);
    });
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function toLocalIsoDateTime(dateKey, totalMinutes) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const h = Math.floor(totalMinutes / 60);
    const min = totalMinutes % 60;
    const dt = new Date(y, m - 1, d, h, min, 0);
    const offsetMins = -dt.getTimezoneOffset();
    const sign = offsetMins >= 0 ? '+' : '-';
    const absOff = Math.abs(offsetMins);
    const offH = pad2(Math.floor(absOff / 60));
    const offM = pad2(absOff % 60);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:00${sign}${offH}:${offM}`;
  }

  function getPalette() {
    return GOOGLE_PALETTE_24.map((e) => Object.assign({}, e));
  }

  function getHexForCalendarColorId(calColorId) {
    if (!calColorId) return null;
    const entry = PALETTE_BY_CAL_ID[String(calColorId)];
    return entry ? entry.hex : null;
  }

  function getHexForEventColorId(eventColorId) {
    if (!eventColorId) return null;
    const entry = PALETTE_BY_EVENT_ID[String(eventColorId)];
    return entry ? entry.hex : null;
  }

  function findPaletteEntryByHex(hex) {
    if (!hex) return null;
    const norm = hex.trim().toLowerCase();
    return GOOGLE_PALETTE_24.find((e) => e.hex.toLowerCase() === norm) || null;
  }

  function findExactEventColorId(hex) {
    const entry = findPaletteEntryByHex(hex);
    return entry && entry.eventColorId ? entry.eventColorId : null;
  }

  function findExactCalendarColorId(hex) {
    const entry = findPaletteEntryByHex(hex);
    return entry ? entry.calColorId : null;
  }

  function findClosestEventColorId(hex) {
    if (!hex) return undefined;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return undefined;
    const r1 = parseInt(clean.slice(0, 2), 16);
    const g1 = parseInt(clean.slice(2, 4), 16);
    const b1 = parseInt(clean.slice(4, 6), 16);
    let bestId = undefined;
    let bestDist = Infinity;
    Object.entries(PALETTE_BY_EVENT_ID).forEach(([eventId, entry]) => {
      const c = entry.hex.replace('#', '');
      const r2 = parseInt(c.slice(0, 2), 16);
      const g2 = parseInt(c.slice(2, 4), 16);
      const b2 = parseInt(c.slice(4, 6), 16);
      const dist = (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestId = eventId;
      }
    });
    return bestId;
  }

  // Exact translation from dashboard color -> Google Events API `colorId` ("1".."11"):
  // 1) If chosen from the 24-color palette: uses exact `eventColorId` (or explicit hue-family `fallbackEventColorId` for the 13 calendar-only colors)
  // 2) If chosen from the custom spectrum: maps to closest among the 11 native event colors
  function resolveEventColorIdForSync(hex) {
    const entry = findPaletteEntryByHex(hex);
    if (entry) {
      return entry.eventColorId || entry.fallbackEventColorId || undefined;
    }
    return findClosestEventColorId(hex);
  }

  // =========================================================================
  // Auth (Google Identity Services)
  // =========================================================================

  function requestSignIn(promptMode = 'consent', loginHint = null) {
    return new Promise((resolve, reject) => {
      if (isFileProtocol()) {
        reject(new Error('FILE_PROTOCOL'));
        return;
      }
      const clientId = getClientId();
      if (!clientId) {
        reject(new Error('MISSING_CLIENT_ID'));
        return;
      }
      if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
        reject(new Error('GIS_NOT_LOADED'));
        return;
      }

      let settled = false;
      const isSilent = promptMode === '';
      let silentTimer = null;
      if (isSilent) {
        silentTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('SILENT_TIMEOUT'));
          }
        }, 6500);
      }

      const doneResolve = (val) => {
        if (settled) return;
        settled = true;
        if (silentTimer) clearTimeout(silentTimer);
        resolve(val);
      };

      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        if (silentTimer) clearTimeout(silentTimer);
        reject(err);
      };

      const callback = async (resp) => {
        if (resp.error) {
          doneReject(new Error(resp.error_description || resp.error));
          return;
        }
        accessToken = resp.access_token;
        const expiresInSec = Number(resp.expires_in) || 3500;
        tokenExpiresAt = Date.now() + expiresInSec * 1000;
        try {
          userProfile = await fetchUserProfile();
        } catch (_) {
          userProfile = userProfile || { email: '', name: 'חשבון Google' };
        }
        persistSession(true);
        scheduleProactiveRefresh();
        doneResolve({ accessToken, userProfile });
      };

      const errorCallback = (err) => {
        doneReject(new Error((err && (err.message || err.type)) || 'POPUP_BLOCKED'));
      };

      const hintEmail = loginHint || (userProfile && userProfile.email) || '';

      if (!tokenClient || initializedClientId !== clientId) {
        const initCfg = {
          client_id: clientId,
          scope: SCOPES,
          callback,
          error_callback: errorCallback,
        };
        if (hintEmail) initCfg.hint = hintEmail;
        tokenClient = window.google.accounts.oauth2.initTokenClient(initCfg);
        initializedClientId = clientId;
      } else {
        tokenClient.callback = callback;
        tokenClient.error_callback = errorCallback;
      }

      const reqOpts = { prompt: promptMode };
      if (hintEmail) {
        reqOpts.hint = hintEmail;
        reqOpts.login_hint = hintEmail;
      }
      tokenClient.requestAccessToken(reqOpts);
    });
  }

  async function trySilentRefresh() {
    if (isFileProtocol() || !getClientId()) return false;
    if (silentRefreshPromise) return silentRefreshPromise;

    silentRefreshPromise = (async () => {
      const ready = await waitForGisReady(5000);
      if (!ready) return false;
      try {
        await requestSignIn('', (userProfile && userProfile.email) || null);
        return true;
      } catch (_) {
        return false;
      } finally {
        silentRefreshPromise = null;
      }
    })();

    return silentRefreshPromise;
  }

  function signOut() {
    clearProactiveRefreshTimer();
    const tokenToRevoke = accessToken;
    accessToken = null;
    tokenExpiresAt = 0;
    userProfile = null;
    cachedCloudSyncEventId = null;
    persistSession(false);
    if (tokenToRevoke && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(tokenToRevoke, () => {});
      } catch (_) {}
    }
  }

  async function apiFetch(url, options = {}, _retried = false) {
    const method = ((options && options.method) || 'GET').toUpperCase();
    const isWrite = method !== 'GET' && method !== 'HEAD';

    // Before every call (especially writes), ensure we have a fresh token via silent refresh if expired or expiring soon
    if (!isConnected() || (isWrite && isTokenExpiringSoon())) {
      if (wasPreviouslyConnected || accessToken) {
        await trySilentRefresh();
      }
      if (!isConnected()) {
        throw new Error('TOKEN_EXPIRED');
      }
    }

    const headers = Object.assign(
      {
        Authorization: `Bearer ${accessToken}`,
      },
      options.headers || {}
    );
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, Object.assign({}, options, { headers }));
    if (res.status === 401) {
      accessToken = null;
      tokenExpiresAt = 0;
      persistSession(true);

      // Automatically attempt silent refresh and retry the exact same request once so writes are never lost
      if (!_retried) {
        const renewed = await trySilentRefresh();
        if (renewed && isConnected()) {
          return apiFetch(url, options, true);
        }
      }
      throw new Error('TOKEN_EXPIRED');
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  async function fetchUserProfile() {
    const data = await apiFetch('https://www.googleapis.com/oauth2/v2/userinfo');
    return {
      email: data.email || '',
      name: data.given_name || data.name || data.email || 'חשבון Google',
    };
  }

  // =========================================================================
  // Google Calendar API v3
  // =========================================================================

  // Syncs the 24 `colors.calendar` ("1".."24") hex values from Google's `colors.get` API
  // by exact `calColorId` key. Never overwrites event display shades with legacy mismatched `colors.event` hexes.
  async function fetchColors(force = false) {
    if (colorsLoadedFromApi && !force) {
      return getGoogleColors();
    }
    try {
      const data = await apiFetch('https://www.googleapis.com/calendar/v3/colors');
      if (data && data.calendar && typeof data.calendar === 'object') {
        Object.entries(data.calendar).forEach(([calId, entry]) => {
          if (entry && entry.background && PALETTE_BY_CAL_ID[calId]) {
            PALETTE_BY_CAL_ID[calId].hex = entry.background.toUpperCase();
          }
        });
      }
      colorsLoadedFromApi = true;
    } catch (_) {
      // Fallback gracefully to built-in official 24-color palette
    }
    return getGoogleColors();
  }

  function getGoogleColors() {
    const calendar = {};
    const event = {};
    GOOGLE_PALETTE_24.forEach((e) => {
      calendar[e.calColorId] = e.hex;
      if (e.eventColorId) {
        event[e.eventColorId] = e.hex;
      }
    });
    return { calendar, event, palette: getPalette() };
  }

  async function fetchCalendars() {
    const data = await apiFetch('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250');
    const items = (data && data.items) || [];
    return items
      .filter((c) => !c.deleted)
      .map((c) => ({
        id: c.id,
        summary: c.summaryOverride || c.summary || c.id,
        colorId: c.colorId ? String(c.colorId) : null,
        color:
          (c.backgroundColor && c.backgroundColor.toUpperCase()) ||
          getHexForCalendarColorId(c.colorId) ||
          '#4986E7',
        primary: Boolean(c.primary),
        accessRole: c.accessRole || 'reader',
        writable: c.accessRole === 'owner' || c.accessRole === 'writer',
      }))
      .sort((a, b) => {
        if (a.primary !== b.primary) return a.primary ? -1 : 1;
        return a.summary.localeCompare(b.summary, 'he');
      });
  }

  async function fetchEventsForCalendars(calendars, timeMinDate, timeMaxDate) {
    const timeMin = encodeURIComponent(timeMinDate.toISOString());
    const timeMax = encodeURIComponent(timeMaxDate.toISOString());

    const results = await Promise.allSettled(
      calendars.map(async (cal) => {
        const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${timeMin}&timeMax=${timeMax}`;
        const data = await apiFetch(url);
        const items = (data && data.items) || [];
        return { cal, items };
      })
    );

    const events = [];
    const linkedTaskBlocks = {}; // taskId -> { googleEventId, googleCalendarId, date, startMinutes, durationMinutes }

    results.forEach((r) => {
      if (r.status !== 'fulfilled') return;
      const { cal, items } = r.value;
      items.forEach((ev) => {
        if (ev.status === 'cancelled') return;

        const privProps = (ev.extendedProperties && ev.extendedProperties.private) || {};
        if (privProps.dashboardSyncStore === CLOUD_SYNC_TAG) return; // Hidden cross-device settings record
        const linkedTaskId = privProps.dashboardTaskId;
        const dashboardColor = privProps.dashboardColor && /^#[0-9a-fA-F]{6}$/.test(privProps.dashboardColor)
          ? privProps.dashboardColor.toUpperCase()
          : null;
        const evColor = dashboardColor || (ev.colorId && getHexForEventColorId(ev.colorId)) || cal.color || '#4986E7';

        if (ev.start && ev.start.dateTime) {
          const startDt = new Date(ev.start.dateTime);
          const endDt = ev.end && ev.end.dateTime ? new Date(ev.end.dateTime) : new Date(startDt.getTime() + 60 * 60000);
          const dateKey = toDateKey(startDt);
          const startMinutes = startDt.getHours() * 60 + startDt.getMinutes();
          const diffMins = Math.round((endDt.getTime() - startDt.getTime()) / 60000);
          const durationMinutes = Math.max(30, Math.min(diffMins || 60, 24 * 60 - startMinutes));

          if (linkedTaskId) {
            linkedTaskBlocks[linkedTaskId] = {
              googleEventId: ev.id,
              googleCalendarId: cal.id,
              date: dateKey,
              startMinutes,
              durationMinutes,
            };
            return; // Shown as the linked task block instead of a duplicate event
          }

          events.push({
            id: ev.id,
            rawEventId: ev.id,
            recurringEventId: ev.recurringEventId || null,
            isRecurring: Boolean(ev.recurringEventId),
            originalStartTime: ev.originalStartTime || null,
            googleCalendarId: cal.id,
            calendarName: cal.summary,
            writable: cal.writable,
            allDay: false,
            title: ev.summary || '(ללא כותרת)',
            date: dateKey,
            startMinutes,
            durationMinutes,
            color: evColor,
            googleColorId: ev.colorId || null,
            dashboardColor,
            notes: [ev.location, ev.description].filter(Boolean).join(' · '),
          });
        } else if (ev.start && ev.start.date) {
          // All-day event (expand multi-day ranges cleanly)
          const [sy, sm, sd] = ev.start.date.split('-').map(Number);
          const startD = new Date(sy, sm - 1, sd);
          let endD = new Date(sy, sm - 1, sd + 1);
          if (ev.end && ev.end.date) {
            const [ey, em, ed] = ev.end.date.split('-').map(Number);
            endD = new Date(ey, em - 1, ed);
          }
          const cur = new Date(startD.getTime());
          let guard = 0;
          while (cur < endD && guard < 31) {
            events.push({
              id: guard === 0 ? ev.id : `${ev.id}_d${guard}`,
              rawEventId: ev.id,
              recurringEventId: ev.recurringEventId || null,
              isRecurring: Boolean(ev.recurringEventId),
              originalStartTime: ev.originalStartTime || null,
              googleCalendarId: cal.id,
              calendarName: cal.summary,
              writable: cal.writable,
              allDay: true,
              title: ev.summary || '(ללא כותרת)',
              date: toDateKey(cur),
              startMinutes: 0,
              durationMinutes: 60,
              color: evColor,
              googleColorId: ev.colorId || null,
              dashboardColor,
              notes: [ev.location, ev.description].filter(Boolean).join(' · '),
            });
            cur.setDate(cur.getDate() + 1);
            guard += 1;
          }
        }
      });
    });

    return { events, linkedTaskBlocks };
  }

  function getLocalTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem';
    } catch (_) {
      return 'Asia/Jerusalem';
    }
  }

  function shiftDateKey(dateKey, deltaDays) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return toDateKey(dt);
  }

  function diffDaysBetweenKeys(fromKey, toKey) {
    const [y1, m1, d1] = fromKey.split('-').map(Number);
    const [y2, m2, d2] = toKey.split('-').map(Number);
    const utc1 = Date.UTC(y1, m1 - 1, d1);
    const utc2 = Date.UTC(y2, m2 - 1, d2);
    return Math.round((utc2 - utc1) / 86400000);
  }

  function getRRuleDayCode(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const codes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    return codes[new Date(y, m - 1, d).getDay()];
  }

  function truncateRecurrenceBeforeDate(recurrenceArr, splitDateKey) {
    const prevKey = shiftDateKey(splitDateKey, -1);
    const untilStamp = `${prevKey.replace(/-/g, '')}T235959Z`;
    return (recurrenceArr || []).map((line) => {
      if (!line.startsWith('RRULE:')) return line;
      const body = line
        .slice(6)
        .split(';')
        .filter((part) => part && !part.startsWith('UNTIL=') && !part.startsWith('COUNT='));
      body.push(`UNTIL=${untilStamp}`);
      return `RRULE:${body.join(';')}`;
    });
  }

  function adjustRecurrenceForShiftedDay(recurrenceArr, oldDateKey, newDateKey, stripCount = false) {
    const oldCode = getRRuleDayCode(oldDateKey);
    const newCode = getRRuleDayCode(newDateKey);
    return (recurrenceArr || []).map((line) => {
      if (!line.startsWith('RRULE:')) return line;
      const parts = line
        .slice(6)
        .split(';')
        .filter((part) => part && (!stripCount || !part.startsWith('COUNT=')))
        .map((part) => {
          if (oldCode !== newCode && part === `BYDAY=${oldCode}`) {
            return `BYDAY=${newCode}`;
          }
          return part;
        });
      return `RRULE:${parts.join(';')}`;
    });
  }

  async function fetchCalendarEvent(calendarId, eventId) {
    return apiFetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`
    );
  }

  async function sendEventWriteWithColorFallback(url, method, body) {
    try {
      return await apiFetch(url, {
        method,
        body: JSON.stringify(body),
      });
    } catch (err) {
      const msg = (err && err.message) || '';
      if (body.colorId && /color/i.test(msg)) {
        const retryBody = Object.assign({}, body);
        delete retryBody.colorId;
        return apiFetch(url, {
          method,
          body: JSON.stringify(retryBody),
        });
      }
      throw err;
    }
  }

  async function createCalendarEvent(calendarId, { title, date, startMinutes, durationMinutes, notes, color, recurrence, dashboardTaskId, dashboardListId }) {
    const tz = getLocalTimeZone();
    const body = {
      summary: title,
      description: notes || '',
      start: { dateTime: toLocalIsoDateTime(date, startMinutes), timeZone: tz },
      end: { dateTime: toLocalIsoDateTime(date, startMinutes + (durationMinutes || 60)), timeZone: tz },
    };
    if (Array.isArray(recurrence) && recurrence.length > 0) {
      body.recurrence = recurrence;
    }
    const privExt = {};
    if (color) {
      const colorId = resolveEventColorIdForSync(color);
      if (colorId) body.colorId = colorId;
      // Store exact non-native color (13 calendar-only colors or custom spectrum) on the event itself so all devices see it
      privExt.dashboardColor = findExactEventColorId(color) ? '' : color.trim().toUpperCase();
    }
    if (dashboardTaskId) {
      privExt.dashboardTaskId = String(dashboardTaskId);
      privExt.dashboardListId = String(dashboardListId || '');
    }
    if (Object.keys(privExt).length > 0) {
      body.extendedProperties = { private: privExt };
    }
    return sendEventWriteWithColorFallback(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      'POST',
      body
    );
  }

  async function updateCalendarEvent(calendarId, eventId, { title, date, startMinutes, durationMinutes, notes, color, recurrence }) {
    const tz = getLocalTimeZone();
    const body = {};
    if (title !== undefined) body.summary = title;
    if (notes !== undefined) body.description = notes;
    if (date !== undefined && startMinutes !== undefined) {
      const dur = durationMinutes || 60;
      body.start = { dateTime: toLocalIsoDateTime(date, startMinutes), timeZone: tz };
      body.end = { dateTime: toLocalIsoDateTime(date, startMinutes + dur), timeZone: tz };
    }
    if (recurrence !== undefined) {
      body.recurrence = Array.isArray(recurrence) ? recurrence : [];
    }
    if (color) {
      const colorId = resolveEventColorIdForSync(color);
      if (colorId) body.colorId = colorId;
      body.extendedProperties = {
        private: {
          dashboardColor: findExactEventColorId(color) ? '' : color.trim().toUpperCase(),
        },
      };
    }
    return sendEventWriteWithColorFallback(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      'PATCH',
      body
    );
  }

  // =========================================================================
  // Cross-Device Cloud Settings Sync (Hidden Private Record in Primary Calendar)
  // =========================================================================

  async function fetchCloudSettings() {
    try {
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?privateExtendedProperty=${encodeURIComponent(`dashboardSyncStore=${CLOUD_SYNC_TAG}`)}&maxResults=5&singleEvents=false`;
      const data = await apiFetch(url);
      const items = ((data && data.items) || []).filter((e) => e.status !== 'cancelled');
      if (items.length === 0) return null;
      items.sort((a, b) => new Date(b.updated || 0).getTime() - new Date(a.updated || 0).getTime());
      const latest = items[0];
      cachedCloudSyncEventId = latest.id;
      if (!latest.description) return null;
      const parsed = JSON.parse(latest.description);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function serializeCloudPayloadSafe(payload) {
    const copy = JSON.parse(JSON.stringify(payload || {}));
    let str = JSON.stringify(copy);
    if (str.length <= CLOUD_SYNC_MAX_DESC_CHARS) return str;

    // Trim eventColors first (events also store dashboardColor directly in extendedProperties)
    if (copy.eventColors && typeof copy.eventColors === 'object') {
      const keys = Object.keys(copy.eventColors);
      while (str.length > CLOUD_SYNC_MAX_DESC_CHARS && keys.length > 0) {
        delete copy.eventColors[keys.shift()];
        str = JSON.stringify(copy);
      }
    }
    // If still too large, trim desktop pixel coordinates while preserving list colors & order
    if (str.length > CLOUD_SYNC_MAX_DESC_CHARS && copy.listMeta) {
      Object.values(copy.listMeta).forEach((m) => {
        if (m && typeof m === 'object') {
          delete m.x;
          delete m.y;
          delete m.z;
          delete m.width;
          delete m.height;
        }
      });
      str = JSON.stringify(copy);
    }
    return str.slice(0, CLOUD_SYNC_MAX_DESC_CHARS);
  }

  async function saveCloudSettings(payload) {
    if (!isConnected() && !wasPreviouslyConnected) return null;
    const jsonStr = serializeCloudPayloadSafe(payload);
    if (!cachedCloudSyncEventId) {
      await fetchCloudSettings();
    }
    if (cachedCloudSyncEventId) {
      try {
        return await apiFetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(cachedCloudSyncEventId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ description: jsonStr }),
          }
        );
      } catch (_) {
        cachedCloudSyncEventId = null;
      }
    }
    const created = await apiFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      body: JSON.stringify({
        summary: 'הגדרות סנכרון דשבורד (לא למחוק)',
        description: jsonStr,
        start: { date: CLOUD_SYNC_DATE_START },
        end: { date: CLOUD_SYNC_DATE_END },
        transparency: 'transparent',
        visibility: 'private',
        reminders: { useDefault: false, overrides: [] },
        extendedProperties: {
          private: {
            dashboardSyncStore: CLOUD_SYNC_TAG,
          },
        },
      }),
    });
    if (created && created.id) {
      cachedCloudSyncEventId = created.id;
    }
    return created;
  }

  async function deleteCalendarEvent(calendarId, eventId) {
    return apiFetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' }
    );
  }

  async function updateRecurringEvent(calendarId, instanceEv, scope, updates) {
    const instanceId = instanceEv.rawEventId || instanceEv.id;
    const masterId = instanceEv.recurringEventId;

    if (scope === 'this' || !masterId) {
      return updateCalendarEvent(calendarId, instanceId, {
        title: updates.title,
        date: updates.date,
        startMinutes: updates.startMinutes,
        durationMinutes: updates.durationMinutes,
        notes: updates.notes,
        color: updates.color,
      });
    }

    const master = await fetchCalendarEvent(calendarId, masterId);
    const masterStartDt = master.start && master.start.dateTime ? new Date(master.start.dateTime) : null;
    const masterStartKey = masterStartDt
      ? toDateKey(masterStartDt)
      : (master.start && master.start.date) || instanceEv.date;

    const origInstanceKey =
      instanceEv.originalStartTime && instanceEv.originalStartTime.dateTime
        ? toDateKey(new Date(instanceEv.originalStartTime.dateTime))
        : (instanceEv.originalStartTime && instanceEv.originalStartTime.date) || instanceEv.date;

    // Effective scope: 'following' on the very first occurrence is equivalent to updating the whole series
    const effectiveScope = scope === 'following' && origInstanceKey <= masterStartKey ? 'all' : scope;

    if (effectiveScope === 'all') {
      const targetDate = updates.date !== undefined ? updates.date : instanceEv.date;
      const dayDelta = diffDaysBetweenKeys(instanceEv.date, targetDate);
      const newMasterDate = shiftDateKey(masterStartKey, dayDelta);

      const newStartMinutes =
        updates.startMinutes !== undefined
          ? updates.startMinutes
          : masterStartDt
            ? masterStartDt.getHours() * 60 + masterStartDt.getMinutes()
            : instanceEv.startMinutes;

      const newDuration = updates.durationMinutes !== undefined ? updates.durationMinutes : instanceEv.durationMinutes;

      let nextRecurrence = updates.recurrence;
      if (nextRecurrence === undefined && Array.isArray(master.recurrence)) {
        nextRecurrence = adjustRecurrenceForShiftedDay(master.recurrence, instanceEv.date, targetDate, false);
      }

      return updateCalendarEvent(calendarId, masterId, {
        title: updates.title !== undefined ? updates.title : master.summary,
        date: newMasterDate,
        startMinutes: newStartMinutes,
        durationMinutes: newDuration,
        notes: updates.notes !== undefined ? updates.notes : master.description,
        color: updates.color,
        recurrence: nextRecurrence,
      });
    }

    // Scope === 'following' (mid-series split):
    // 1. Truncate old master series with UNTIL on the day before this occurrence
    if (Array.isArray(master.recurrence) && master.recurrence.length > 0) {
      const truncated = truncateRecurrenceBeforeDate(master.recurrence, origInstanceKey);
      await updateCalendarEvent(calendarId, masterId, { recurrence: truncated });
    }

    // 2. Create new continuation series starting at the updated date & time
    const targetDate = updates.date !== undefined ? updates.date : instanceEv.date;
    const targetStart = updates.startMinutes !== undefined ? updates.startMinutes : instanceEv.startMinutes;
    const targetDur = updates.durationMinutes !== undefined ? updates.durationMinutes : instanceEv.durationMinutes;
    let nextRecurrence = updates.recurrence;
    if (nextRecurrence === undefined && Array.isArray(master.recurrence)) {
      nextRecurrence = adjustRecurrenceForShiftedDay(master.recurrence, instanceEv.date, targetDate, true);
    }

    return createCalendarEvent(calendarId, {
      title: updates.title !== undefined ? updates.title : instanceEv.title,
      date: targetDate,
      startMinutes: targetStart,
      durationMinutes: targetDur,
      notes: updates.notes !== undefined ? updates.notes : (master.description || ''),
      color: updates.color || instanceEv.color,
      recurrence: nextRecurrence,
    });
  }

  async function deleteRecurringEvent(calendarId, instanceEv, scope) {
    const instanceId = instanceEv.rawEventId || instanceEv.id;
    const masterId = instanceEv.recurringEventId;

    if (scope === 'this' || !masterId) {
      return deleteCalendarEvent(calendarId, instanceId);
    }
    if (scope === 'all') {
      return deleteCalendarEvent(calendarId, masterId);
    }

    // Scope === 'following'
    const master = await fetchCalendarEvent(calendarId, masterId);
    const masterStartDt = master.start && master.start.dateTime ? new Date(master.start.dateTime) : null;
    const masterStartKey = masterStartDt
      ? toDateKey(masterStartDt)
      : (master.start && master.start.date) || instanceEv.date;

    const origInstanceKey =
      instanceEv.originalStartTime && instanceEv.originalStartTime.dateTime
        ? toDateKey(new Date(instanceEv.originalStartTime.dateTime))
        : (instanceEv.originalStartTime && instanceEv.originalStartTime.date) || instanceEv.date;

    if (origInstanceKey <= masterStartKey || !Array.isArray(master.recurrence) || master.recurrence.length === 0) {
      return deleteCalendarEvent(calendarId, masterId);
    }

    const truncated = truncateRecurrenceBeforeDate(master.recurrence, origInstanceKey);
    return updateCalendarEvent(calendarId, masterId, { recurrence: truncated });
  }

  // =========================================================================
  // Google Tasks API v1
  // =========================================================================

  async function fetchTaskLists() {
    const data = await apiFetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100');
    return ((data && data.items) || []).map((l, idx) => ({
      id: l.id,
      name: l.title || 'רשימה',
      defaultIndex: idx,
    }));
  }

  async function fetchTasksForLists(lists) {
    const results = await Promise.allSettled(
      lists.map(async (list) => {
        const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks?showCompleted=true&showHidden=true&maxResults=100`;
        const data = await apiFetch(url);
        const items = (data && data.items) || [];
        return { listId: list.id, items };
      })
    );

    const tasks = [];
    results.forEach((r) => {
      if (r.status !== 'fulfilled') return;
      const { listId, items } = r.value;
      items
        .filter((t) => !t.deleted && t.title && t.title.trim())
        .forEach((t, idx) => {
          tasks.push({
            id: t.id,
            listId,
            title: t.title,
            notes: t.notes || '',
            completed: t.status === 'completed',
            due: t.due || null,
            position: t.position || String(idx),
            order: idx,
          });
        });
    });

    return tasks;
  }

  async function createTaskList(title) {
    return apiFetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  }

  async function updateTaskList(listId, title) {
    return apiFetch(`https://tasks.googleapis.com/tasks/v1/users/@me/lists/${encodeURIComponent(listId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
  }

  async function deleteTaskList(listId) {
    return apiFetch(`https://tasks.googleapis.com/tasks/v1/users/@me/lists/${encodeURIComponent(listId)}`, {
      method: 'DELETE',
    });
  }

  async function createTask(listId, { title, notes }) {
    return apiFetch(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`, {
      method: 'POST',
      body: JSON.stringify({ title, notes: notes || '' }),
    });
  }

  async function updateTask(listId, taskId, patch) {
    return apiFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    );
  }

  async function deleteTask(listId, taskId) {
    return apiFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' }
    );
  }

  window.GoogleSync = {
    isFileProtocol,
    getClientId,
    setClientId,
    restoreSession,
    isConnected,
    isTokenExpiringSoon,
    setOnTokenRefreshed,
    hasRememberedSession,
    getUser,
    requestSignIn,
    trySilentRefresh,
    signOut,
    fetchColors,
    getGoogleColors,
    getPalette,
    getHexForCalendarColorId,
    getHexForEventColorId,
    findExactEventColorId,
    findExactCalendarColorId,
    resolveEventColorIdForSync,
    fetchCloudSettings,
    saveCloudSettings,
    fetchCalendars,
    fetchEventsForCalendars,
    fetchCalendarEvent,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    updateRecurringEvent,
    deleteRecurringEvent,
    fetchTaskLists,
    fetchTasksForLists,
    createTaskList,
    updateTaskList,
    deleteTaskList,
    createTask,
    updateTask,
    deleteTask,
  };
})();
