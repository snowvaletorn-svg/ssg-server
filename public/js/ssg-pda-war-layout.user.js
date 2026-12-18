// ==UserScript==
// @name SSG War Layout PDA
// @namespace https://ssg-server.onrender.com
// @version 1.2.6
// @description War and faction info page member status + cooldown icons - PDA friendly
// @author SSG Team
// @license MIT
// @updateURL    https://ssg-server.onrender.com/js/ssg-pda-war-layout.user.js
// @downloadURL  https://ssg-server.onrender.com/js/ssg-pda-war-layout.user.js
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
    var updateNotice = null;
    function showBanner(text, color) {
        if (updateNotice && color !== '#ff4444') { text = updateNotice; color = '#e67e22'; }
        // Show only problems (orange/red) unless debug is on:
        // localStorage.setItem('pda_war_banner', '1')
        var isProblem = color === '#ff4444' || color === '#e67e22';
        var always = localStorage.getItem('pda_war_banner') === '1';
        if (!isProblem && !always) { hideBanner(); return; }

        if (statusBanner) {
            if (statusBanner.textContent !== text) statusBanner.textContent = text;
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
        pollInterval: 60000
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

    // True only on the Info and War tabs. Torn switches tabs without reloading,
    // so this checks the URL hash each time rather than once at startup.
    function onTargetTab() {
        if (state.pageType === 'war') return true;
        if (state.pageType !== 'info') return false;
        var h = window.location.hash.toLowerCase();
        var tab = (h.match(/tab=(\w+)/) || [])[1];
        return !tab || tab === 'info' || /war|rank/.test(h);
    }

    function clearAll() {
        document.querySelectorAll('.ssg-pda-badges, .ssg-cd-cell').forEach(function (el) { el.remove(); });
        hideBanner();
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
                var body = String(r.responseText || '');
                var hint = /^\s*<(!doctype|html)/i.test(body) ? ' (got an HTML page, probably a login redirect)' : '';
                throw new Error('HTTP ' + r.status + hint + ' from ' + url + ': ' + body.slice(0, 120));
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
            showBanner('SSG PDA WAR v1.2.0: Token cached, registered', '#2ecc71');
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
                showBanner('SSG PDA WAR v1.2.0: Registered OK', '#2ecc71');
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

    function pick(obj, keys) {
        if (!obj) return undefined;
        for (var i = 0; i < keys.length; i++) {
            if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) return obj[keys[i]];
        }
        return undefined;
    }

    function getCd(m, name) {
        var c = m.cooldowns || m.cooldown || {};
        var v = pick(c, [name, name + '_cooldown', name + 'Cooldown']);
        if (v === undefined) v = pick(m, [name + '_cooldown', name + 'Cooldown', name + 'Cd']);
        return v === undefined ? undefined : Number(v);
    }

    function getEnergy(m) {
        var v = pick(m.cooldowns, ['energy']);
        if (v === undefined) v = pick(m, ['energy']);
        if (v === undefined && m.bars) v = m.bars.energy;
        if (v && typeof v === 'object') v = pick(v, ['current', 'value', 'amount']);
        return v;
    }

    function getEnergyMax(m) {
        var e = m.energy || (m.bars && m.bars.energy);
        return e && typeof e === 'object' ? pick(e, ['maximum', 'max']) : undefined;
    }

    function energyBadge(value, max) {
        if (value === undefined || value === null) return badge('⚡ ?', '#999');
        var v = Math.round(Number(value) || 0);
        var m = Number(max) || 0;
        var label = m ? v + '/' + m : String(v);
        var pct = m ? v / m : (v >= 100 ? 1 : 0);
        var color = pct >= 0.8 ? '#4caf50' : pct >= 0.4 ? '#e67e22' : '#ff4444';
        return badge('⚡ ' + label, color);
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
        var isOwn = state.pageType === 'info' ||
            Number(m.factionId) === Number(state.factionId) ||
            !!(m.faction && m.faction.name && m.faction.name.toLowerCase() === 'ssg');
        if (!isOwn) return statusBadge(m.status || m.statusText);

        return energyBadge(getEnergy(m), getEnergyMax(m)) +
            cooldownBadge('💊', getCd(m, 'drug')) +
            cooldownBadge('🏥', getCd(m, 'medical')) +
            cooldownBadge('🍺', getCd(m, 'booster'));
    }

    // ─── RENDER ───────────────────────────────────────────────────────────────
    var observer = null;
    var VERSION = '1.2.6';
    var CELL_WIDTH = 190; // px, width of the new Cooldowns column
    var INLINE_STYLE = 'display:inline-flex;flex-wrap:wrap;gap:3px;margin-left:4px;font-size:10px;font-weight:600;line-height:14px;vertical-align:middle;';
    var CELL_INNER_STYLE = 'display:flex;flex-wrap:wrap;gap:3px;align-items:center;font-size:10px;font-weight:600;line-height:14px;';
    var COMPACT_STYLE = 'display:flex;flex-wrap:wrap;gap:3px;flex:0 0 100%;width:100%;margin-top:2px;font-size:10px;font-weight:600;line-height:14px;';

    function isCompact() { return state.pageType === 'info' || window.innerWidth < 900; }

    function removeColumn() {
        document.querySelectorAll('.ssg-cd-cell').forEach(function (el) { el.remove(); });
    }
    // A member-table row is a row whose siblings (mostly) also contain profile links.
    // The Leader / Co-leader card has only 1-2 such rows, so it's skipped.
    function findMemberRow(link) {
        var el = link.closest('li, tr, [class*="table-row"]');
        if (!el || !el.parentElement) return null;
        var sibs = el.parentElement.children;
        var n = 0;
        for (var i = 0; i < sibs.length; i++) {
            if (sibs[i].querySelector('a[href*="profiles.php"]')) n++;
        }
        return n >= 4 ? el : null;
    }

    // Removes old-style strips that were inserted between rows
    function pruneStrips() {
        if (state.pageType !== 'info') return;
        document.querySelectorAll('.ssg-pda-badges:not(.ssg-in-row)').forEach(function (s) { s.remove(); });
    }

    function memberId(m) {
        return m.xid || m.id || m.player_id || m.userId || m.user_id || m.userID;
    }

    // Copy a model cell's classes, minus anything that would hook Torn's status/sort behavior
    function cleanClasses(cls) {
        return String(cls || '').split(/\s+/).filter(function (c) {
            return c && !/status|sort|active|asc|desc/i.test(c);
        }).join(' ');
    }

    function findStatusCell(parent, allowTextMatch) {
        var kids = parent.children;
        for (var i = 0; i < kids.length; i++) {
            var k = kids[i];
            if (k.classList.contains('ssg-cd-cell')) continue;
            if (/status/i.test(String(k.className))) return k;
            if (allowTextMatch && /^\s*status\s*$/i.test(k.textContent)) return k;
        }
        return null;
    }

    function makeCell(model) {
        var c = document.createElement(model.tagName);
        c.className = (cleanClasses(model.className) + ' ssg-cd-cell').trim();
        c.style.cssText = 'flex:0 0 ' + CELL_WIDTH + 'px;width:' + CELL_WIDTH + 'px;min-width:' + CELL_WIDTH +
            'px;box-sizing:border-box;overflow:visible;';
        return c;
    }

    // Adds the "Cooldowns" header after the Status header (once per header)
    function ensureHeaders() {
        var count = 0;
        document.querySelectorAll('.table-header, [class*="table-header"]').forEach(function (header) {
            if (header.querySelector(':scope > .ssg-cd-cell')) { count++; return; }
            var statusHead = findStatusCell(header, true);
            if (!statusHead) return;
            var cell = makeCell(statusHead);
            cell.textContent = 'Cooldowns';
            statusHead.insertAdjacentElement('afterend', cell);
            count++;
        });
        return count;
    }

    function render() {
        if (!onTargetTab()) { clearAll(); return; }
        pruneStrips();

        var byId = {};
        state.members.forEach(function (m) {
            var id = memberId(m);
            if (id) byId[String(id)] = m;
        });

        var compact = isCompact();
        var useColumn = state.pageType === 'info' && !compact;
        if (compact) removeColumn(); // clears the column if one was added earlier
        var headers = useColumn ? ensureHeaders() : 0;
        var decorated = 0, noData = 0, noRow = 0, noStatus = 0;

        document.querySelectorAll('a[href*="profiles.php"]').forEach(function (link) {
            if (link.closest('#chatRoot, [class*="chat"], #ssg-pda-war-banner, .ssg-cd-cell, .ssg-pda-badges')) return;
            var match = (link.getAttribute('href') || '').match(/[?&]XID=(\d+)/i);
            if (!match) return;

            var memberRow = state.pageType === 'info' ? findMemberRow(link) : null;
            if (state.pageType === 'info' && !memberRow) return; // not in the member table

            var m = byId[match[1]];
            if (!m) { noData++; return; }
            var html = badgesFor(m);

            if (useColumn) {
                var row = memberRow;
                if (!row) { noRow++; return; }
                var cell = row.querySelector(':scope > .ssg-cd-cell');
                if (!cell) {
                    var statusCell = findStatusCell(row, false);
                    if (!statusCell) { noStatus++; return; }
                    cell = makeCell(statusCell);
                    statusCell.insertAdjacentElement('afterend', cell);
                }
                if (cell.dataset.ssg !== html) {
                    cell.dataset.ssg = html;
                    cell.innerHTML = '<div style="' + CELL_INNER_STYLE + '">' + html + '</div>';
                }
                decorated++;
            } else {
                var rowEl = (compact && state.pageType === 'info') ? memberRow : null;
                var html2 = html;
                if (rowEl) {
                    var strip = rowEl.querySelector(':scope > .ssg-in-row');
                    if (!strip) {
                        strip = document.createElement('div');
                        strip.className = 'ssg-pda-badges ssg-in-row';
                        strip.style.cssText = 'position:absolute;left:6px;right:6px;bottom:2px;display:flex;flex-wrap:wrap;' +
                            'gap:3px;font-size:10px;font-weight:600;line-height:14px;';
                        rowEl.appendChild(strip);
                    }
                    // Make room for the strip without touching the row's own column layout
                    rowEl.style.position = 'relative';
                    rowEl.style.height = 'auto';
                    rowEl.style.overflow = 'visible';
                    rowEl.style.paddingBottom = '22px';
                    rowEl.style.boxSizing = 'border-box';
                    // Always rewrite from this row's current member (fixes stale data after a sort)
                    if (strip.dataset.xid !== match[1] || strip.dataset.ssg !== html2) {
                        strip.dataset.xid = match[1];
                        strip.dataset.ssg = html2;
                        strip.innerHTML = html2;
                    }
                    decorated++;
                    return;
                }
                // War page: inline after the name
                var box = link.nextElementSibling;
                if (box && !box.classList.contains('ssg-pda-badges')) box = null;
                if (!box) {
                    box = document.createElement(compact ? 'div' : 'span');
                    box.className = 'ssg-pda-badges';
                    box.style.cssText = compact ? COMPACT_STYLE : INLINE_STYLE;
                    link.insertAdjacentElement('afterend', box);
                }
                if (box.dataset.ssg !== html) {
                    box.dataset.ssg = html;
                    box.innerHTML = html;
                }
                decorated++;
            }
        });

        log('decorated', decorated, 'noData', noData, 'noRow', noRow, 'noStatus', noStatus, 'headers', headers);

        if (decorated > 0) {
            showBanner('SSG PDA WAR v' + VERSION + ': ' + decorated + ' members decorated', '#2ecc71');
        } else if (state.members.length > 0) {
            showBanner('SSG PDA WAR v' + VERSION + ': 0 decorated. noData=' + noData + ' noRow=' + noRow +
                ' noStatus=' + noStatus + ' hdr=' + headers +
                ' keys=' + Object.keys(state.members[0]).slice(0, 8).join(','), '#e67e22');
        } else if (!dataLoaded) {
            showBanner('SSG PDA WAR v' + VERSION + ': Waiting for member data…', '#2d3748');
        } else {
            showBanner('SSG PDA WAR v' + VERSION + ': ' + (lastFetchInfo || 'No member data from server'), '#ff4444');
        }

        // Discard mutations we caused ourselves so we don't re-trigger render
        if (observer) observer.takeRecords();
    }

    function startObserver() {
        var pending = null;
        observer = new MutationObserver(function () {
            if (pending) return;
            pending = setTimeout(function () { pending = null; render(); }, 300);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    // ─── MAIN ─────────────────────────────────────────────────────────────────
    async function fetchMembers() {
        if (!onTargetTab()) return;
        try {
            showBanner('SSG PDA WAR v' + VERSION + ': Loading member data…', '#2d3748');
            var path = state.pageType === 'info' ? '/api/war/member-overview' : '/api/torn/wars';
            var result = await apiRequest('GET', path);
            log('API result from', path, result);
            if (result && Array.isArray(result.members) && result.members.length > 0) {
                state.members = result.members;
                lastFetchInfo = null;
            } else {
                if (result && result.error === 'Unauthorized') {
                    // Old/expired token: clear it so the next page load re-registers
                    save('token', ''); save('player_id', '');
                    state.token = null;
                    lastFetchInfo = 'Session expired. Reload the page to re-register.';
                } else {
                    lastFetchInfo = path + ': ' + (result && result.error
                        ? 'server says "' + result.error + '"'
                        : 'no members (keys: ' + Object.keys(result || {}).join(',') + ')');
                }
            }
        } catch (err) {
            lastFetchInfo = 'Fetch error: ' + (err && err.message ? err.message : err);
            console.error('[SSG PDA WAR] fetch error:', err);
        } finally {
            dataLoaded = true;
            render();
        }
    }

    function newer(a, b) { // true if version a is higher than b
        var x = String(a).split('.'), y = String(b).split('.');
        for (var i = 0; i < Math.max(x.length, y.length); i++) {
            var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
            if (d) return d > 0;
        }
        return false;
    }

    async function checkVersion() {
        try {
            var r = await apiRequest('GET', '/api/pda/script-version');
            if (r && r.version && newer(r.version, VERSION)) {
                updateNotice = 'SSG script update available (v' + r.version + '). Reinstall from ' +
                    CONFIG.serverUrl + '/js/ssg-pda-war-layout.user.js';
            }
        } catch (e) { /* not critical */ }
    }

    async function init() {
        log('Script loaded:', window.location.href);
        state.pageType = detectPageType();
        if (state.pageType !== 'info' && state.pageType !== 'war') return;
        log('Detected page type:', state.pageType);

        showBanner('SSG PDA WAR v1.2.0: Script loaded (' + state.pageType + ')', '#2d3748');


        if (!(await register())) return;
        checkVersion();
        startObserver();
        window.addEventListener('hashchange', function () { render(); });
        await fetchMembers();
        setInterval(fetchMembers, CONFIG.pollInterval);
    }

    setTimeout(init, 1000);
})();
