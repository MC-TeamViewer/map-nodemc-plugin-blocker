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

  const BLOCK_MODE = 'safe';
  const DEBUG = false;

  const BLOCKED_UI_IDS = ['nk-ui-br', 'nk-maptypes', 'nk-territory-panel'];
  const BLOCKED_NODE_PATH_RE = /^\/nodes\/[^/?#]+\.json$/i;
  const AGGRESSIVE_TOKENS = ['nk-ui-br', 'nk-maptypes', 'world.json', 'ideologies.json'];
  const NK_MODE_PREFIX = 'nk-mode-';

  let cleanupScheduled = false;
  let observerStarted = false;

  function debugLog(...args) {
    if (DEBUG) {
      console.log('[NodeMC nodes blocker]', ...args);
    }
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

  function isBlockedNodesRequest(input) {
    const url = toUrl(input);
    if (!url || url.origin !== location.origin) {
      return false;
    }
    return BLOCKED_NODE_PATH_RE.test(url.pathname);
  }

  function createBlockedJsonResponse(url) {
    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'x-nodemc-nodes-blocker': '1'
    });
    if (url) {
      headers.set('x-nodemc-nodes-path', url.pathname);
    }
    return new Response('{}', {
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
    const source = getTimerSource(handler);
    if (!source) {
      return false;
    }

    let hitCount = 0;
    for (const token of AGGRESSIVE_TOKENS) {
      if (source.includes(token)) {
        hitCount += 1;
      }
    }
    return hitCount >= 2;
  }

  function wrapTimer(name) {
    const originalTimer = globalThis[name];
    if (typeof originalTimer !== 'function') {
      return;
    }

    const wrappedTimer = function (handler, timeout, ...rest) {
      if (shouldBlockTimer(handler)) {
        debugLog('blocked timer', name, timeout);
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

    const observer = new MutationObserver(() => {
      scheduleCleanup();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });

    observerStarted = true;
  }

  function install() {
    wrapFetch();
    if (BLOCK_MODE === 'aggressive') {
      wrapTimer('setInterval');
      wrapTimer('setTimeout');
    }

    scheduleCleanup();
    startObserver();

    document.addEventListener('readystatechange', startObserver);
    document.addEventListener('DOMContentLoaded', () => {
      startObserver();
      scheduleCleanup();
    });
    window.addEventListener('load', () => {
      startObserver();
      scheduleCleanup();
    });
  }

  install();
})();
