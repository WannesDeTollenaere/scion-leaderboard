(function () {
	"use strict";

	var config = Object.assign({
		leaderboardSeconds: 30,
		pageSeconds: 10,
		rowsPerPage: 10,
		videos: [],
		sound: true
	}, window.SCION_DISPLAY || {});

	var screen = document.getElementById("screen");
	var rowsEl = document.getElementById("rows");
	var videoLayer = document.getElementById("video-layer");
	var video = document.getElementById("video");

	var phase = "board";
	var page = 0;
	var boardTimer = 0;
	var pageTimer = 0;
	var watchdog = 0;
	var videoIndex = 0;
	var pendingFresh = [];
	var idleTimer = 0;
	var introStart = 0;

	function rowBase() {
		return Math.max(0, 1.3 - (performance.now() - introStart) / 1000);
	}

	function rows() {
		return Array.prototype.slice.call(rowsEl.children);
	}

	function pageCount() {
		return Math.max(1, Math.ceil(rows().length / config.rowsPerPage));
	}

	function animateRows(baseSeconds) {
		rowsEl.style.setProperty("--base", baseSeconds + "s");
		rowsEl.classList.remove("rows-in", "rows-out");
		void rowsEl.offsetWidth;
		rowsEl.classList.add("rows-in");
	}

	function applyPage() {
		var start = page * config.rowsPerPage;
		rows().forEach(function (li, index) {
			var visible = index >= start && index < start + config.rowsPerPage;
			li.hidden = !visible;
			li.style.setProperty("--i", visible ? index - start : 0);
		});
	}

	function showPage(newPage, animate) {
		newPage = Math.min(Math.max(newPage, 0), pageCount() - 1);
		if (!animate) {
			page = newPage;
			applyPage();
			return;
		}
		rowsEl.classList.remove("rows-in");
		rowsEl.classList.add("rows-out");
		setTimeout(function () {
			page = newPage;
			applyPage();
			animateRows(0);
		}, 380);
	}

	function nextPage() {
		if (pageCount() > 1) showPage((page + 1) % pageCount(), true);
	}

	function pageOfKey(key) {
		var list = rows();
		for (var i = 0; i < list.length; i++) {
			if (list[i].dataset.key === key) return Math.floor(i / config.rowsPerPage);
		}
		return -1;
	}

	function highlightPending() {
		if (!pendingFresh.length) return false;
		var keys = pendingFresh;
		pendingFresh = [];
		var target = pageOfKey(keys[0]);
		if (target < 0) return false;
		page = target;
		applyPage();
		rows().forEach(function (li) {
			if (keys.indexOf(li.dataset.key) >= 0) {
				li.classList.add("lb-row--new");
				setTimeout(function () { li.classList.remove("lb-row--new"); }, 10000);
			}
		});
		return true;
	}

	function startPaging() {
		clearInterval(pageTimer);
		pageTimer = setInterval(nextPage, config.pageSeconds * 1000);
	}

	function showBoard() {
		phase = "board";
		clearTimeout(boardTimer);
		page = 0;
		highlightPending();
		applyPage();
		screen.classList.remove("is-out", "is-in");
		void screen.offsetWidth;
		screen.classList.add("is-in");
		introStart = performance.now();
		animateRows(1.3);
		startPaging();
		boardTimer = setTimeout(playNextVideo, config.leaderboardSeconds * 1000);
	}

	function videoSources() {
		return config.videos || [];
	}

	function sourceExists(src) {
		return fetch(src, { method: "HEAD", cache: "no-store" })
			.then(function (response) { return response.ok; })
			.catch(function () { return false; });
	}

	function findPlayable(sources, tries) {
		if (!sources.length || tries >= sources.length) return Promise.resolve("");
		var src = sources[videoIndex % sources.length];
		videoIndex++;
		return sourceExists(src).then(function (ok) {
			return ok ? src : findPlayable(sources, tries + 1);
		});
	}

	function playInterlude() {
		if (phase !== "board") return;
		phase = "interlude";
		clearInterval(pageTimer);
		screen.classList.remove("is-in");
		screen.classList.add("is-out");
		window.SCION_INTERLUDE.play(function () {
			if (phase === "interlude") showBoard();
		});
	}

	function playNextVideo() {
		if (window.SCION_INTERLUDE) {
			playInterlude();
			return;
		}
		findPlayable(videoSources(), 0).then(function (src) {
			if (!src || phase !== "board") {
				boardTimer = setTimeout(playNextVideo, config.leaderboardSeconds * 1000);
				return;
			}
			phase = "video";
			clearInterval(pageTimer);
			screen.classList.remove("is-in");
			screen.classList.add("is-out");
			setTimeout(function () { startVideo(src); }, 800);
		});
	}

	function startVideo(src) {
		video.src = src;
		video.currentTime = 0;
		video.muted = !config.sound;
		videoLayer.classList.add("is-playing");
		var started = video.play();
		if (started && started.catch) {
			started.catch(function () {
				video.muted = true;
				video.play().catch(endVideo);
			});
		}
		armWatchdog();
	}

	function armWatchdog() {
		var lastTime = -1;
		var stuckFor = 0;
		clearInterval(watchdog);
		watchdog = setInterval(function () {
			if (video.currentTime === lastTime) {
				stuckFor += 5;
				if (stuckFor >= 15) endVideo();
			} else {
				stuckFor = 0;
				lastTime = video.currentTime;
			}
		}, 5000);
	}

	function endVideo() {
		if (phase !== "video") return;
		phase = "ending";
		clearInterval(watchdog);
		videoLayer.classList.remove("is-playing");
		setTimeout(function () {
			video.pause();
			video.removeAttribute("src");
			video.load();
			showBoard();
		}, 800);
	}

	video.addEventListener("ended", endVideo);
	video.addEventListener("error", endVideo);

	document.addEventListener("leaderboard:render", function (event) {
		var fresh = event.detail.fresh || [];
		if (fresh.length) {
			pendingFresh = pendingFresh.concat(fresh);
			if (phase === "board" && highlightPending()) {
				animateRows(rowBase());
				startPaging();
				return;
			}
		}
		if (page >= pageCount()) page = 0;
		applyPage();
		if (phase === "board") animateRows(rowBase());
	});

	function wake() {
		document.body.classList.remove("is-idle");
		clearTimeout(idleTimer);
		idleTimer = setTimeout(function () { document.body.classList.add("is-idle"); }, 4000);
	}

	document.addEventListener("mousemove", wake);
	document.addEventListener("keydown", function (event) {
		var key = event.key.toLowerCase();
		if (key === "n") {
			if (phase === "video") endVideo();
			else if (phase === "interlude") window.SCION_INTERLUDE.skip();
			else if (phase === "board") { clearTimeout(boardTimer); playNextVideo(); }
		} else if (key === "f") {
			if (document.fullscreenElement) document.exitFullscreen();
			else document.documentElement.requestFullscreen().catch(function () {});
		}
	});

	function keepAwake() {
		if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request("screen").catch(function () {});
	}

	document.addEventListener("visibilitychange", keepAwake);

	keepAwake();
	wake();
	showBoard();
})();
