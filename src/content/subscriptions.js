// ===== SUBSCRIPTIONS MODULE =====

const MOST_RELEVANT_SECTION_TITLES = [
	'most relevant', 'más relevantes', 'mais relevantes', 'les plus pertinents',
	'am relevantesten', 'relevanteste', 'meest relevante', 'più rilevanti',
	'सबसे प्रासंगिक', 'الأكثر صلة', 'наиболее релевантные', '最も関連性の高い',
	'가장 관련성 높은', '最相关'
];

function hideMostRelevantSubscriptions(shouldHide) {
	const hiddenAttr = 'subscriptions-most-relevant';

	if (!shouldHide) {
		document.querySelectorAll(`[data-lockedin-hidden="${hiddenAttr}"]`).forEach((el) => {
			el.style.display = '';
			el.removeAttribute('data-lockedin-hidden');
		});
		return;
	}

	if (!window.location.pathname.startsWith('/feed/subscriptions')) {
		return;
	}

	const normalizeSectionTitle = (text) => (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
	const getSectionTitle = (section) => normalizeSectionTitle(
		(section.querySelector('#rich-shelf-header #title, #rich-shelf-header-container #title, #title, #rich-shelf-header, #rich-shelf-header-container')?.textContent || '')
	);
	const isShortsSection = (section) => {
		const shelf = section.querySelector('ytd-rich-shelf-renderer');
		if (shelf && shelf.hasAttribute('is-shorts')) return true;
		return section.querySelectorAll('a[href^="/shorts/"]').length > 0;
	};
	// Structural fallback for locales whose shelf title is not in the list
	// above. YouTube's shelf items no longer carry is-shelf-item/[lockup]
	// attributes (they are yt-lockup-view-model now), so accept any items.
	const hasMostRelevantShelfStructure = (section) => {
		const shelf = section.querySelector('ytd-rich-shelf-renderer[has-expansion-button][restrict-contents-overflow]');
		const hasShelfHeader = !!section.querySelector('#rich-shelf-header, #rich-shelf-header-container');
		const hasNavButtons = !!section.querySelector('#previous-button, #next-button');
		const hasShelfItems = !!section.querySelector('ytd-rich-item-renderer[is-shelf-item], ytd-rich-item-renderer[lockup], yt-lockup-view-model, ytd-rich-item-renderer');
		const hasShowMoreButton = !!section.querySelector('.expand-collapse-button, .button-container ytd-button-renderer');
		return !!(shelf && hasShelfHeader && hasNavButtons && hasShelfItems && hasShowMoreButton);
	};

	const titleMatches = [];
	const structuralMatches = [];
	document.querySelectorAll('ytd-rich-section-renderer').forEach((section) => {
		if (section.hasAttribute('data-lockedin-hidden')) {
			titleMatches.push(section);
			return;
		}
		if (isShortsSection(section)) return;
		const titleText = getSectionTitle(section);
		if (MOST_RELEVANT_SECTION_TITLES.includes(titleText)) {
			titleMatches.push(section);
		} else if (titleText && hasMostRelevantShelfStructure(section)) {
			structuralMatches.push(section);
		}
	});

	// Prefer an explicit title match; only fall back to structure when no
	// section carries the "Most relevant" title (e.g. unlisted locale).
	const targets = titleMatches.length > 0 ? titleMatches : structuralMatches;
	targets.forEach((section) => {
		if (!section.hasAttribute('data-lockedin-hidden')) {
			section.style.display = 'none';
			section.setAttribute('data-lockedin-hidden', hiddenAttr);
		}
	});
}

function hideSubscriptionsLiveStreams(shouldHide) {
	const hiddenAttr = 'subscriptions-live-streams';

	if (!shouldHide) {
		document.querySelectorAll(`[data-lockedin-hidden="${hiddenAttr}"]`).forEach((el) => {
			el.style.display = '';
			el.removeAttribute('data-lockedin-hidden');
		});
		return;
	}

	if (!window.location.pathname.startsWith('/feed/subscriptions')) {
		return;
	}

	// Helper to hide a lockup's closest rich-item wrapper
	function hideItem(el) {
		const wrapper = el.closest('ytd-rich-item-renderer') || el.closest('ytd-grid-video-renderer');
		const target = wrapper || el;
		if (!target.hasAttribute('data-lockedin-hidden')) {
			target.style.display = 'none';
			target.setAttribute('data-lockedin-hidden', hiddenAttr);
		}
	}

	// --- LIVE streams ---
	// New layout: badge-shape inside yt-lockup-view-model uses class ytBadgeShapeThumbnailLive
	document.querySelectorAll('badge-shape.ytBadgeShapeThumbnailLive').forEach((badge) => {
		hideItem(badge);
	});

	// Old layout fallback: ytd-thumbnail-overlay-time-status-renderer with overlay-style="LIVE"
	document.querySelectorAll('ytd-thumbnail-overlay-time-status-renderer[overlay-style="LIVE"]').forEach((badge) => {
		hideItem(badge);
	});

	// --- Upcoming / Scheduled streams ---
	// Upcoming badges use ytBadgeShapeThumbnailDefault (same as regular videos) so check text content
	document.querySelectorAll('badge-shape.ytBadgeShapeThumbnailDefault').forEach((badge) => {
		const text = badge.querySelector('.ytBadgeShapeText')?.textContent?.trim() || '';
		if (text === 'Upcoming' || text === 'Premieres' || /^Premieres/i.test(text)) {
			hideItem(badge);
		}
	});

	// Old layout fallback: overlay-style="UPCOMING"
	document.querySelectorAll('ytd-thumbnail-overlay-time-status-renderer[overlay-style="UPCOMING"]').forEach((badge) => {
		hideItem(badge);
	});
}
