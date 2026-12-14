(function () {
	"use strict";

	var api = window.ScionApi;
	var token = new URLSearchParams(location.search).get("c") || "";
	var form = document.getElementById("form");
	var submit = document.getElementById("submit");
	var formMessage = document.getElementById("form-message");
	var errorEl = document.getElementById("error");

	function show(id) {
		["loading", "invalid", "claim", "done", "claimed"].forEach(function (section) {
			document.getElementById(section).hidden = section !== id;
		});
	}

	function setText(id, text) {
		document.getElementById(id).textContent = text;
	}

	if (!api.isToken(token)) {
		show("invalid");
		return;
	}

	api.rpc("competition_claim_info", { p_token: token })
		.then(function (rows) {
			var run = Array.isArray(rows) ? rows[0] : null;
			if (!run) {
				show("invalid");
				return;
			}
			if (run.claimed) {
				show("claimed");
				return;
			}
			setText("run-name", run.player_name || "Anonymous");
			setText("run-time", api.formatTime(run.time_seconds));
			setText("run-deaths", String(run.deaths == null ? 0 : run.deaths));
			setText("run-rank", "#" + run.rank);
			show("claim");
		})
		.catch(function (error) {
			if (error.status) {
				show("invalid");
				return;
			}
			show("loading");
			setText("loading", "");
			errorEl.textContent = "Can't reach the leaderboard right now. Check your connection and reload this page.";
		});

	form.addEventListener("submit", function (event) {
		event.preventDefault();
		formMessage.textContent = "";

		var email = document.getElementById("email").value.trim();
		var phone = document.getElementById("phone").value.trim();
		var consent = document.getElementById("consent").checked;
		if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
			formMessage.textContent = "Please enter a valid email address.";
			return;
		}
		var digits = phone.replace(/[^0-9]/g, "").length;
		if (phone && (!/^\+?[0-9 ()./-]+$/.test(phone) || digits < 6 || digits > 15)) {
			formMessage.textContent = "Please enter a valid phone number, or leave it empty.";
			return;
		}
		if (!consent) {
			formMessage.textContent = "Please tick the box to agree, otherwise we can't store your email.";
			return;
		}

		submit.disabled = true;
		api.rpc("competition_submit_email", { p_token: token, p_email: email, p_phone: phone, p_consent: consent })
			.then(function (result) {
				if (result === "saved") show("done");
				else if (result === "already_claimed") show("claimed");
				else if (result === "invalid_link") show("invalid");
				else if (result === "invalid_email") formMessage.textContent = "Please enter a valid email address.";
				else if (result === "invalid_phone") formMessage.textContent = "Please enter a valid phone number, or leave it empty.";
				else formMessage.textContent = "Please tick the box to agree, otherwise we can't store your email.";
			})
			.catch(function () {
				formMessage.textContent = "Saving failed. Check your connection and try again.";
			})
			.then(function () {
				submit.disabled = false;
			});
	});
})();
