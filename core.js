/* Reading a pile of differently written dates and putting them in one shape. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DATEFIX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Arabic-locale Excel writes digits as U+0660..U+0669, Persian as U+06F0..U+06F9, and uses
  // U+066B, U+066C and U+066A for the decimal point, thousands mark and percent sign.
  // Read them as the ordinary characters so a file straight out of an Arabic spreadsheet works.
  function asciiDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\u066b/g, '.')
      .replace(/\u066c/g, ',')
      .replace(/\u066a/g, '%');
  }


  var MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };

  // A date written the way Arabic actually writes one: "٢٥ كانون الأول ٢٠٢٦", "25 أيلول 2026",
  // "5 يناير 2026". Two systems are in daily use - the Levantine month names (كانون الثاني,
  // شباط, آذار, نيسان, أيار, حزيران, تموز, آب, أيلول, تشرين الأول, تشرين الثاني, كانون الأول)
  // and the transliterated ones (يناير to ديسمبر) - and a name can carry tatweel, diacritics or
  // a different spelling of the hamza, so every lookup goes through monthKey first.
  var AR_MONTHS = {
    'يناير': 1, 'كانون الثاني': 1, 'جانفي': 1,
    'فبراير': 2, 'شباط': 2, 'فيفري': 2,
    'مارس': 3, 'اذار': 3,
    'ابريل': 4, 'نيسان': 4, 'افريل': 4,
    'مايو': 5, 'ايار': 5, 'ماي': 5,
    'يونيو': 6, 'حزيران': 6, 'جوان': 6,
    'يوليو': 7, 'تموز': 7, 'جويلية': 7,
    'اغسطس': 8, 'اب': 8, 'اوت': 8,
    'سبتمبر': 9, 'ايلول': 9,
    'اكتوبر': 10, 'تشرين الاول': 10,
    'نوفمبر': 11, 'تشرين الثاني': 11,
    'ديسمبر': 12, 'كانون الاول': 12
  };

  // Folds the spelling differences that Arabic month names turn up with, so one entry serves
  // all of them: tatweel and diacritics dropped, alef and ya and ta marbuta unified.
  function monthKey(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0640\u064B-\u0652\u0670]/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function monthNumber(token) {
    var raw = String(token == null ? '' : token);
    var english = MONTHS[raw.toLowerCase()];
    if (english) return english;
    return AR_MONTHS[monthKey(raw)] || 0;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function isoDate(year, month, day) {
    if (year < 100) year += (year > 50 ? 1900 : 2000);
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    return year + '-' + pad(month) + '-' + pad(day);
  }

  // Spreadsheet programs store a date as a count of days from 30 December 1899.
  function serialToISO(serial) {
    var ms = Math.round((serial - 25569) * 86400000);
    var dt = new Date(ms);
    if (isNaN(dt.getTime())) return null;
    return dt.toISOString().slice(0, 10);
  }

  function fromUnix(seconds) {
    var dt = new Date(seconds * 1000);
    if (isNaN(dt.getTime())) return null;
    return dt.toISOString().slice(0, 10);
  }

  /**
   * convention: 'dmy' when 03/12 means 3 December, 'mdy' when it means 12 March.
   * Returns { iso, status, note } where status is ok, ambiguous, failed or empty.
   */
  function parseValue(raw, convention) {
    var s = asciiDigits(String(raw == null ? '' : raw).trim());
    convention = convention === 'mdy' ? 'mdy' : 'dmy';
    if (!s) return { iso: null, status: 'empty', note: '' };

    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
    if (m) {
      var iso = isoDate(+m[1], +m[2], +m[3]);
      return iso ? { iso: iso, status: 'ok', note: 'already ISO' }
                 : { iso: null, status: 'failed', note: 'no such date' };
    }

    if (/^\d{5}(\.\d+)?$/.test(s)) {
      var serial = parseFloat(s);
      if (serial > 20000 && serial < 80000) {
        var fromSerial = serialToISO(serial);
        if (fromSerial) return { iso: fromSerial, status: 'ok', note: 'spreadsheet serial number' };
      }
    }

    if (/^\d{10}$/.test(s) && +s > 946684800) {
      var unix = fromUnix(+s);
      if (unix) return { iso: unix, status: 'ok', note: 'unix seconds' };
    }

    if (/^\d{13}$/.test(s) && +s > 946684800000) {
      var dt = new Date(+s);
      if (!isNaN(dt.getTime())) return { iso: dt.toISOString().slice(0, 10), status: 'ok', note: 'unix milliseconds' };
    }

    var numeric = s.match(/^(\d{1,2})([\/.\-])(\d{1,2})\2(\d{2,4})$/);
    if (numeric) {
      var a = +numeric[1], b = +numeric[3], year = +numeric[4];
      var ambiguous = a <= 12 && b <= 12 && a !== b;
      var monthFirst = convention === 'mdy';
      var primary = isoDate(year, monthFirst ? a : b, monthFirst ? b : a);
      if (primary) {
        return { iso: primary, status: ambiguous ? 'ambiguous' : 'ok', note: ambiguous ? 'could be either' : '' };
      }
      var flipped = isoDate(year, monthFirst ? b : a, monthFirst ? a : b);
      if (flipped) return { iso: flipped, status: 'ok', note: 'only one reading is a real date' };
      return { iso: null, status: 'failed', note: 'no such date' };
    }

    var dayMonthYear = s.match(/^(\d{1,2})[\s.\-]+([A-Za-z\u0600-\u06FF]{2,20}(?:\s+[A-Za-z\u0600-\u06FF]{2,20})?)\.?[\s,\-]+(\d{2,4})$/);
    if (dayMonthYear) {
      var monthName = monthNumber(dayMonthYear[2]);
      if (monthName) {
        var built = isoDate(+dayMonthYear[3], monthName, +dayMonthYear[1]);
        if (built) return { iso: built, status: 'ok', note: 'month written out' };
      }
      return { iso: null, status: 'failed', note: 'no such date' };
    }

    var monthDayYear = s.match(/^([A-Za-z\u0600-\u06FF]{2,20}(?:\s+[A-Za-z\u0600-\u06FF]{2,20})?)\.?[\s.\-]+(\d{1,2})[\s,\-]+(\d{2,4})$/);
    if (monthDayYear) {
      var name = monthNumber(monthDayYear[1]);
      if (name) {
        var built2 = isoDate(+monthDayYear[3], name, +monthDayYear[2]);
        if (built2) return { iso: built2, status: 'ok', note: 'month written out' };
      }
      return { iso: null, status: 'failed', note: 'no such date' };
    }

    var yearFirst = s.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/);
    if (yearFirst) {
      var built3 = isoDate(+yearFirst[1], +yearFirst[2], +yearFirst[3]);
      if (built3) return { iso: built3, status: 'ok', note: '' };
      return { iso: null, status: 'failed', note: 'no such date' };
    }

    return { iso: null, status: 'failed', note: 'not a date shape' };
  }

  function analyseColumn(values, convention) {
    var results = [], counts = { ok: 0, ambiguous: 0, failed: 0, empty: 0 };
    for (var i = 0; i < values.length; i++) {
      var result = parseValue(values[i], convention);
      result.value = String(values[i] == null ? '' : values[i]);
      results.push(result);
      counts[result.status] = (counts[result.status] || 0) + 1;
    }
    return { results: results, counts: counts };
  }

  function columnValues(rows, index) {
    var out = [];
    for (var r = 1; r < rows.length; r++) out.push(rows[r][index] == null ? '' : rows[r][index]);
    return out;
  }

  // Which column most needs fixing: the one with the most dates written some other way.
  function guessColumn(rows) {
    if (!rows.length) return 0;
    var width = rows[0].length, best = 0, bestScore = -1;
    for (var c = 0; c < width; c++) {
      var values = columnValues(rows, c);
      var messy = 0, readable = 0;
      for (var i = 0; i < values.length; i++) {
        var result = parseValue(values[i], 'dmy');
        if (result.status === 'ok' || result.status === 'ambiguous') {
          readable++;
          if (result.note !== 'already ISO') messy++;
        }
      }
      var score = messy * 1000 + readable;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  function buildOutput(rows, index, convention) {
    var out = [];
    var header = rows[0].slice();
    header[index] = header[index] + ' (ISO)';
    header.push('datefix status');
    header.push('datefix original');
    out.push(header);
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r].slice();
      var original = row[index] == null ? '' : String(row[index]);
      var result = parseValue(original, convention);
      row[index] = result.iso || '';
      row.push(result.status === 'ambiguous' ? 'assumed ' + (convention === 'mdy' ? 'month first' : 'day first') : result.status);
      row.push(original);
      out.push(row);
    }
    return out;
  }

  function detectDelimiter(text) {
    var firstLine = String(text).split(/\r?\n/)[0] || '';
    var candidates = [',', ';', '\t', '|'];
    var best = ',', bestCount = -1;
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i], n = 0, inQuotes = false;
      for (var j = 0; j < firstLine.length; j++) {
        var ch = firstLine[j];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === c && !inQuotes) n++;
      }
      if (n > bestCount) { bestCount = n; best = c; }
    }
    return bestCount > 0 ? best : ',';
  }

  function parseCSV(text, delimiter) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    delimiter = delimiter || detectDelimiter(text);
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < text.length) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === '"') { field += ch; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return { rows: rows, delimiter: delimiter };
  }

  function buildCSV(rows, delimiter) {
    delimiter = delimiter || ',';
    var lines = [];
    for (var r = 0; r < rows.length; r++) {
      var cells = [];
      for (var c = 0; c < rows[r].length; c++) {
        var s = String(rows[r][c] == null ? '' : rows[r][c]);
        var needsQuotes = s.indexOf(delimiter) >= 0 || /["\r\n]/.test(s);
        cells.push(needsQuotes ? '"' + s.replace(/"/g, '""') + '"' : s);
      }
      lines.push(cells.join(delimiter));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseValue: parseValue,
    analyseColumn: analyseColumn,
    columnValues: columnValues,
    guessColumn: guessColumn,
    buildOutput: buildOutput,
    serialToISO: serialToISO,
    isoDate: isoDate,
    daysInMonth: daysInMonth,
    detectDelimiter: detectDelimiter,
    parseCSV: parseCSV,
    buildCSV: buildCSV,
    decodeBytes: decodeBytes
  };
});
