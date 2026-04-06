// ==UserScript==
// @name         NodeMC nodes 扩展屏蔽
// @namespace    nodemc-nodes-blocker
// @version      0.1.0
// @description  屏蔽 map.nodemc.cc 中导致卡顿的 nodes 地图扩展
// @match        https://map.nodemc.cc/*
// @match        http://map.nodemc.cc/*
// @homepageURL  https://github.com/MC-TeamViewer/map-nodemc-plugin-blocker
// @homepage     https://github.com/MC-TeamViewer/map-nodemc-plugin-blocker
// @license      MIT
// @grant        none
// @inject-into  page
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const DEBUG = false;
  // Keep this off by default: `index-*.js` is currently the site's only main bundle.
  const BLOCK_MAIN_ASSET = false;

  const BLOCKED_UI_IDS = ['nk-loading', 'nk-ui-br', 'nk-maptypes', 'nk-territory-panel'];
  const BLOCKED_NODE_PATH_RE = /^\/nodes\/[^/?#]+\.json$/i;
  const BLOCKED_ASSET_PATH_RE = /^\/assets\/index-[A-Za-z0-9_-]+\.js$/i;
  const NK_MODE_PREFIX = 'nk-mode-';
  const BLOCK_STYLE_ID = 'nodemc-nodes-blocker-style';
  const BLOCKED_SCRIPT_MARKER = 'data-nodemc-nodes-blocked';

  const BLOCKED_NODE_PAYLOADS = Object.freeze({
    '/nodes/world.json': { territories: {}, nodes: {} },
    '/nodes/towns.json': { towns: {}, nations: {}, residents: {} },
    '/nodes/ports.json': { ports: {} },
    '/nodes/posts.json': { posts: {} },
    '/nodes/resource_icons.json': {},
    '/nodes/res_icons.json': {},
    '/nodes/cultures.json': { colors: {} },
    '/nodes/rp_war.json': { groups: {} },
    '/nodes/ideologies.json': { colors: {}, nations: {}, towns: {} }
  });

  const TIMER_SIGNATURES = [
    ['awaitBn()', 'Vi===l&&Gt'],
    ['awaitBn()', 'p.worldList?.curWorld?.name'],
    ['Rn();consth=awaitBn()', 'Gt=h']
  ];

  let cleanupScheduled = false;
  let observerStarted = false;
  let domHooksInstalled = false;

  const originalSetAttribute = Element.prototype.setAttribute;
  const originalAppendChild = Node.prototype.appendChild;
  const originalInsertBefore = Node.prototype.insertBefore;

  function debugLog(...args) {
    if (DEBUG) {
      console.log('[NodeMC nodes blocker]', ...args);
    }
  }

  function infoLog(...args) {
    console.info('[NodeMC nodes blocker]', ...args);
  }

  function toUrl(input) {
    try {
      if (input instanceof Request) {
        return new URL(input.url, location.href);
      }
      return new URL(String(input), location.href);
    } catch (_) {
      return null;
    }
  }

  function normalizeString(input) {
    return String(input ?? '').replace(/\s+/g, '');
  }

  function getNormalizedPath(url) {
    return String(url?.pathname ?? '').toLowerCase();
  }

  function isBlockedNodesRequest(input) {
    const url = toUrl(input);
    if (!url || url.origin !== location.origin) {
      return false;
    }
    return BLOCKED_NODE_PATH_RE.test(url.pathname);
  }

  function isBlockedAssetRequest(input) {
    if (!BLOCK_MAIN_ASSET) {
      return false;
    }

    const url = toUrl(input);
    if (!url || url.origin !== location.origin) {
      return false;
    }
    return BLOCKED_ASSET_PATH_RE.test(url.pathname);
  }

  function getBlockedNodePayload(url) {
    return BLOCKED_NODE_PAYLOADS[getNormalizedPath(url)] || {};
  }

  function createBlockedJsonResponse(url) {
    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'x-nodemc-nodes-blocker': '1'
    });
    if (url) {
      headers.set('x-nodemc-nodes-path', url.pathname);
    }
    return new Response(JSON.stringify(getBlockedNodePayload(url)), {
      status: 200,
      statusText: 'OK',
      headers
    });
  }

  function createBlockedScriptResponse(url) {
    const headers = new Headers({
      'content-type': 'application/javascript; charset=utf-8',
      'x-nodemc-nodes-blocker': '1'
    });
    if (url) {
      headers.set('x-nodemc-nodes-path', url.pathname);
    }
    return new Response('/* blocked by nodemc-nodes-blocker */', {
      status: 200,
      statusText: 'OK',
      headers
    });
  }

  function wrapFetch() {
    const originalFetch = globalThis.fetch;
    if (typeof originalFetch !== 'function') {
      return;
    }

    const wrappedFetch = function (input, init) {
      const url = toUrl(input);
      if (isBlockedAssetRequest(input)) {
        infoLog('blocked asset script via fetch', url ? url.href : input);
        return Promise.resolve(createBlockedScriptResponse(url));
      }
      if (isBlockedNodesRequest(input)) {
        debugLog('blocked fetch', url ? url.href : input);
        return Promise.resolve(createBlockedJsonResponse(url));
      }
      return originalFetch.apply(this, [input, init]);
    };

    globalThis.fetch = wrappedFetch;
    if (typeof window !== 'undefined') {
      window.fetch = wrappedFetch;
    }
  }

  function getTimerSource(handler) {
    if (typeof handler === 'function') {
      try {
        return Function.prototype.toString.call(handler);
      } catch (_) {
        return '';
      }
    }
    if (typeof handler === 'string') {
      return handler;
    }
    return '';
  }

  function shouldBlockTimer(handler) {
    const source = normalizeString(getTimerSource(handler));
    if (!source) {
      return false;
    }

    return TIMER_SIGNATURES.some((signature) => signature.every((token) => source.includes(token)));
  }

  function wrapTimer(name) {
    const originalTimer = globalThis[name];
    if (typeof originalTimer !== 'function') {
      return;
    }

    const wrappedTimer = function (handler, timeout, ...rest) {
      const numericTimeout = Number(timeout);
      const looksLikeNodesRetry = shouldBlockTimer(handler);
      const isRetryInterval = name !== 'setInterval' || numericTimeout === 5000 || numericTimeout === 5e3;

      if (looksLikeNodesRetry && isRetryInterval) {
        infoLog('blocked nodes retry timer', name, timeout);
        return 0;
      }
      return originalTimer.call(this, handler, timeout, ...rest);
    };

    globalThis[name] = wrappedTimer;
    if (typeof window !== 'undefined') {
      window[name] = wrappedTimer;
    }
  }

  function stripNkModeClasses(element) {
    if (!element || !element.classList) {
      return;
    }
    const toRemove = [];
    for (const className of Array.from(element.classList)) {
      if (className.startsWith(NK_MODE_PREFIX)) {
        toRemove.push(className);
      }
    }
    if (toRemove.length > 0) {
      element.classList.remove(...toRemove);
    }
  }

  function injectBlockingStyle() {
    if (document.getElementById(BLOCK_STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = BLOCK_STYLE_ID;
    style.textContent = `
      #nk-loading,
      #nk-ui-br,
      #nk-maptypes,
      #nk-territory-panel {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `;

    const parent = document.head || document.documentElement;
    if (parent) {
      parent.appendChild(style);
    }
  }

  function cleanupNodesUi() {
    for (const id of BLOCKED_UI_IDS) {
      const element = document.getElementById(id);
      if (element) {
        debugLog('removed ui node', id);
        element.remove();
      }
    }

    const modeNodes = document.querySelectorAll('[class*="nk-mode-"]');
    for (const node of modeNodes) {
      stripNkModeClasses(node);
    }
  }

  function isScriptElement(node) {
    return Boolean(node && node.nodeType === Node.ELEMENT_NODE && node.tagName === 'SCRIPT');
  }

  function markScriptBlocked(script, url) {
    if (!isScriptElement(script) || script.getAttribute(BLOCKED_SCRIPT_MARKER) === '1') {
      return true;
    }

    originalSetAttribute.call(script, BLOCKED_SCRIPT_MARKER, '1');
    if (url) {
      originalSetAttribute.call(script, 'data-nodemc-blocked-src', url.href);
    }

    try {
      script.type = 'javascript/blocked';
    } catch (_) {
      // Ignore setter failures from locked-down script elements.
    }

    try {
      if (script.hasAttribute('src')) {
        script.removeAttribute('src');
      }
    } catch (_) {
      // Ignore removal failures and still try to detach.
    }

    if (script.parentNode) {
      script.parentNode.removeChild(script);
    }

    infoLog('blocked asset script', url ? url.href : '(unknown)');
    scheduleCleanup();
    return true;
  }

  function blockMatchingScriptElement(script) {
    if (!isScriptElement(script)) {
      return false;
    }

    const src = script.getAttribute('src') || script.src;
    const url = toUrl(src);
    if (!url || !isBlockedAssetRequest(url)) {
      return false;
    }

    return markScriptBlocked(script, url);
  }

  function blockScriptsInSubtree(node) {
    let blocked = false;
    if (!node) {
      return false;
    }

    if (isScriptElement(node)) {
      blocked = blockMatchingScriptElement(node) || blocked;
    }

    if (typeof node.querySelectorAll === 'function') {
      for (const script of node.querySelectorAll('script[src]')) {
        blocked = blockMatchingScriptElement(script) || blocked;
      }
    }

    return blocked;
  }

  function scanExistingScripts() {
    if (!BLOCK_MAIN_ASSET) {
      return;
    }

    blockScriptsInSubtree(document);
  }

  function wrapDomInterception() {
    if (domHooksInstalled) {
      return;
    }
    domHooksInstalled = true;

    Element.prototype.setAttribute = function wrappedSetAttribute(name, value) {
      if (String(name).toLowerCase() === 'src' && isScriptElement(this) && isBlockedAssetRequest(value)) {
        markScriptBlocked(this, toUrl(value));
        return;
      }
      return originalSetAttribute.call(this, name, value);
    };

    if (typeof HTMLScriptElement !== 'undefined') {
      const srcDescriptor = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
      if (srcDescriptor && srcDescriptor.configurable && typeof srcDescriptor.set === 'function') {
        Object.defineProperty(HTMLScriptElement.prototype, 'src', {
          configurable: true,
          enumerable: srcDescriptor.enumerable,
          get() {
            return srcDescriptor.get ? srcDescriptor.get.call(this) : this.getAttribute('src') || '';
          },
          set(value) {
            if (isBlockedAssetRequest(value)) {
              markScriptBlocked(this, toUrl(value));
              return;
            }
            return srcDescriptor.set.call(this, value);
          }
        });
      }
    }

    Node.prototype.appendChild = function wrappedAppendChild(node) {
      if (blockScriptsInSubtree(node)) {
        return node;
      }
      return originalAppendChild.call(this, node);
    };

    Node.prototype.insertBefore = function wrappedInsertBefore(node, child) {
      if (blockScriptsInSubtree(node)) {
        return node;
      }
      return originalInsertBefore.call(this, node, child);
    };
  }

  function scheduleCleanup() {
    if (cleanupScheduled) {
      return;
    }
    cleanupScheduled = true;

    const run = () => {
      cleanupScheduled = false;
      cleanupNodesUi();
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      setTimeout(run, 0);
    }
  }

  function startObserver() {
    if (observerStarted || !document.documentElement) {
      return;
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          blockScriptsInSubtree(node);
        }
      }

      scheduleCleanup();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });

    observerStarted = true;
  }

  function install() {
    injectBlockingStyle();
    wrapFetch();
    wrapTimer('setInterval');
    wrapTimer('setTimeout');
    wrapDomInterception();

    scanExistingScripts();
    scheduleCleanup();
    startObserver();

    document.addEventListener('readystatechange', () => {
      startObserver();
      scanExistingScripts();
      scheduleCleanup();
    });
    document.addEventListener('DOMContentLoaded', () => {
      startObserver();
      scanExistingScripts();
      scheduleCleanup();
    });
    window.addEventListener('load', () => {
      startObserver();
      scanExistingScripts();
      scheduleCleanup();
    });
  }

  install();
})();
