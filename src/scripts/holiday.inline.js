// Выбор праздника по московской дате. Файл целиком встраивается в <head> (Base.astro), поэтому без import и export.
// «?prazdnik=women» в адресе показывает оформление праздника в любой день, для проверки.
function pickHoliday(list, now, search) {
  var d = new Date(now + 3 * 3600e3); // Москва, UTC+3 круглый год
  var year = d.getUTCFullYear();
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  var key = function (x) { return two(x.getUTCMonth() + 1) + '-' + two(x.getUTCDate()); };
  var today = key(d);
  var asked = (/[?&]prazdnik=([a-z0-9]+)/.exec(search || '') || [])[1];
  for (var i = 0; i < list.length; i++) {
    var h = list[i], from = h.from, to = h.to;
    if (h.lastSunday) {
      var end = new Date(Date.UTC(year, h.lastSunday, 0)); // последний день месяца
      end.setUTCDate(end.getUTCDate() - end.getUTCDay());
      to = key(end);
      end.setUTCDate(end.getUTCDate() - h.before);
      from = key(end);
    }
    if (asked ? h.id === asked : today >= from && today <= to) {
      return { id: h.id, icon: h.icon || h.id, snow: !!h.snow, text: h.text.replace('{год}', year) };
    }
  }
  return null;
}
