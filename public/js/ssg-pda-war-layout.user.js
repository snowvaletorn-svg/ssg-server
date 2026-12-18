// ==UserScript==
// @name SSG War Layout PDA
// @namespace https://ssg-server.onrender.com
// @version 1.1.12
// @description War and faction info page member status + cooldown icons - PDA friendly
// @author SSG Team
// @license MIT
// @match *://www.torn.com/factions.php*
// @match *://torn.com/factions.php*
// @match *://www.torn.com/factions.php?step=war*
// @match *://www.torn.com/factions.php?step=your*
// @match *://www.torn.com/factions.php?step=profile*
// @match *://torn.com/factions.php?step=war*
// @match *://torn.com/factions.php?step=your*
// @match *://torn.com/factions.php?step=profile*
// @grant GM_xmlhttpRequest
// @connect ssg-server.onrender.com
// @connect localhost
// @run-at document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ─── LOGGING ──────────────────────────────────────────────────────────────
    // log() always shows in console — use it for critical diagnostics.
    // dbg() only shows when debug mode is on: localStorage.setItem('pda_war_debug', '1')
    var DEBUG = localStorage.getItem('pda_war_debug') === '1';
    function log() {
        var args = ['[SSG PDA WAR]'].concat(Array.prototype.slice.call(arguments));
        console.log.apply(console, args);
    }
    function dbg() {
        if (!DEBUG) return;
        var args = ['[SSG PDA WAR]'].concat(Array.prototype.slice.call(arguments));
        console.log.apply(console, args);
    }

    // ─── VISIBLE STATUS BANNER (since Torn blocks F12) ─────────────────────────
    var statusBanner = null;
    function showBanner(text, color) {
        if (statusBanner) {
            statusBanner.textContent = text;
            statusBanner.style.background = color || '#2d3748';
            return;
        }
        statusBanner = document.createElement('div');
        statusBanner.id = 'ssg-pda-war-banner';
        statusBanner.style.cssText =
            'position:fixed;top:0;left:0;right:0;z-index:999999;padding:6px 10px;font-family:sans-serif;font-size:12px;' +
            'color:#fff;font-weight:600;text-align:center;box-shadow:0 2px 4px rgba(0,0,0,0.3);';
        document.body.insertBefore(statusBanner, document.body.firstChild);
        statusBanner.textContent = text;
        statusBanner.style.background = color || '#2d3748';
    }
    function hideBanner() {
        if (statusBanner && statusBanner.parentNode) {
            statusBanner.parentNode.removeChild(statusBanner);
            statusBanner = null;
        }
    }

    var CONFIG = {
        serverUrl: localStorage.getItem('pda_war_server_url') || 'https://ssg-server.onrender.com',
        factionId: 53272,
        pollInterval: 5000
    };

    var state = { token: null, factionId: null, members: [], pageType: null };
    var dataLoaded = false;
    var lastFetchInfo = null;

    // ─── PAGE DETECTION ───────────────────────────────────────────────────────
    function detectPageType() {
        var href = window.location.href;
        var stepMatch = href.match(/[?&]step=(\w+)/i);
        var step = stepMatch ? stepMatch[1].toLowerCase() : '';
        if (step === 'war') return 'war';
        if (step === 'your') return 'info';
        if (step === 'profile') return 'profile';
        return 'unknown';
    }

    function load(key) { return localStorage.getItem('pda_war_' + key) || ''; }
    function save(key, value) { localStorage.setItem('pda_war_' + key, String(value == null ? '' : value)); }

    // ─── API ──────────────────────────────────────────────────────────────────
    function apiRequest(method, path, body) {
        var url = CONFIG.serverUrl + path;
        var headers = { 'Content-Type': 'application/json' };
        if (state.token) headers.Authorization = 'Bearer ' + state.token;
        var data = body ? JSON.stringify(body) : null;
        // Include the status and reply in errors so failures can be diagnosed
        var parse = function (r) {
            try { return JSON.parse(r.responseText); } catch (e) {
                throw new Error('HTTP ' + r.status + ' from ' + url + ': ' + String(r.responseText).slice(0, 120));
            }
        };

        // Torn PDA's own functions first, then userscript managers, then fetch
        var request;
        if (method === 'GET' && typeof window.PDA_httpGet === 'function') {
            request = window.PDA_httpGet(url, headers).then(parse);
        } else if (method === 'POST' && typeof window.PDA_httpPost === 'function') {
            request = window.PDA_httpPost(url, headers, data).then(parse);
        } else if (typeof GM_xmlhttpRequest !== 'undefined') {
            request = new Promise(function (resolve, reject) {
                GM_xmlhttpRequest({
                    method: method, url: url, headers: headers, data: data, timeout: 60000,
                    onload: function (r) { try { resolve(parse(r)); } catch (e) { reject(e); } },
                    onerror: function (r) { reject(new Error('Network error for ' + url + ' ' + ((r && r.error) || ''))); },
                    ontimeout: function () { reject(new Error('Timed out waiting for ' + url)); }
                });
            });
        } else {
            request = fetch(url, { method: method, headers: headers, body: data })
                .then(function (r) { return r.text().then(function (t) { return parse({ status: r.status, responseText: t }); }); });
        }
        return request;
    }

    // ─── REGISTRATION ─────────────────────────────────────────────────────────
    async function register() {
        if (load('token') && load('player_id')) {
            state.token = load('token');
            state.factionId = CONFIG.factionId;
            showBanner('SSG PDA WAR v1.1.12: Token cached, registered', '#2ecc71');
            return true;
        }

        var serverUrl = prompt('SSG War Layout PDA\nEnter the SSG Server URL:', CONFIG.serverUrl);
        if (!serverUrl || !serverUrl.trim()) return false;
        CONFIG.serverUrl = serverUrl.trim().replace(/\/+$/, '');
        save('server_url', CONFIG.serverUrl);

        var apiKey = prompt('Enter the Torn API key you use to log in at ' + CONFIG.serverUrl);
        if (!apiKey || !apiKey.trim()) return false;

        try {
            var result = await apiRequest('POST', '/api/pda/register', { apiKey: apiKey.trim() });
            if (result.success && result.token) {
                state.token = result.token;
                state.factionId = CONFIG.factionId;
                save('token', result.token);
                save('player_id', result.playerId);
                save('player_name', result.playerName);
                save('faction_id', CONFIG.factionId);
                showBanner('SSG PDA WAR v1.1.12: Registered OK', '#2ecc71');
                return true;
            }
            alert('Registration failed: ' + (result.error || 'Unknown error'));
        } catch (err) {
            console.error('[SSG PDA WAR] Registration error:', err);
            alert('Registration failed: ' + (err && err.message ? err.message : err));
        }
        return register();
    }

    // ─── FORMATTING ───────────────────────────────────────────────────────────
    function formatTime(seconds) {
        var total = Math.ceil(seconds / 60);
        var h = Math.floor(total / 60);
        var m = total % 60;
        if (h && m) return h + 'h ' + m + 'm';
        return h ? h + 'h' : m + 'm';
    }

    function badge(text, color) {
        return '<span style="color:' + color + ';background:#2d3748;padding:1px 4px;border-radius:3px;white-space:nowrap;">' + text + '</span>';
    }

    function energyBadge(value) {
        if (value === undefined || value === null) return badge('⚡ ?', '#999');
        var v = Math.round(Number(value) || 0);
        return badge('⚡ ' + v, v >= 500 ? '#4caf50' : v >= 100 ? '#e67e22' : '#ff4444');
    }

    function cooldownBadge(icon, seconds) {
        if (seconds === undefined || seconds === null) return badge(icon + ' ?', '#999');
        if (seconds <= 0) return badge(icon + ' OK', '#2ecc71');
        return badge(icon + ' ' + formatTime(seconds), '#ff6b5b');
    }

    function statusBadge(status) {
        if (status && typeof status === 'object') status = status.description || status.state;
        var s = String(status || '');
        if (!s) return badge('?', '#999');
        if (/travel|abroad|returning/i.test(s)) return badge('✈️ Traveling', '#63b3ed');
        if (/hospital/i.test(s)) return badge('🏥 Hospital', '#ff6b5b');
        if (/jail|federal|fallen/i.test(s)) return badge('❌ Away', '#999');
        return badge('✅ Okay', '#2ecc71');
    }

    function badgesFor(m) {
        var isOwn = Number(m.factionId) === Number(state.factionId) ||
            !!(m.faction && m.faction.name && m.faction.name.toLowerCase() === 'ssg');
        if (!isOwn) return statusBadge(m.status || m.statusText);

        var c = m.cooldowns || {};
        return energyBadge(c.energy !== undefined ? c.energy : m.energy) +
            cooldownBadge('💊', c.drug) +
            cooldownBadge('🏥', c.medical) +
            cooldownBadge('🍺', c.booster);
    }

    // ─── RENDER ───────────────────────────────────────────────────────────────
    // Tries column-based injection first (Icons column), then falls back to
    // link-based decoration (after player name links).
    function render() {
        log('Rendering page:', window.location.href);
        log('Members in state:', state.members.length);
        log('Profile links found:', document.querySelectorAll('a[href*="profiles.php"]').length);

        var byId = {};
        state.members.forEach(function (m) {
            var id = m.xid || m.id || m.player_id;
            if (id) byId[String(id)] = m;
        });

        log('Members indexed by ID:', Object.keys(byId).length);

        // Strategy 1: Column-based injection — put badges into the Icons column cell
        var columnResult = renderByColumn(byId);
        log('Column-based decoration:', columnResult.decorated, 'decorated /', columnResult.skipped, 'skipped');

        // Strategy 2: Link-based decoration — append badges after profile links
        var linkResult = renderByLink(byId);
        log('Link-based decoration:', linkResult.decorated, 'decorated /', linkResult.skipped, 'skipped');

        // Visible banner summary
        var totalDecorated = columnResult.decorated + linkResult.decorated;
        var profileLinks = document.querySelectorAll('a[href*="profiles.php"]').length;
        if (totalDecorated > 0) {
            showBanner('SSG PDA WAR v1.1.12: ' + totalDecorated + ' members decorated', '#2ecc71');
        } else if (state.members.length > 0) {
            showBanner('SSG PDA WAR v1.1.12: ' + state.members.length + ' members, ' + profileLinks + ' profile links, 0 decorated — DOM mismatch', '#e67e22');
        } else if (!dataLoaded) {
            showBanner('SSG PDA WAR v1.1.12: Waiting for member data…', '#2d3748');
        } else if (lastFetchInfo) {
            showBanner('SSG PDA WAR v1.1.11: ' + lastFetchInfo, '#ff4444');
        } else {
            showBanner('SSG PDA WAR v1.1.12: No member data from server', '#ff4444');
        }
    }

    // ─── COLUMN-BASED INJECTION ───────────────────────────────────────────────
    // Finds rows/containers containing member profile links, extracts the XID,
    // and injects badges into a target cell (Icons column, or fallback cells).
    function renderByColumn(byId) {
        var decorated = 0;
        var skipped = 0;

        // Try many possible row/container selectors — Torn may use tr, div, li, etc.
        var containerSelectors = [
            'tr',
            '.member-row',
            '[class*="member"]',
            'tbody tr',
            '.list-item',
            '[class*="list-item"]',
            '.faction-member',
            '[class*="faction-member"]',
            '.user-row',
            '[class*="user-row"]',
            '.faction-list div',
            '[class*="faction-list"]',
            '.members-list',
            '[class*="members-list"]',
            '.member-list-item',
            '[class*="member-list-item"]',
            'div[class*="row"]',
            '.card',
            '[class*="card"]'
        ];

        var containers = [];
        for (var i = 0; i < containerSelectors.length; i++) {
            var found = document.querySelectorAll(containerSelectors[i]);
            if (found.length > 0) {
                containers = found;
                log('Container selector "' + containerSelectors[i] + '": found', found.length, 'containers');
                break;
            }
        }

        if (containers.length === 0) {
            log('No containers found for column-based injection');
            return { decorated: 0, skipped: 0 };
        }

        containers.forEach(function (container) {
            var link = container.querySelector('a[href*="profiles.php"]');
            if (!link) {
                skipped++;
                return;
            }

            var href = link.getAttribute('href') || '';
            var match = href.match(/[?&]XID=(\d+)/i);
            if (!match) {
                skipped++;
                return;
            }

            var xid = match[1];
            var m = byId[xid];
            if (!m) {
                dbg('No member data for XID', xid, '- skipping column injection');
                skipped++;
                return;
            }

            var html = badgesFor(m);

            // Find target cell: Icons column first, then any td, then container itself
            var targetCell = null;
            var iconCells = container.querySelectorAll('td[class*="icon"], td[class*="Icon"], td[class*="ICON"], [class*="icon-column"], [class*="icons-column"]');
            if (iconCells.length > 0) {
                targetCell = iconCells[0];
                dbg('Found Icons column cell via class match');
            }

            if (!targetCell) {
                var tds = container.querySelectorAll('td');
                if (tds.length >= 2) {
                    targetCell = tds[1];
                    dbg('Using 2nd td cell as Icons column fallback');
                }
            }

            if (!targetCell) {
                var allTds = container.querySelectorAll('td');
                if (allTds.length > 0) {
                    targetCell = allTds[allTds.length - 1];
                    dbg('Using last td cell as Icons column fallback');
                }
            }

            // No td cells — inject into the container itself
            if (!targetCell) {
                targetCell = container;
                dbg('No td cells found, injecting into container itself');
            }

            var existing = targetCell.querySelector('.ssg-pda-badges');
            if (existing) {
                if (existing.dataset.ssg !== html) {
                    existing.dataset.ssg = html;
                    existing.innerHTML = html;
                }
                decorated++;
                return;
            }

            var box = document.createElement('span');
            box.className = 'ssg-pda-badges';
            box.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:3px;margin-left:4px;font-size:10px;font-weight:600;line-height:14px;vertical-align:middle;';
            box.innerHTML = html;
            targetCell.appendChild(box);
            decorated++;
        });

        return { decorated: decorated, skipped: skipped };
    }

    // ─── LINK-BASED DECORATION ────────────────────────────────────────────────
    // Appends badges after profile links (original approach, works on War page).
    function renderByLink(byId) {
        var decorated = 0;
        var skipped = 0;

        var links = document.querySelectorAll('a[href*="profiles.php"]');

        links.forEach(function (link) {
            if (link.closest('#chatRoot, [class*="chat"]')) {
                skipped++;
                return;
            }

            var href = link.getAttribute('href') || '';
            var match = href.match(/[?&]XID=(\d+)/i);
            if (!match) {
                skipped++;
                return;
            }

            var xid = match[1];
            var m = byId[xid];
            var box = link.nextElementSibling;
            if (box && !box.classList.contains('ssg-pda-badges')) box = null;

            if (!m) {
                if (box) box.remove();
                skipped++;
                return;
            }

            var html = badgesFor(m);
            if (!box) {
                box = document.createElement('span');
                box.className = 'ssg-pda-badges';
                box.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:3px;margin-left:4px;font-size:10px;font-weight:600;line-height:14px;vertical-align:middle;';
                link.insertAdjacentElement('afterend', box);
            }
            if (box.dataset.ssg !== html) {
                box.dataset.ssg = html;
                box.innerHTML = html;
            }
            decorated++;
        });

        return { decorated: decorated, skipped: skipped };
    }

    // Torn loads lists and tabs after the page, so re-render when the page changes
    function startObserver() {
        var pending = null;
        new MutationObserver(function () {
            if (pending) return;
            pending = setTimeout(function () { pending = null; render(); }, 300);
        }).observe(document.body, { childList: true, subtree: true });
    }

    // ─── MAIN ─────────────────────────────────────────────────────────────────
    async function fetchMembers() {
        try {
            showBanner('SSG PDA WAR v1.1.12: Loading member data…', '#2d3748');
            var result = await apiRequest('GET', '/api/torn/wars');
            log('API result:', result);
            if (result && Array.isArray(result.members) && result.members.length > 0) {
                state.members = result.members;
                dbg('Members loaded:', state.members.length);
                render();
            } else {
                lastFetchInfo = result === null ? 'null' :
                           result === undefined ? 'undefined' :
                           typeof result === 'string' ? 'string(' + result.slice(0,80) + '...)' :
                           'object(keys:' + Object.keys(result).join(',') + ', members:' + (result.members ? result.members.length : 'missing') + ')';
                showBanner('SSG PDA WAR v1.1.12: ' + lastFetchInfo, '#ff4444');
                console.log('[SSG PDA WAR] No member list in response:', result);
            }
        } catch (err) {
            lastFetchInfo = 'Fetch error — ' + (err && err.message ? err.message : err);
            showBanner('SSG PDA WAR v1.1.12: ' + lastFetchInfo, '#ff4444');
            console.error('[SSG PDA WAR] fetch error:', err);
        } finally {
            dataLoaded = true;
            render();
        }
    }

    async function init() {
        log('Script loaded:', window.location.href);
        state.pageType = detectPageType();
        log('Detected page type:', state.pageType);

        showBanner('SSG PDA WAR v1.1.12: Script loaded (' + state.pageType + ')', '#2d3748');

        if (!(await register())) return;
        startObserver();
        await fetchMembers();
        setInterval(fetchMembers, CONFIG.pollInterval);
    }

    setTimeout(init, 1000);
})();
