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
	var pagesEl = document.getElementById("pages");
	var videoLayer = document.getElementById("video-layer");
	var video = document.getElementById("video");
	var picker = document.getElementById("video-picker");
	var hintVideo = document.getElementById("hint-video");

	var phase = "board";
	var page = 0;
	var boardTimer = 0;
	var pageTimer = 0;
	var watchdog = 0;
	var videoIndex = 0;
	var localVideoUrl = "";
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

		var count = pageCount();
		pagesEl.innerHTML = "";
		if (count > 1) {
			for (var i = 0; i < count; i++) {
				var dot = document.createElement("i");
				if (i === page) dot.className = "is-active";
				pagesEl.appendChild(dot);
			}
		}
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
		return localVideoUrl ? [localVideoUrl] : (config.videos || []);
	}

	function sourceExists(src) {
		if (src.indexOf("blob:") === 0) return Promise.resolve(true);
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

	function playNextVideo() {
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

	function openDb() {
		return new Promise(function (resolve, reject) {
			var request = indexedDB.open("scion-display", 1);
			request.onupgradeneeded = function () { request.result.createObjectStore("files"); };
			request.onsuccess = function () { resolve(request.result); };
			request.onerror = function () { reject(request.error); };
		});
	}

	function dbRequest(mode, action) {
		return openDb().then(function (db) {
			return new Promise(function (resolve, reject) {
				var request = action(db.transaction("files", mode).objectStore("files"));
				request.onsuccess = function () { resolve(request.result); };
				request.onerror = function () { reject(request.error); };
			});
		});
	}

	function setLocalVideo(file) {
		if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
		localVideoUrl = file ? URL.createObjectURL(file) : "";
		videoIndex = 0;
		updateHint(file ? file.name : "");
	}

	function updateHint(localName) {
		hintVideo.textContent = localName
			? "Video: " + localName + " (chosen on this computer)"
			: "Video: " + ((config.videos || []).join(", ") || "none") + " from the site";
	}

	picker.addEventListener("change", function () {
		var file = picker.files && picker.files[0];
		picker.value = "";
		if (!file) return;
		setLocalVideo(file);
		dbRequest("readwrite", function (store) { return store.put(file, "video"); }).catch(function () {});
	});

	function showHint() {
		document.body.classList.add("show-hint");
		document.body.classList.remove("is-idle");
		clearTimeout(idleTimer);
		idleTimer = setTimeout(function () {
			document.body.classList.remove("show-hint");
			document.body.classList.add("is-idle");
		}, 4000);
	}

	document.addEventListener("mousemove", showHint);
	document.addEventListener("keydown", function (event) {
		var key = event.key.toLowerCase();
		if (key === "v" && event.shiftKey) {
			setLocalVideo(null);
			dbRequest("readwrite", function (store) { return store.delete("video"); }).catch(function () {});
		} else if (key === "v") {
			picker.click();
		} else if (key === "n") {
			if (phase === "video") endVideo();
			else if (phase === "board") { clearTimeout(boardTimer); playNextVideo(); }
		} else if (key === "f") {
			if (document.fullscreenElement) document.exitFullscreen();
			else document.documentElement.requestFullscreen().catch(function () {});
		} else {
			return;
		}
		showHint();
	});

	function keepAwake() {
		if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request("screen").catch(function () {});
	}

	document.addEventListener("visibilitychange", keepAwake);

	updateHint("");
	dbRequest("readonly", function (store) { return store.get("video"); })
		.then(function (file) { if (file) setLocalVideo(file); })
		.catch(function () {});

	keepAwake();
	showHint();
	showBoard();
})();
