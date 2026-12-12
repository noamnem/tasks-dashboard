/* ==========================================================================
   Google Calendar & Google Tasks Two-Way Sync Module (Client-Side GIS)
   ========================================================================== */

(() => {
  'use strict';

  const CLIENT_ID_STORAGE_KEY = 'personal_dashboard_google_client_id_v1';
  const AUTH_STORAGE_KEY = 'personal_dashboard_google_auth_v1';

  const SCOPES = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ');

  const GOOGLE_EVENT_COLORS = {
    '1': '#7986CB',
    '2': '#33B679',
    '3': '#8E24AA',
    '4': '#E67C73',
    '5': '#F6BF26',
    '6': '#F4511E',
    '7': '#039BE5',
    '8': '#616161',
    '9': '#3F51B5',
    '10': '#0B8043',
    '11': '#D50000',
  };

  // Official 24 Google Calendar Palette Colors (colors.get -> calendar 1..24)
  const GOOGLE_CALENDAR_COLORS = {
    '1': '#AC725E',
    '2': '#D06B64',
    '3': '#F83A22',
    '4': '#FA573C',
    '5': '#FF7537',
    '6': '#FFAD46',
    '7': '#42D692',
    '8': '#16A765',
    '9': '#7BD148',
    '10': '#B3DC6C',
    '11': '#FBE983',
    '12': '#FAD165',
    '13': '#92E1C0',
    '14': '#9FE1E7',
    '15': '#9FC6E7',
    '16': '#4986E7',
    '17': '#9A9CFF',
    '18': '#B99AFF',
    '19': '#C2C2C2',
    '20': '#CABDBF',
    '21': '#CCA6AC',
    '22': '#F691B2',
    '23': '#CD74E6',
    '24': '#A47AE2',
  };

  let colorsLoadedFromApi = false;

  let accessToken = null;
  let tokenExpiresAt = 0;
  let userProfile = null;
  let wasPreviouslyConnected = false;
  let tokenClient = null;
  let initializedClientId = null;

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
    return Boolean(accessToken && Date.now() >= tokenExpiresAt - 6 * 60 * 1000);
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

  function findClosestGoogleColorId(hex) {
    if (!hex) return undefined;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return undefined;
    const r1 = parseInt(clean.slice(0, 2), 16);
    const g1 = parseInt(clean.slice(2, 4), 16);
    const b1 = parseInt(clean.slice(4, 6), 16);
    let bestId = undefined;
    let bestDist = Infinity;
    Object.entries(GOOGLE_EVENT_COLORS).forEach(([id, cHex]) => {
      const c = cHex.replace('#', '');
      const r2 = parseInt(c.slice(0, 2), 16);
      const g2 = parseInt(c.slice(2, 4), 16);
      const b2 = parseInt(c.slice(4, 6), 16);
      const dist = (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
      }
    });
    return bestId;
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
        doneResolve({ accessToken, userProfile });
      };

      const errorCallback = (err) => {
        doneReject(new Error((err && (err.message || err.type)) || 'POPUP_BLOCKED'));
      };

      if (!tokenClient || initializedClientId !== clientId) {
        tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: SCOPES,
          callback,
          error_callback: errorCallback,
        });
        initializedClientId = clientId;
      } else {
        tokenClient.callback = callback;
        tokenClient.error_callback = errorCallback;
      }

      const reqOpts = { prompt: promptMode };
      const hintEmail = loginHint || (userProfile && userProfile.email) || '';
      if (hintEmail) {
        reqOpts.hint = hintEmail;
      }
      tokenClient.requestAccessToken(reqOpts);
    });
  }

  async function trySilentRefresh() {
    if (isFileProtocol() || !getClientId()) return false;
    const ready = await waitForGisReady(5000);
    if (!ready) return false;
    try {
      await requestSignIn('', (userProfile && userProfile.email) || null);
      return true;
    } catch (_) {
      return false;
    }
  }

  function signOut() {
    const tokenToRevoke = accessToken;
    accessToken = null;
    tokenExpiresAt = 0;
    userProfile = null;
    persistSession(false);
    if (tokenToRevoke && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(tokenToRevoke, () => {});
      } catch (_) {}
    }
  }

  async function apiFetch(url, options = {}) {
    if (!isConnected()) {
      throw new Error('TOKEN_EXPIRED');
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

  async function fetchColors(force = false) {
    if (colorsLoadedFromApi && !force) {
      return {
        calendar: Object.assign({}, GOOGLE_CALENDAR_COLORS),
        event: Object.assign({}, GOOGLE_EVENT_COLORS),
      };
    }
    try {
      const data = await apiFetch('https://www.googleapis.com/calendar/v3/colors');
      if (data && data.calendar && typeof data.calendar === 'object') {
        Object.entries(data.calendar).forEach(([id, entry]) => {
          if (entry && entry.background) {
            GOOGLE_CALENDAR_COLORS[id] = entry.background.toUpperCase();
          }
        });
      }
      if (data && data.event && typeof data.event === 'object') {
        Object.entries(data.event).forEach(([id, entry]) => {
          if (entry && entry.background) {
            GOOGLE_EVENT_COLORS[id] = entry.background.toUpperCase();
          }
        });
      }
      colorsLoadedFromApi = true;
    } catch (_) {
      // Fallback gracefully to built-in official 24-color palette
    }
    return {
      calendar: Object.assign({}, GOOGLE_CALENDAR_COLORS),
      event: Object.assign({}, GOOGLE_EVENT_COLORS),
    };
  }

  function getGoogleColors() {
    return {
      calendar: Object.assign({}, GOOGLE_CALENDAR_COLORS),
      event: Object.assign({}, GOOGLE_EVENT_COLORS),
    };
  }

  async function fetchCalendars() {
    const data = await apiFetch('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250');
    const items = (data && data.items) || [];
    return items
      .filter((c) => !c.deleted)
      .map((c) => ({
        id: c.id,
        summary: c.summaryOverride || c.summary || c.id,
        color: c.backgroundColor || '#4F6DF5',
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

        const linkedTaskId = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.dashboardTaskId;
        const evColor = (ev.colorId && GOOGLE_EVENT_COLORS[ev.colorId]) || cal.color || '#5C728A';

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

  function findExactEventColorId(hex) {
    if (!hex) return null;
    const norm = hex.trim().toLowerCase();
    for (const [id, cHex] of Object.entries(GOOGLE_EVENT_COLORS)) {
      if (cHex.toLowerCase() === norm) return id;
    }
    return null;
  }

  function findExactCalendarColorId(hex) {
    if (!hex) return null;
    const norm = hex.trim().toLowerCase();
    for (const [id, cHex] of Object.entries(GOOGLE_CALENDAR_COLORS)) {
      if (cHex.toLowerCase() === norm) return id;
    }
    return null;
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
    if (color) {
      const exactEventId = findExactEventColorId(color);
      const colorId = exactEventId || findClosestGoogleColorId(color);
      if (colorId) body.colorId = colorId;
    }
    if (dashboardTaskId) {
      body.extendedProperties = {
        private: {
          dashboardTaskId: String(dashboardTaskId),
          dashboardListId: String(dashboardListId || ''),
        },
      };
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
      const exactEventId = findExactEventColorId(color);
      const colorId = exactEventId || findClosestGoogleColorId(color);
      if (colorId) body.colorId = colorId;
    }
    return sendEventWriteWithColorFallback(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      'PATCH',
      body
    );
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
    hasRememberedSession,
    getUser,
    requestSignIn,
    trySilentRefresh,
    signOut,
    fetchColors,
    getGoogleColors,
    findExactEventColorId,
    findExactCalendarColorId,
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
