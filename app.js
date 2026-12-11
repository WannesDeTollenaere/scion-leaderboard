(function () {
	"use strict";

	var SUPABASE_URL = "https://gbkszuoxnmioweefbhag.supabase.co";
	var SUPABASE_KEY = "sb_publishable_2RLGjcfGtkLd_E3yaGAbRw_JHCAJ3QE";
	var MAX_ENTRIES = 100;
	var REFRESH_MS = 5000;
	var TIMEOUT_MS = 4000;
	var HIGHLIGHT_MS = 8000;

	var rowsEl = document.getElementById("rows");
	var emptyEl = document.getElementById("empty");
	var statusEl = document.getElementById("status");
	var liveEl = document.querySelector(".lb-live");
	var sbarEl = document.getElementById("sbar");
	var thumbEl = document.getElementById("sbar-thumb");

	var isDisplay = document.body.classList.contains("display");
	var knownKeys = null;
	var lastSignature = "";
	var timer = 0;
	var inFlight = false;

	function formatTime(seconds) {
		var centis = Math.floor(Math.max(seconds || 0, 0) * 100);
		var total = Math.floor(centis / 100);
		var hours = Math.floor(total / 3600);
		var minutes = Math.floor(total / 60) % 60;
		var secs = total % 60;
		var hundredths = centis % 100;
		var pad = function (n) { return (n < 10 ? "0" : "") + n; };
		return hours > 0
			? hours + ":" + pad(minutes) + ":" + pad(secs) + "." + pad(hundredths)
			: minutes + ":" + pad(secs) + "." + pad(hundredths);
	}

	function entryKey(entry) {
		return (entry.player_name || "") + "|" + entry.time_seconds + "|" + entry.deaths;
	}

	function cell(className, text) {
		var div = document.createElement("div");
		div.className = className;
		div.textContent = text;
		return div;
	}

	function render(entries) {
		var signature = JSON.stringify(entries);
		if (signature === lastSignature) return;
		lastSignature = signature;

		var seen = {};
		var fresh = [];
		var freshKeys = [];
		var fragment = document.createDocumentFragment();
		entries.forEach(function (entry, index) {
			var key = entryKey(entry);
			seen[key] = true;
			var li = document.createElement("li");
			li.className = "lb-row";
			li.dataset.key = key;
			li.appendChild(cell("lb-rank", (index + 1) + "."));
			li.appendChild(cell("lb-name", entry.player_name ? entry.player_name : "Anonymous"));
			li.appendChild(cell("lb-time", formatTime(Number(entry.time_seconds))));
			li.appendChild(cell("lb-deaths", String(entry.deaths == null ? 0 : entry.deaths)));
			if (knownKeys && !knownKeys[key]) {
				li.classList.add("lb-row--new");
				fresh.push(li);
				freshKeys.push(key);
			}
			fragment.appendChild(li);
		});

		var scrollTop = rowsEl.scrollTop;
		rowsEl.replaceChildren(fragment);
		rowsEl.scrollTop = scrollTop;
		emptyEl.hidden = entries.length > 0;
		knownKeys = seen;

		if (fresh.length && !isDisplay) {
			fresh[0].scrollIntoView({ block: "nearest", behavior: "smooth" });
			setTimeout(function () {
				fresh.forEach(function (li) { li.classList.remove("lb-row--new"); });
			}, HIGHLIGHT_MS);
		}
		updateScrollbar();
		document.dispatchEvent(new CustomEvent("leaderboard:render", { detail: { count: entries.length, fresh: freshKeys } }));
	}

	function updateScrollbar() {
		if (!sbarEl || !thumbEl) return;
		var max = rowsEl.scrollHeight - rowsEl.clientHeight;
		sbarEl.hidden = max <= 1;
		if (max <= 1) return;
		var travel = rowsEl.clientHeight - thumbEl.offsetHeight;
		thumbEl.style.transform = "translateY(" + (travel * rowsEl.scrollTop / max) + "px)";
	}

	function setStatus(text, isError) {
		if (statusEl) {
			statusEl.textContent = text;
			statusEl.classList.toggle("is-error", !!isError);
		}
		if (liveEl) liveEl.classList.toggle("is-offline", !!isError);
	}

	function fetchLeaderboard() {
		if (inFlight) return Promise.resolve();
		inFlight = true;
		var controller = "AbortController" in window ? new AbortController() : null;
		var abortTimer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : 0;
		var url = SUPABASE_URL + "/rest/v1/leaderboard?select=player_name,time_seconds,deaths&order=time_seconds.asc,id.asc&limit=" + MAX_ENTRIES;

		return fetch(url, {
			headers: { apikey: SUPABASE_KEY, Accept: "application/json" },
			cache: "no-store",
			signal: controller ? controller.signal : undefined
		})
			.then(function (response) {
				if (!response.ok) throw new Error("HTTP " + response.status);
				return response.json();
			})
			.then(function (entries) {
				render(Array.isArray(entries) ? entries : []);
				setStatus("Updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), false);
			})
			.catch(function () {
				setStatus("Can't reach the leaderboard right now. Retrying…", true);
			})
			.then(function () {
				clearTimeout(abortTimer);
				inFlight = false;
			});
	}

	function schedule() {
		clearTimeout(timer);
		if (document.hidden) return;
		timer = setTimeout(function () {
			fetchLeaderboard().then(schedule);
		}, REFRESH_MS);
	}

	function pageUrl() {
		var meta = document.querySelector('meta[name="site-url"]');
		var configured = meta && meta.content.trim();
		if (configured) return configured;
		return location.origin + location.pathname.replace(/index\.html$/, "").replace(/display\/?$/, "");
	}

	function renderQr() {
		var host = document.getElementById("qr");
		if (!host || !window.QRCode) return;
		var qr = new window.QRCode(-1, window.QRErrorCorrectLevel.M);
		qr.addData(pageUrl());
		qr.make();
		var count = qr.getModuleCount();
		var quiet = 2;
		var size = count + quiet * 2;
		var path = "";
		for (var r = 0; r < count; r++) {
			for (var c = 0; c < count; c++) {
				if (qr.isDark(r, c)) path += "M" + (c + quiet) + " " + (r + quiet) + "h1v1h-1z";
			}
		}
		host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#f2e6df"/><path d="' + path + '" fill="#1c1515"/></svg>';
	}

	rowsEl.addEventListener("scroll", updateScrollbar, { passive: true });
	window.addEventListener("resize", updateScrollbar);
	document.addEventListener("visibilitychange", function () {
		if (document.hidden) {
			clearTimeout(timer);
		} else {
			fetchLeaderboard().then(schedule);
		}
	});

	renderQr();
	fetchLeaderboard().then(schedule);
})();
