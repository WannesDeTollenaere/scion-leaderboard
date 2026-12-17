(function () {
	"use strict";

	var api = window.ScionApi;
	var SESSION_KEY = "scion-competition-admin";
	var REFRESH_MS = 10000;

	var loginCard = document.getElementById("login-card");
	var adminCard = document.getElementById("admin-card");
	var loginForm = document.getElementById("login-form");
	var loginButton = document.getElementById("login-button");
	var loginMessage = document.getElementById("login-message");
	var adminMessage = document.getElementById("admin-message");
	var runsEl = document.getElementById("runs");
	var summaryEl = document.getElementById("summary");
	var searchEl = document.getElementById("search");
	var whenHead = document.getElementById("when-head");
	var modal = document.getElementById("modal");

	var session = null;
	var mode = "recent";
	var runs = [];
	var claims = {};
	var refreshTimer = 0;
	var searchTimer = 0;
	var openRun = null;

	function loadSession() {
		try { session = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { session = null; }
	}

	function storeSession(data, email) {
		session = {
			access_token: data.access_token,
			refresh_token: data.refresh_token,
			expires_at: Date.now() / 1000 + (data.expires_in || 3600),
			email: email || (data.user && data.user.email) || (session && session.email) || ""
		};
		localStorage.setItem(SESSION_KEY, JSON.stringify(session));
	}

	function clearSession() {
		session = null;
		localStorage.removeItem(SESSION_KEY);
	}

	function accessToken() {
		if (!session) return Promise.reject(new Error("signed out"));
		if (session.expires_at - 60 > Date.now() / 1000) return Promise.resolve(session.access_token);
		return api.request("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: session.refresh_token } })
			.then(function (data) {
				storeSession(data);
				return session.access_token;
			})
			.catch(function (error) {
				signOut("Your session expired. Please sign in again.");
				throw error;
			});
	}

	function adminRpc(name, args) {
		return accessToken().then(function (token) { return api.rpc(name, args, token); });
	}

	function signOut(message) {
		clearTimeout(refreshTimer);
		closeModal();
		clearSession();
		adminCard.hidden = true;
		loginCard.hidden = false;
		loginMessage.textContent = message || "";
	}

	function enterAdmin() {
		adminRpc("competition_is_admin").then(function (isAdmin) {
			if (isAdmin !== true) {
				signOut("This account isn't a competition admin. Ask the project owner to add it.");
				return;
			}
			loginCard.hidden = true;
			adminCard.hidden = false;
			document.getElementById("admin-email").textContent = session.email;
			refresh();
		}).catch(function (error) {
			if (session) signOut(error.code === "PGRST202" ? "The competition isn't set up in the database yet (run supabase/competition.sql)." : "Signing in failed: " + error.message);
		});
	}

	loginForm.addEventListener("submit", function (event) {
		event.preventDefault();
		loginMessage.textContent = "";
		loginButton.disabled = true;
		var email = document.getElementById("login-email").value.trim();
		api.request("/auth/v1/token?grant_type=password", {
			body: { email: email, password: document.getElementById("login-password").value }
		}).then(function (data) {
			document.getElementById("login-password").value = "";
			storeSession(data, email);
			enterAdmin();
		}).catch(function (error) {
			loginMessage.textContent = error.status === 400 ? "Wrong email or password." : "Signing in failed: " + error.message;
		}).then(function () {
			loginButton.disabled = false;
		});
	});

	document.getElementById("logout").addEventListener("click", function () {
		var token = session && session.access_token;
		if (token) api.request("/auth/v1/logout", { body: {}, token: token }).catch(function () {});
		signOut("");
	});

	function runsQuery() {
		var query = "/rest/v1/leaderboard?select=id,player_name,time_seconds,deaths,created_at";
		var term = searchEl.value.trim().replace(/[*,()%\\]/g, "");
		if (term) query += "&player_name=ilike." + encodeURIComponent("*" + term + "*");
		query += mode === "recent" ? "&order=created_at.desc,id.desc&limit=60" : "&order=time_seconds.asc,id.asc&limit=100";
		return query;
	}

	function refresh() {
		clearTimeout(refreshTimer);
		if (!session) return;
		Promise.all([
			api.request(runsQuery()),
			adminRpc("competition_list_claims")
		]).then(function (results) {
			runs = Array.isArray(results[0]) ? results[0] : [];
			claims = {};
			(results[1] || []).forEach(function (claim) { claims[claim.leaderboard_id] = claim; });
			adminMessage.textContent = "";
			render();
			if (openRun) updateModal();
		}).catch(function (error) {
			if (session) adminMessage.textContent = "Loading failed: " + error.message;
		}).then(function () {
			if (session) refreshTimer = setTimeout(refresh, REFRESH_MS);
		});
	}

	function formatWhen(value) {
		var date = new Date(value);
		if (isNaN(date)) return "";
		var sameDay = date.toDateString() === new Date().toDateString();
		return sameDay
			? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
			: date.toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
	}

	function cell(text, className) {
		var td = document.createElement("td");
		if (className) td.className = className;
		td.textContent = text;
		return td;
	}

	function render() {
		whenHead.textContent = "When";
		var fragment = document.createDocumentFragment();
		runs.forEach(function (run, index) {
			var claim = claims[run.id];
			var tr = document.createElement("tr");
			tr.appendChild(cell(mode === "best" && !searchEl.value.trim() ? (index + 1) + "." : "", "col-rank"));
			tr.appendChild(cell(run.player_name || "Anonymous"));
			tr.appendChild(cell(api.formatTime(run.time_seconds), "col-time"));
			tr.appendChild(cell(String(run.deaths == null ? 0 : run.deaths), "col-deaths"));
			tr.appendChild(cell(formatWhen(run.created_at), "col-when"));
			var status = cell(claim ? (claim.email ? "✓ saved" : "QR made") : "—", "col-status");
			if (claim) status.classList.add(claim.email ? "status-saved" : "status-link");
			tr.appendChild(status);
			var actions = document.createElement("td");
			var button = document.createElement("button");
			button.type = "button";
			button.className = "button button--small";
			button.textContent = "QR";
			button.addEventListener("click", function () { openQr(run); });
			actions.appendChild(button);
			tr.appendChild(actions);
			fragment.appendChild(tr);
		});
		runsEl.replaceChildren(fragment);

		var claimList = Object.keys(claims).map(function (id) { return claims[id]; });
		var saved = claimList.filter(function (claim) { return claim.email; }).length;
		summaryEl.textContent = saved + " email" + (saved === 1 ? "" : "s") + " saved · " + (claimList.length - saved) + " QR code" + (claimList.length - saved === 1 ? "" : "s") + " waiting · updates every 10 s";
	}

	document.querySelectorAll(".tab").forEach(function (tab) {
		tab.addEventListener("click", function () {
			document.querySelectorAll(".tab").forEach(function (other) { other.classList.toggle("is-active", other === tab); });
			mode = tab.dataset.mode;
			refresh();
		});
	});

	searchEl.addEventListener("input", function () {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(refresh, 300);
	});

	function claimUrl(token) {
		var base = location.origin + location.pathname.replace(/admin\/(index\.html)?$/, "");
		return base + "?c=" + token;
	}

	function qrSvg(text) {
		var qr = new window.QRCode(-1, window.QRErrorCorrectLevel.M);
		qr.addData(text);
		qr.make();
		var count = qr.getModuleCount();
		var quiet = 3;
		var size = count + quiet * 2;
		var path = "";
		for (var r = 0; r < count; r++) {
			for (var c = 0; c < count; c++) {
				if (qr.isDark(r, c)) path += "M" + (c + quiet) + " " + (r + quiet) + "h1v1h-1z";
			}
		}
		return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#ffffff"/><path d="' + path + '" fill="#140909"/></svg>';
	}

	function openQr(run) {
		openRun = run;
		document.getElementById("modal-name").textContent = run.player_name || "Anonymous";
		document.getElementById("modal-run").textContent = api.formatTime(run.time_seconds) + " · " + (run.deaths || 0) + " deaths";
		document.getElementById("modal-qr").innerHTML = "";
		document.getElementById("modal-link").value = "Creating link…";
		document.getElementById("modal-claimed").hidden = true;
		modal.hidden = false;

		adminRpc("competition_create_claim", { p_leaderboard_id: run.id }).then(function (token) {
			if (openRun !== run) return;
			claims[run.id] = claims[run.id] || { leaderboard_id: run.id, token: token, email: null };
			claims[run.id].token = token;
			updateModal();
			render();
		}).catch(function (error) {
			document.getElementById("modal-link").value = "Creating the QR code failed: " + error.message;
		});
	}

	function updateModal() {
		var claim = claims[openRun.id];
		if (!claim || !claim.token) return;
		var url = claimUrl(claim.token);
		var linkEl = document.getElementById("modal-link");
		if (linkEl.value !== url) {
			linkEl.value = url;
			document.getElementById("modal-qr").innerHTML = qrSvg(url);
		}
		document.getElementById("modal-claimed").hidden = !claim.email;
		document.getElementById("modal-hint").hidden = !!claim.email;
		document.getElementById("modal-email").textContent = claim.email || "";
		document.getElementById("modal-phone").textContent = claim.phone || "—";
	}

	function closeModal() {
		openRun = null;
		modal.hidden = true;
	}

	document.getElementById("modal-close").addEventListener("click", closeModal);
	modal.addEventListener("click", function (event) { if (event.target === modal) closeModal(); });
	document.addEventListener("keydown", function (event) { if (event.key === "Escape" && !modal.hidden) closeModal(); });

	document.getElementById("modal-copy").addEventListener("click", function () {
		var linkEl = document.getElementById("modal-link");
		linkEl.select();
		if (navigator.clipboard) navigator.clipboard.writeText(linkEl.value).catch(function () {});
		else document.execCommand("copy");
	});

	document.getElementById("modal-reset").addEventListener("click", function () {
		if (!openRun) return;
		var run = openRun;
		if (!confirm("Remove the saved contact details for " + (run.player_name || "Anonymous") + "? Their QR code stops working and you can make a new one.")) return;
		adminRpc("competition_reset_claim", { p_leaderboard_id: run.id }).then(function () {
			delete claims[run.id];
			closeModal();
			refresh();
		}).catch(function (error) {
			alert("Removing failed: " + error.message);
		});
	});

	function csvField(value) {
		var text = value == null ? "" : String(value);
		if (/^[=+\-@\t\r]/.test(text) && !/^="[^"]*"$/.test(text)) text = "'" + text;
		return /[";\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
	}

	document.getElementById("export").addEventListener("click", function () {
		adminRpc("competition_list_claims").then(function (list) {
			var rows = [["Name", "Time", "Seconds", "Deaths", "Email", "Phone", "Saved at"]];
			(list || []).filter(function (claim) { return claim.email; }).forEach(function (claim) {
				rows.push([claim.player_name || "Anonymous", api.formatTime(claim.time_seconds), claim.time_seconds, claim.deaths, claim.email, claim.phone ? '="' + claim.phone + '"' : "", claim.claimed_at]);
			});
			var csv = "﻿" + rows.map(function (row) { return row.map(csvField).join(";"); }).join("\r\n");
			var link = document.createElement("a");
			link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
			link.download = "scion-competition-contacts.csv";
			link.click();
			setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
		}).catch(function (error) {
			alert("Export failed: " + error.message);
		});
	});

	function setupInstall() {
		var installed = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
		if (installed) return;

		var box = document.getElementById("install");
		var button = document.getElementById("install-button");
		var deferred = null;

		window.addEventListener("beforeinstallprompt", function (event) {
			event.preventDefault();
			deferred = event;
			box.hidden = false;
			button.hidden = false;
		});

		button.addEventListener("click", function () {
			if (!deferred) return;
			deferred.prompt();
			deferred.userChoice.then(function () {
				deferred = null;
				box.hidden = true;
			});
		});

		window.addEventListener("appinstalled", function () { box.hidden = true; });

		var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
		if (isIos) {
			box.hidden = false;
			document.getElementById("install-ios").hidden = false;
		}
	}

	setupInstall();
	loadSession();
	if (session) enterAdmin();
})();
