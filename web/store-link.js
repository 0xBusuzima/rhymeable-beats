/**
 * Play Store links that survive an in-app browser.
 *
 * Ads on Instagram and Facebook open this site inside Meta's own in-app
 * browser. A plain https://play.google.com link tapped in there loads the Play
 * *web* page inside that same sandbox, where installing usually fails — the
 * visitor reaches the store and still cannot get the app. An Android intent:
 * URL hands the tap to the Play Store app instead, escaping the browser.
 *
 * The https href stays in the markup: it is what crawlers, desktop and iOS
 * see, and it doubles as the intent's own fallback. Only Android is rewritten,
 * and only at runtime.
 */
(function () {
  var PKG = 'com.rhymeable.app';

  /**
   * iPhone visitors. Until the App Store listing is live this stays false and
   * nothing changes. scripts/ios-launch-site.py flips it on launch day; from
   * then on a store link that does not name Google Play ("Get the app", the
   * beat page buttons) sends an iPhone to the App Store instead of a Play
   * page it cannot install from. Links that say "Google Play" keep pointing
   * there, the App Store button beside them is the iPhone route.
   */
  var IOS_LIVE = true;
  var APP_STORE = 'https://apps.apple.com/app/id6821671785';

  /**
   * No campaign in the address: say which page sent the visitor to the store
   * and where that visitor came from, so installs from search and from AI
   * assistants can be told apart (AEO-4). Only the referring site's name is
   * used, never its full address, and nothing is stored.
   */
  var SOURCES = [
    [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'chatgpt'], [/(^|\.)perplexity\.ai$/, 'perplexity'],
    [/^gemini\.google\./, 'gemini'], [/^copilot\./, 'copilot'], [/(^|\.)claude\.ai$/, 'claude'],
    [/(^|\.)google\./, 'google'], [/(^|\.)bing\.com$/, 'bing'],
    [/(^|\.)(yandex\.|ya\.ru$)/, 'yandex'], [/(^|\.)duckduckgo\.com$/, 'duckduckgo']
  ];
  function pageName() {
    return location.pathname.replace(/^\/|\/$|\.html$/g, '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'home';
  }
  function siteReferrer() {
    var host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { host = ''; }
    var src = host ? 'other' : 'direct';
    if (host === location.hostname) src = 'rhymeable';
    else for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i][0].test(host)) { src = SOURCES[i][1]; break; }
    return 'utm_source=' + src + '&utm_medium=website&utm_campaign=' + pageName();
  }

  /**
   * Campaign attribution. Play Console -> Acquisition reports -> Traffic
   * sources reads this back, and without an MMP it is the only install
   * measurement we have. Built from the page's own UTM params so a single
   * campaign name is never hardcoded here.
   */
  function referrer() {
    var q = new URLSearchParams(location.search);
    // Only plain campaign tokens: a crafted link must not smuggle extra fields
    // into the Play referrer (security report R-17).
    var clean = function (v) { return (v || '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 64); };
    var src = clean(q.get('utm_source'));
    if (!src) return siteReferrer();
    var parts = ['utm_source=' + src];
    var medium = clean(q.get('utm_medium'));
    var campaign = clean(q.get('utm_campaign')) || pageName();
    if (medium) parts.push('utm_medium=' + medium);
    if (campaign) parts.push('utm_campaign=' + campaign);
    return parts.join('&');
  }

  /**
   * The App Store version of the same thing (AEO-4b). App Store Connect ->
   * Analytics -> Campaigns lists a campaign only after 5 installs and takes
   * 30 characters, so the tag is source + page language ("google_ru"), not the
   * page; GA4's store_click_appstore already says which page. pt is Apple's
   * public provider number, not a secret.
   */
  function appStoreLink(web, ref) {
    if (/[?&](pt|ct)=/.test(web)) return web;
    var q = new URLSearchParams(ref);
    var lang = (document.documentElement.lang || 'en').toLowerCase().replace(/[^a-z-]/g, '');
    var name = q.get('utm_medium') === 'website' ? lang : q.get('utm_campaign') || lang;
    var ct = (q.get('utm_source') + '_' + name).slice(0, 30);
    return web + (web.indexOf('?') === -1 ? '?' : '&') + 'pt=129598630&ct=' + encodeURIComponent(ct) + '&mt=8';
  }

  function decorate() {
    var ref = referrer();
    var apple = document.querySelectorAll('a[href*="apps.apple.com/"][href*="id6821671785"]');
    for (var j = 0; j < apple.length; j++) apple[j].href = appStoreLink(apple[j].href, ref);
    var isAndroid = /android/i.test(navigator.userAgent);
    var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var links = document.querySelectorAll('a[href*="play.google.com/store/apps/details"]');
    for (var i = 0; i < links.length; i++) {
      if (IOS_LIVE && isIOS && !/Google Play/.test(links[i].textContent)) {
        links[i].href = appStoreLink(APP_STORE, ref);
        continue;
      }
      var web = links[i].href;
      // A link that carries its own referrer (the word generator card) keeps it.
      var own = /[?&]referrer=([^&#]*)/.exec(web);
      var tag = own ? own[1] : encodeURIComponent(ref);
      if (ref && web.indexOf('referrer=') === -1) {
        web += (web.indexOf('?') === -1 ? '?' : '&') + 'referrer=' + encodeURIComponent(ref);
      }
      if (isAndroid) {
        links[i].href =
          'intent://details?id=' + PKG +
          (tag ? '&referrer=' + tag : '') +
          '#Intent;scheme=market;package=com.android.vending;' +
          'S.browser_fallback_url=' + encodeURIComponent(web) + ';end';
      } else {
        links[i].href = web;
      }
    }
  }

  /**
   * Store button counter. One GA4 event per store, so the Events report shows
   * the split without a custom dimension: store_click_play,
   * store_click_appstore, store_click_rustore. GA4 adds the page on its own
   * (page_location), which answers "which page sends people to the store".
   * Listens on the document because decorate() rewrites Play links to
   * intent:// on Android, which GA4's automatic outbound-click event misses.
   */
  function storeOf(href) {
    if (/^intent:|play\.google\.com\/store/.test(href)) return 'play';
    if (/apps\.apple\.com\//.test(href)) return 'appstore';
    if (/rustore\.ru\//.test(href)) return 'rustore';
    return '';
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || typeof window.gtag !== 'function') return;
    var store = storeOf(a.href);
    if (store) window.gtag('event', 'store_click_' + store, { transport_type: 'beacon' });
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorate);
  } else {
    decorate();
  }
})();
