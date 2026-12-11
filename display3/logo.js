(function () {
	"use strict";

	var config = window.SCION_DISPLAY || {};
	var layer = document.getElementById("logo-layer");
	var taglineEl = document.getElementById("logo-tagline");
	var canvas = document.getElementById("logo-embers");
	var context = canvas.getContext("2d");
	var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

	var timers = [];
	var onDone = null;
	var running = false;
	var taglineIndex = 0;
	var embers = [];
	var emberFrame = 0;
	var lastFrame = 0;
	var spawnUntil = 0;

	function later(fn, ms) {
		timers.push(setTimeout(fn, ms));
	}

	function clearTimers() {
		timers.forEach(clearTimeout);
		timers = [];
	}

	function taglines() {
		var list = config.taglines || (config.tagline ? [config.tagline] : []);
		return list.filter(function (text) { return text && String(text).trim(); });
	}

	function setTagline() {
		var list = taglines();
		var text = list.length ? String(list[taglineIndex++ % list.length]) : "";
		taglineEl.textContent = "";
		taglineEl.hidden = !text;
		Array.from(text).forEach(function (char, index) {
			var span = document.createElement("span");
			span.textContent = char;
			span.style.setProperty("--i", index);
			taglineEl.appendChild(span);
		});
	}

	function resizeCanvas() {
		var ratio = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(canvas.clientWidth * ratio);
		canvas.height = Math.round(canvas.clientHeight * ratio);
	}

	function spawnEmber(anywhere) {
		var h = canvas.height;
		var unit = h / 1080;
		embers.push({
			x: Math.random() * canvas.width,
			y: anywhere ? Math.random() * h : h + 20 * unit,
			vy: -(25 + Math.random() * 70) * unit,
			vx: (Math.random() - 0.3) * 18 * unit,
			size: (1.2 + Math.random() * 2.8) * unit,
			phase: Math.random() * Math.PI * 2,
			sway: (6 + Math.random() * 14) * unit,
			hue: 8 + Math.random() * 28,
			life: 0,
			maxLife: 4 + Math.random() * 5
		});
	}

	function drawEmbers(now) {
		var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0);
		lastFrame = now;
		context.clearRect(0, 0, canvas.width, canvas.height);
		context.globalCompositeOperation = "lighter";

		if (now < spawnUntil && embers.length < 110 && Math.random() < 0.6) spawnEmber(false);

		embers = embers.filter(function (e) {
			e.life += dt;
			e.y += e.vy * dt;
			e.x += (e.vx + Math.sin(e.life * 1.7 + e.phase) * e.sway) * dt;
			if (e.life > e.maxLife || e.y < -20) return false;
			var fade = Math.min(1, e.life / 0.8, (e.maxLife - e.life) / 1.5);
			var flicker = 0.75 + 0.25 * Math.sin(e.life * 11 + e.phase);
			var alpha = Math.max(0, fade * flicker);
			context.fillStyle = "hsla(" + e.hue + ", 95%, 55%, " + (alpha * 0.18) + ")";
			context.beginPath();
			context.arc(e.x, e.y, e.size * 4, 0, Math.PI * 2);
			context.fill();
			context.fillStyle = "hsla(" + (e.hue + 15) + ", 100%, 72%, " + alpha + ")";
			context.beginPath();
			context.arc(e.x, e.y, e.size, 0, Math.PI * 2);
			context.fill();
			return true;
		});

		if (embers.length || now < spawnUntil) emberFrame = requestAnimationFrame(drawEmbers);
		else emberFrame = 0;
	}

	function startEmbers(seconds) {
		if (reducedMotion.matches) return;
		resizeCanvas();
		embers = [];
		for (var i = 0; i < 40; i++) spawnEmber(true);
		spawnUntil = performance.now() + seconds * 1000;
		lastFrame = performance.now();
		cancelAnimationFrame(emberFrame);
		emberFrame = requestAnimationFrame(drawEmbers);
	}

	function stopEmbers() {
		cancelAnimationFrame(emberFrame);
		emberFrame = 0;
		embers = [];
		context.clearRect(0, 0, canvas.width, canvas.height);
	}

	function play(done) {
		clearTimers();
		onDone = done;
		running = true;
		var seconds = Math.max(6, Number(config.logoSeconds) || 10);
		setTagline();
		layer.style.setProperty("--logo-total", seconds + 1 + "s");
		layer.classList.remove("is-on", "is-leaving");
		void layer.offsetWidth;
		layer.classList.add("is-visible", "is-on");
		startEmbers(seconds - 1);
		later(leave, seconds * 1000 - 1500);
	}

	function leave() {
		if (!running || layer.classList.contains("is-leaving")) return;
		clearTimers();
		spawnUntil = 0;
		layer.classList.add("is-leaving");
		later(finish, 900);
	}

	function finish() {
		running = false;
		layer.classList.remove("is-visible");
		var callback = onDone;
		onDone = null;
		if (callback) callback();
		later(function () {
			layer.classList.remove("is-on", "is-leaving");
			stopEmbers();
		}, 1000);
	}

	window.addEventListener("resize", function () {
		if (emberFrame) resizeCanvas();
	});

	window.SCION_INTERLUDE = {
		play: play,
		skip: leave
	};
})();
