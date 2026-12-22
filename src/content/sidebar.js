// ===== SIDEBAR MODULE =====

let sidebarObserver = null;
let secondaryObserver = null;
let sidebarHideRetryTimers = [];
const GUIDE_HIDE_ATTR = 'data-lockedin-guide';
const GUIDE_HOME_SELECTORS = [
	'ytd-guide-entry-renderer a[href="/"]',
	'ytd-guide-entry-renderer a[href="/home"]',
	'ytd-guide-entry-renderer a[title="Home"]',
	'ytd-guide-entry-renderer #endpoint[title="Home"]',
	'ytd-mini-guide-entry-renderer a[href="/"]',
	'ytd-mini-guide-entry-renderer a[href="/home"]',
	'ytd-mini-guide-entry-renderer a[title="Home"]',
	'ytd-mini-guide-entry-renderer #endpoint[title="Home"]'
];
const GUIDE_SHORTS_SELECTORS = [
	'ytd-guide-entry-renderer a[href^="/shorts"]',
	'ytd-guide-entry-renderer a[title="Shorts"]',
	'ytd-guide-entry-renderer #endpoint[title="Shorts"]',
	'ytd-mini-guide-entry-renderer a[href^="/shorts"]',
	'ytd-mini-guide-entry-renderer a[title="Shorts"]',
	'ytd-mini-guide-entry-renderer #endpoint[title="Shorts"]'
];

const guideObserver = new MutationObserver(() => {
	if (latestSyncedSettings.extensionEnabled === false) return;
	updateGuideVisibility();
	applyGuideCleanSettings();
	// YouTube (re)stamps collapsible-section contents asynchronously around
	// drawer toggles and navigations, sometimes after the mutation batch that
	// triggered this callback; re-check shortly after mutations settle.
	scheduleGuideHideRetries();
});

function applyInstantShortsCssFromCache() {
	setInstantHiding(
		latestSyncedSettings.hideShortsHomepage,
		latestSyncedSettings.hideShortsSearch,
		latestSyncedSettings.hideShortsGlobally
	);
}

function applyInstantRecsCssFromCache() {
	setInstantRecsHiding(
		latestSyncedSettings.hideRecommended,
		latestSyncedSettings.hideSidebar,
		latestSyncedSettings.hideEndCards
	);
}

function applyRedirectStateFromCache() {
	const shouldRedirect =
		latestSyncedSettings.hideFeed && latestSyncedSettings.redirectToSubs;
	redirectToSubscriptions(shouldRedirect);
}

function ensureSidebarObserver(active) {
	if (!active) {
		if (sidebarObserver) {
			sidebarObserver.disconnect();
			sidebarObserver = null;
		}
		if (secondaryObserver) {
			secondaryObserver.disconnect();
			secondaryObserver = null;
		}
		sidebarHideRetryTimers.forEach(clearTimeout);
		sidebarHideRetryTimers = [];
		return;
	}

	if (sidebarObserver) return;

	const sidebarCallback = debounce(() => {
		if (latestSyncedSettings.extensionEnabled === false) return;
		if (latestSyncedSettings.hideSidebar) {
			hideAll(true);
		} else if (latestSyncedSettings.hideRecommended) {
			hideRecommendedVideos(true);
			hideSidebarShorts(latestSyncedSettings.hideSidebarShorts);
		}
		ensureTranscriptPanelVisible();
	}, 80);

	sidebarObserver = new MutationObserver(sidebarCallback);
	sidebarObserver.observe(document.body, { childList: true, subtree: true });
	sidebarCallback();

	const attachSecondaryObserver = () => {
		const secondary = document.querySelector('#secondary');
		if (!secondary) return false;
		const secondaryCallback = debounce(() => {
			if (latestSyncedSettings.extensionEnabled === false) return;
			if (latestSyncedSettings.hideSidebar) {
				hideAll(true);
			} else if (latestSyncedSettings.hideRecommended) {
				hideRecommendedVideos(true);
				hideSidebarShorts(latestSyncedSettings.hideSidebarShorts);
			}
			ensureTranscriptPanelVisible();
		}, 50);
		secondaryObserver = new MutationObserver(secondaryCallback);
		secondaryObserver.observe(secondary, { childList: true, subtree: true });
		secondaryCallback();
		return true;
	};

	if (!attachSecondaryObserver()) {
		setTimeout(attachSecondaryObserver, 300);
		setTimeout(attachSecondaryObserver, 900);
	}
}

