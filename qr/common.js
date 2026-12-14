window.ScionApi = (function () {
	"use strict";

	var SUPABASE_URL = "https://gbkszuoxnmioweefbhag.supabase.co";
	var SUPABASE_KEY = "sb_publishable_2RLGjcfGtkLd_E3yaGAbRw_JHCAJ3QE";

	function request(path, options) {
		options = options || {};
		var headers = { apikey: SUPABASE_KEY, Accept: "application/json" };
		if (options.body !== undefined) headers["Content-Type"] = "application/json";
		if (options.token) headers.Authorization = "Bearer " + options.token;

		return fetch(SUPABASE_URL + path, {
			method: options.method || (options.body !== undefined ? "POST" : "GET"),
			headers: headers,
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
			cache: "no-store"
		}).then(function (response) {
			return response.text().then(function (text) {
				var data = null;
				try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
				if (!response.ok) {
					var error = new Error((data && (data.message || data.msg || data.error_description || data.error)) || ("HTTP " + response.status));
					error.status = response.status;
					error.code = data && data.code;
					throw error;
				}
				return data;
			});
		});
	}

	function rpc(name, args, token) {
		return request("/rest/v1/rpc/" + name, { body: args || {}, token: token });
	}

	function formatTime(seconds) {
		var centis = Math.floor(Math.max(Number(seconds) || 0, 0) * 100);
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

	function isToken(value) {
		return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || "");
	}

	return { request: request, rpc: rpc, formatTime: formatTime, isToken: isToken };
})();
