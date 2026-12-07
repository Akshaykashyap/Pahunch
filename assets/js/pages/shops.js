(function () {
  var P = PAH, $ = P.$, esc = P.esc;
  var cat = P.qs("cat") || "all"; if (["all", "grocery", "food", "pharmacy"].indexOf(cat) < 0) cat = "all";
  var TXT = {
    all: ["Order local", "Shops in Dharamshala", "Groceries, meals and medicines from neighbourhood shops, delivered to your door."],
    grocery: ["Grocery & Essentials", "Neighbourhood grocery stores", "Fresh produce and pantry staples from stores near you."],
    food: ["Food Delivery", "Local restaurants and caf\u00e9s", "Your favourite local flavours, brought closer."],
    pharmacy: ["Pharmacy Delivery", "Neighbourhood pharmacies", "Medicines and health essentials. Valid prescription required where applicable. Not an emergency service."]
  };
  var shops = [];
  $("#shops-eyebrow").textContent = TXT[cat][0]; $("#shops-title").textContent = TXT[cat][1]; $("#shops-lead").textContent = TXT[cat][2];
  document.title = TXT[cat][1] + " \u2014 PAHUNCH";
  P.$$("#cat-tabs a").forEach(function (a) { var on = a.getAttribute("data-cat") === cat; if (on) a.setAttribute("aria-current", "true"); a.classList.toggle("is-active", on); });

  function render() {
    var q = $("#f-search").value.trim().toLowerCase(), area = $("#f-area").value, openOnly = $("#f-open").checked, sort = $("#f-sort").value;
    var list = shops.filter(function (s) { return (!q || (s.name + " " + (s.tagline || "") + " " + s.area).toLowerCase().indexOf(q) >= 0) && (!area || s.area === area) && (!openOnly || s.is_open); });
    list.sort(function (a, b) { if (a.is_open !== b.is_open) return a.is_open ? -1 : 1; if (sort === "fee") return a.delivery_fee - b.delivery_fee; if (sort === "fast") return a.prep_minutes - b.prep_minutes; return a.name.localeCompare(b.name); });
    $("#shop-grid").innerHTML = list.map(P.shopCard).join(""); $("#shops-empty").hidden = !!list.length;
    $("#results-count").textContent = list.length + (list.length === 1 ? " shop" : " shops") + " found";
  }
  P.api.ready().then(function () { return P.api.listShops(cat); }).then(function (r) {
    shops = r; var areas = []; r.forEach(function (s) { if (areas.indexOf(s.area) < 0) areas.push(s.area); }); areas.sort();
    $("#f-area").innerHTML = '<option value="">All areas</option>' + areas.map(function (a) { return "<option>" + esc(a) + "</option>"; }).join("");
    $("#shops-loading").hidden = true; render();
  }).catch(function (e) { $("#shops-loading").hidden = true; $("#shops-error").hidden = false; $("#shops-error").textContent = e.message || "Could not load shops."; });
  ["input", "change"].forEach(function (ev) { P.$$("#filters input, #filters select").forEach(function (el) { el.addEventListener(ev, render); }); });
})();