function scheduleSidebarHideRetries(settings) {
	sidebarHideRetryTimers.forEach(clearTimeout);
	sidebarHideRetryTimers = [];
	if (settings.hideSidebar || settings.hideRecommended) {
		const actions = () => {
			if (settings.hideSidebar) {
				hideAll(true);
			} else if (settings.hideRecommended) {
				hideRecommendedVideos(true);
				hideSidebarShorts(settings.hideSidebarShorts);
			}
			ensureTranscriptPanelVisible();
		};
		[250, 800, 1800, 3200].forEach((ms) => {
			sidebarHideRetryTimers.push(setTimeout(actions, ms));
		});
	}
}

function toggleGuideSelectors(selectors, marker, shouldHide) {
	if (!selectors || selectors.length === 0) return;
	const combinedSelector = selectors.join(',');
	document.querySelectorAll(combinedSelector).forEach((link) => {
		const container = link.closest('ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer');
		if (!container) return;
		if (shouldHide) {
			container.style.display = 'none';
			container.setAttribute('hidden', '');
			container.setAttribute(GUIDE_HIDE_ATTR, marker);
		} else if (container.getAttribute(GUIDE_HIDE_ATTR) === marker) {
			container.style.display = '';
			container.removeAttribute('hidden');
			container.removeAttribute(GUIDE_HIDE_ATTR);
		}
	});
}

function updateGuideVisibility() {
	const enabled = latestSyncedSettings.extensionEnabled !== false;
	const hideHomeTab = enabled && (
		latestSyncedSettings.hideFeed ||
		latestSyncedSettings.redirectToSubs
	);
	const hideShortsTab = enabled && (
		latestSyncedSettings.hideShortsHomepage ||
		latestSyncedSettings.hideShortsGlobally ||
		latestSyncedSettings.hideShortsSearch ||
		latestSyncedSettings.redirectShorts
	);
	setRootFlag('data-lockedin-hide-home', hideHomeTab);
	setRootFlag('data-lockedin-hide-shorts-tab', hideShortsTab);
	toggleGuideSelectors(GUIDE_HOME_SELECTORS, 'home', hideHomeTab);
	toggleGuideSelectors(GUIDE_SHORTS_SELECTORS, 'shorts', hideShortsTab);
}

function observeGuideContainers() {
	document.querySelectorAll('ytd-guide-renderer, ytd-mini-guide-renderer, ytd-guide-section-renderer, ytd-guide-collapsible-section-entry-renderer').forEach((container) => {
		guideObserver.observe(container, { childList: true, subtree: true });
	});
	scheduleGuideHideRetries();
}

function applyGuideCleanSettings() {
	// If cleanSidebar is on, hide all three; otherwise use individual settings
	if (latestSyncedSettings.cleanSidebar) {
		hideExplore(true);
		hideMoreFromYT(true);
		hideSubscriptions(true);
	} else {
		hideExplore(latestSyncedSettings.hideExplore);
		hideMoreFromYT(latestSyncedSettings.hideMoreFromYT);
		hideSubscriptions(latestSyncedSettings.hideSubscriptions);
	}
}

let guideHideRetryTimers = [];
let guideSweepInterval = null;
function ensureGuideSweepInterval() {
	if (guideSweepInterval !== null) return;
	// Backstop for guide subtrees YouTube reattaches without an observable
	// mutation (stale hide markers can resurrect seconds after a restore).
	guideSweepInterval = setInterval(() => {
		if (latestSyncedSettings.extensionEnabled === false) return;
		if (!document.querySelector('ytd-guide-renderer')) return;
		applyGuideCleanSettings();
	}, 5000);
}

