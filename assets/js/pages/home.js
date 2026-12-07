(function () {
  var P = PAH, host = P.$("#home-shops"); if (!host) return;
  P.api.ready().then(function () { return P.api.listShops("all"); }).then(function (list) {
    list = list.filter(function (s) { return s.is_open; });
    var picks = [], seen = {}; list.forEach(function (s) { if (!seen[s.category] && picks.length < 3) { seen[s.category] = 1; picks.push(s); } });
    list.forEach(function (s) { if (picks.length < 3 && picks.indexOf(s) < 0) picks.push(s); });
    if (!picks.length) return; host.innerHTML = picks.map(P.shopCard).join(""); P.$("#home-shops-section").hidden = false;
  }).catch(function () {});
})();