function scheduleGuideHideRetries() {
	ensureGuideSweepInterval();
	// Always sweep, even with every toggle off: YouTube re-stamps guide
	// entries asynchronously and can resurrect stale hide markers after a
	// restore; the sweep re-derives visibility from current settings
	// (restoring when off) until the guide settles. Pending sweeps are not
	// reset by later mutation batches, otherwise continuous guide activity
	// could starve the long-delay sweeps indefinitely.
	if (guideHideRetryTimers.length > 0) return;
	[300, 900, 2000, 3500, 5500, 10000, 15000].forEach((ms) => {
		let timerId;
		timerId = setTimeout(() => {
			guideHideRetryTimers = guideHideRetryTimers.filter((id) => id !== timerId);
			if (latestSyncedSettings.extensionEnabled === false) return;
			applyGuideCleanSettings();
		}, ms);
		guideHideRetryTimers.push(timerId);
	});
}

// ===== CLEAN SIDEBAR (entry-level hiding) =====
// YouTube merged its guide sections, so a single ytd-guide-section-renderer can
// now contain Home/You entries alongside Subscriptions/Explore/More entries.
// Hiding whole sections therefore wipes the whole sidebar (hideSubscriptions)
// or, guarded by "is this the You section?", does nothing at all
// (hideExplore/hideMoreFromYT). Hide individual entries by href/title instead,
// and only hide a section or section title when every entry under it is hidden.

const GUIDE_EXPLORE_HREFS = [
	'/feed/explore', '/feed/trending', '/feed/storefront',
	'/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ',
	'/channel/UCq-Fj5jknLsUf-MWSy4_brA',
	'/channel/UClgRkhTL3_hImCAmdLfDE4g',
	'/channel/UCiGm_E4ZwYSHV3bcW1pnSeQ',
	// Current guides have no standalone Explore section; its remaining
	// trending-style entries live inside the More group.
	'/gaming',
	'/channel/UC4R8DWoMoI7CAwX8_LjQHig', // Live
	'/podcasts',
	'/playables',
	'/channel_memberships'
];
const GUIDE_EXPLORE_CHANNEL_HREFS = GUIDE_EXPLORE_HREFS.filter((href) => href.startsWith('/channel/'));
// YouTube-owned channels outside the Subscriptions group (Explore/More entries
// with channel-shaped hrefs); Hide Subscriptions must not touch them.
const GUIDE_NON_SUBSCRIPTION_CHANNEL_HREFS = [
	...GUIDE_EXPLORE_CHANNEL_HREFS,
	'/channel/UC4R8DWoMoI7CAwX8_LjQHig' // Live
];
const GUIDE_MORE_HREFS = [
	'/premium', 'studio.youtube.com', 'music.youtube.com', 'youtubekids.com',
	'/gaming', '/fashion', '/shopping', '/podcasts', '/news'
];
// Entries these three toggles must never hide (Home, Shorts, the You section).
const GUIDE_PROTECTED_HREFS = [
	'/home', '/shorts', '/feed/you', '/feed/history', '/feed/library',
	'/feed/playlists', '/feed/downloads', '/account', '/paid_memberships',
	'/playlist?list=WL', '/playlist?list=LL'
];
const GUIDE_EXPLORE_TITLES = [
	'explore', 'erkunden', 'entdecken', 'explorer', 'explorar', 'esplora', '탐색', '探索', '探索', 'ανακάλυψε', 'explorar', 'explorar',
	'explorar', 'अन्वेषण', 'استكشاف', 'अनुसंधान करें', '탐험', 'разное', 'обзор', 'descobrir', 'explorar', 'exploare', 'explorar',
	'felfedezés', 'utforsk', 'utforska', 'opdag', 'utforska', 'utforsking'
];
const GUIDE_MORE_TITLES = [
	'more', 'more from youtube', 'mehr von youtube', 'plus de youtube', 'más de youtube', 'altro da youtube', 'mais do youtube', 'plus de youtube',
	' المزيد من youtube', 'youtube’dan daha fazla', 'youtube에서 더보기', '來自 youtube', '更多內容來自 youtube', 'youtube からのおすすめ',
	'youtubeから', 'więcej z youtube', 'עוד מיוטיוב', 'עוד מ- youtube', 'עוד מ-youtube', 'больше от youtube', 'більше від youtube'
];
const GUIDE_MORE_ENTRY_TITLES = [
	'youtube premium', 'youtube studio', 'youtube music', 'youtube kids'
];
const GUIDE_SUBSCRIPTION_TITLES = [
	'subscriptions', 'abonnements', 'abonnement', 'suscripciones', 'assinaturas', 'inscrições',
	'iscrizioni', 'abonnementen', 'подписки', 'الاشتراكات', 'सदस्यताएँ', '登録チャンネル', '구독', '订阅'
];

function getGuideEntries() {
	return Array.from(document.querySelectorAll('ytd-guide-entry-renderer, ytd-guide-collapsible-entry-renderer'));
}

function getGuideEntryHref(entry) {
	const link = entry.querySelector('a[href]');
	return link ? (link.getAttribute('href') || '') : '';
}

function getGuideEntryText(entry) {
	const label = entry.querySelector('#endpoint');
	return (label ? label.textContent : entry.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isChannelGuideHref(href) {
	return href.startsWith('/@') || href.startsWith('/channel/') || href.startsWith('/c/');
}

function isProtectedGuideEntry(entry) {
	const href = getGuideEntryHref(entry);
	if (href === '/' || href === '/home') return true;
	// Live Shorts/Home entries may have no href, only a text label.
	const text = getGuideEntryText(entry);
	if (text === 'home' || text === 'shorts') return true;
	return GUIDE_PROTECTED_HREFS.some((protectedHref) => href === protectedHref || href.startsWith(`${protectedHref}?`));
}

function normalizeGuideText(text) {
	return (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// "Show more/less" rows toggle a group's collapsed entries; they are not nav
// entries and must not block the all-entries-hidden group checks.
function isGuideShowMoreToggle(entry) {
	const text = getGuideEntryText(entry);
	return text === 'show more' || text === 'show less';
}

function getGuideSubscriptionsGroupState() {
	const hasCollapsibleGroup = Array.from(document.querySelectorAll('ytd-guide-collapsible-section-entry-renderer'))
		.some((container) => GUIDE_SUBSCRIPTION_TITLES.includes(normalizeGuideText(container.querySelector('#header')?.textContent)));
	const hasTitledSection = Array.from(document.querySelectorAll('ytd-guide-section-renderer'))
		.some((section) => GUIDE_SUBSCRIPTION_TITLES.includes(normalizeGuideText(section.querySelector('#guide-section-title')?.textContent)));
	return hasCollapsibleGroup || hasTitledSection;
}

function isInGuideSubscriptionsGroup(entry) {
	const container = entry.closest('ytd-guide-collapsible-section-entry-renderer');
	if (container && GUIDE_SUBSCRIPTION_TITLES.includes(normalizeGuideText(container.querySelector('#header')?.textContent))) {
		return true;
	}
	const section = entry.closest('ytd-guide-section-renderer');
	return !!section && GUIDE_SUBSCRIPTION_TITLES.includes(normalizeGuideText(section.querySelector('#guide-section-title')?.textContent));
}

// An element can be hidden by more than one toggle, so markers are a
// space-separated set; it is only unhidden when its last marker is removed.
function addGuideHideMarker(element, marker) {
	if (!element) return;
	const markers = (element.getAttribute('data-lockedin-hidden') || '').split(/\s+/).filter(Boolean);
	if (!markers.includes(marker)) markers.push(marker);
	element.setAttribute('data-lockedin-hidden', markers.join(' '));
	element.style.display = 'none';
	element.setAttribute('hidden', '');
}

function removeGuideHideMarker(element, marker) {
	const markers = (element.getAttribute('data-lockedin-hidden') || '').split(/\s+/).filter((m) => m && m !== marker);
	if (markers.length > 0) {
		element.setAttribute('data-lockedin-hidden', markers.join(' '));
		return;
	}
	element.removeAttribute('data-lockedin-hidden');
	element.style.display = '';
	element.removeAttribute('hidden');
}

function restoreGuideMarkers(marker) {
	document.querySelectorAll(`[data-lockedin-hidden~="${marker}"]`).forEach((el) => removeGuideHideMarker(el, marker));
}

// Entries grouped under each #guide-section-title, in document order. Works for
// the old one-section-per-group markup and for merged subsections alike.
function getGuideTitleGroups() {
	const root = document.querySelector('ytd-guide-renderer') || document;
	const groups = [];
	let current = null;
	root.querySelectorAll('#guide-section-title, ytd-guide-entry-renderer, ytd-guide-collapsible-entry-renderer').forEach((node) => {
		if (node.id === 'guide-section-title') {
			if (current) groups.push(current);
			current = {
				titleEl: node,
				titleText: (node.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(),
				entries: [],
				collapsibles: []
			};
		} else if (current) {
			if (node.tagName.toLowerCase() === 'ytd-guide-collapsible-entry-renderer') {
				current.collapsibles.push(node);
			} else {
				current.entries.push(node);
			}
		}
	});
	if (current) groups.push(current);
	return groups;
}

function hideGuideEntriesInTitledGroups(titles, marker, predicate) {
	getGuideTitleGroups().forEach((group) => {
		if (!titles.includes(group.titleText)) return;
		// Blind (predicate-less) hiding is only for pure single-purpose
		// sections; never apply it to a mixed group holding protected entries.
		if (!predicate && group.entries.some((entry) => isProtectedGuideEntry(entry))) return;
		group.entries.forEach((entry) => {
			if (!isProtectedGuideEntry(entry) && (!predicate || predicate(entry))) {
				addGuideHideMarker(entry, marker);
			}
		});
	});
	// Merged guides group entries under collapsible section headers
	// (ytd-guide-collapsible-section-entry-renderer with a #header label)
	// instead of #guide-section-title headings. These groups are impure (e.g.
	// the "More" group also contains Explore/extra entries), so only hide
	// entries matching the caller's predicate here, never the whole group.
	if (!predicate) return;
	document.querySelectorAll('ytd-guide-collapsible-section-entry-renderer').forEach((container) => {
		const headerText = (container.querySelector('#header')?.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
		if (!titles.includes(headerText)) return;
		container.querySelectorAll('ytd-guide-entry-renderer').forEach((entry) => {
			if (!isProtectedGuideEntry(entry) && predicate(entry)) {
				addGuideHideMarker(entry, marker);
			}
		});
	});
}

// Hide a section title (and its "Show more" collapsible) only when every entry
// in its group is hidden, so no orphaned header is left behind.
function cleanupOrphanedGuideHeaders(sectionMarker) {
	restoreGuideMarkers(sectionMarker);
	getGuideTitleGroups().forEach((group) => {
		const groupEntries = group.entries.filter((entry) => !isGuideShowMoreToggle(entry));
		if (groupEntries.length === 0) return;
		// Never hide a mixed group's header: during YouTube's staggered
		// stamping a group may momentarily contain only targeted entries.
		if (groupEntries.some((entry) => isProtectedGuideEntry(entry))) return;
		if (!groupEntries.every((entry) => entry.hasAttribute('data-lockedin-hidden'))) return;
		addGuideHideMarker(group.titleEl, sectionMarker);
		group.collapsibles.forEach((collapsible) => addGuideHideMarker(collapsible, sectionMarker));
	});
}

// Hide a whole section only when every entry in it is hidden. A merged section
// containing visible entries (e.g. Home/You) is never hidden as a whole.
// Collapsible section groups (You/Subscriptions/More in merged guides) are
// container elements too, so the same all-entries-hidden rule applies to them;
// this also removes their header row and "Show more" collapsibles.
function cleanupFullyHiddenGuideSections(sectionMarker) {
	const sectionElements = document.querySelectorAll('ytd-guide-section-renderer');
	if (sectionElements.length === 1) {
		// Strip any section markers a transient mid-stamp state may have set
		// (e.g. when a second section element briefly existed during a swap).
		['subscriptions-section', 'explore-section', 'more-from-yt', 'more-from-yt-spacer'].forEach((m) => {
			removeGuideHideMarker(sectionElements[0], m);
		});
	}
	const containers = [
		// A guide with a single section element is the merged layout: that
		// section wraps every group (including Home/You), so it must never be
		// hidden as a whole, even mid-stamp before its groups appear.
		...(sectionElements.length === 1 ? [] : [...sectionElements]),
		...document.querySelectorAll('ytd-guide-collapsible-section-entry-renderer')
	];
	containers.forEach((container) => {
		// "Show more/less" toggles are not nav entries; hiding the container hides them too.
		const entries = Array.from(container.querySelectorAll('ytd-guide-entry-renderer'))
			.filter((entry) => !isGuideShowMoreToggle(entry));
		if (entries.length === 0) return;
		const hasProtectedEntry = entries.some((entry) => isProtectedGuideEntry(entry));
		const allEntriesHidden = entries.every((entry) => entry.hasAttribute('data-lockedin-hidden'));
		// Self-heal: YouTube stamps guide contents asynchronously, so a
		// container hidden during a partial stamp may later gain entries
		// that should stay visible (or protected entries may appear).
		const markers = (container.getAttribute('data-lockedin-hidden') || '').split(/\s+/).filter(Boolean);
		if (markers.includes(sectionMarker) && (hasProtectedEntry || !allEntriesHidden)) {
			removeGuideHideMarker(container, sectionMarker);
		}
		// Never hide the merged mega-section: a ytd-guide-section-renderer
		// wrapping collapsible section groups also holds Home/You entries,
		// which may simply not be stamped yet when this check runs.
		const isMergedSection = container.tagName.toLowerCase() === 'ytd-guide-section-renderer'
			&& container.querySelector('ytd-guide-collapsible-section-entry-renderer');
		if (isMergedSection || hasProtectedEntry || !allEntriesHidden) return;
		addGuideHideMarker(container, sectionMarker);
		const next = container.nextElementSibling;
		if (next && next.tagName.toLowerCase() === 'ytd-guide-collapsible-entry-renderer') {
			addGuideHideMarker(next, sectionMarker);
		}
	});
}

function hideSubscriptions(shouldHide) {
	if (!shouldHide) {
		restoreGuideMarkers('subscription');
		restoreGuideMarkers('subscriptions-section');
		return;
	}

	// Re-derive from scratch on every run: YouTube rebinds entry nodes during
	// guide updates, so a node marked under a previous binding (href/container)
	// must not keep the marker once it represents a different entry.
	restoreGuideMarkers('subscription');
	// Hide channel entries from the Subscriptions group when one is present
	// (collapsible-section container or titled section); only fall back to
	// document-wide channel hiding for unknown layouts, excluding YouTube's
	// own Explore/More channels (Music/Gaming/News/Sports/Live).
	const scopedToSubscriptionsGroup = getGuideSubscriptionsGroupState();
	getGuideEntries().forEach((entry) => {
		const href = getGuideEntryHref(entry);
		const isNonSubscriptionChannel = GUIDE_NON_SUBSCRIPTION_CHANNEL_HREFS.some((channelHref) => href.startsWith(channelHref));
		const shouldHideChannel = isChannelGuideHref(href) && !isNonSubscriptionChannel
			&& (!scopedToSubscriptionsGroup || isInGuideSubscriptionsGroup(entry));
		if (href.startsWith('/feed/subscriptions') || shouldHideChannel) {
			addGuideHideMarker(entry, 'subscription');
		}
	});
	hideGuideEntriesInTitledGroups(GUIDE_SUBSCRIPTION_TITLES, 'subscription', (entry) => {
		const href = getGuideEntryHref(entry);
		return isChannelGuideHref(href) && !GUIDE_NON_SUBSCRIPTION_CHANNEL_HREFS.some((channelHref) => href.startsWith(channelHref));
	});
	cleanupOrphanedGuideHeaders('subscriptions-section');
	cleanupFullyHiddenGuideSections('subscriptions-section');
}

function hideExplore(shouldHide) {
	if (!shouldHide) {
		restoreGuideMarkers('explore-entry');
		restoreGuideMarkers('explore-section');
		return;
	}

	// Re-derive from scratch (see hideSubscriptions) so stale bindings clear.
	restoreGuideMarkers('explore-entry');
	getGuideEntries().forEach((entry) => {
		if (isProtectedGuideEntry(entry)) return;
		const href = getGuideEntryHref(entry);
		if (GUIDE_EXPLORE_HREFS.some((exploreHref) => href.startsWith(exploreHref)) || GUIDE_EXPLORE_TITLES.includes(getGuideEntryText(entry))) {
			addGuideHideMarker(entry, 'explore-entry');
		}
	});
	hideGuideEntriesInTitledGroups(GUIDE_EXPLORE_TITLES, 'explore-entry', (entry) => GUIDE_EXPLORE_HREFS.some((exploreHref) => getGuideEntryHref(entry).startsWith(exploreHref)));
	cleanupOrphanedGuideHeaders('explore-section');
	cleanupFullyHiddenGuideSections('explore-section');
}

function hideMoreFromYT(shouldHide) {
	if (!shouldHide) {
		restoreGuideMarkers('more-from-yt-entry');
		restoreGuideMarkers('more-from-yt');
		restoreGuideMarkers('more-from-yt-spacer');
		return;
	}

	// Re-derive from scratch (see hideSubscriptions) so stale bindings clear.
	// Entries use their own marker so section-level cleanup restores (which
	// use 'more-from-yt') cannot wipe freshly marked entries.
	restoreGuideMarkers('more-from-yt-entry');
	getGuideEntries().forEach((entry) => {
		if (isProtectedGuideEntry(entry)) return;
		const href = getGuideEntryHref(entry);
		const text = getGuideEntryText(entry);
		if (GUIDE_MORE_HREFS.some((moreHref) => href.includes(moreHref)) || GUIDE_MORE_TITLES.includes(text) || GUIDE_MORE_ENTRY_TITLES.includes(text)) {
			addGuideHideMarker(entry, 'more-from-yt-entry');
		}
	});
	hideGuideEntriesInTitledGroups(GUIDE_MORE_TITLES, 'more-from-yt-entry', (entry) => GUIDE_MORE_HREFS.some((moreHref) => getGuideEntryHref(entry).includes(moreHref)));
	// The merged "More" collapsible section is the More from YouTube section:
	// hide every entry inside it, not only the href-listed ones, so the whole
	// group (header included, via container cleanup) is removed.
	document.querySelectorAll('ytd-guide-collapsible-section-entry-renderer').forEach((container) => {
		if (!GUIDE_MORE_TITLES.includes(normalizeGuideText(container.querySelector('#header')?.textContent))) return;
		container.querySelectorAll('ytd-guide-entry-renderer').forEach((entry) => {
			if (!isProtectedGuideEntry(entry)) addGuideHideMarker(entry, 'more-from-yt-entry');
		});
	});
	cleanupOrphanedGuideHeaders('more-from-yt');
	cleanupFullyHiddenGuideSections('more-from-yt');
}
