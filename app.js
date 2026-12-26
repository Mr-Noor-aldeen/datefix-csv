(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'id,contact,signed_on,renewal,amount',
    '1,Ana Ruiz,12/03/2026,2026-03-12,1200',
    '2,Ben Carter,03/12/2026,2026-12-03,980',
    '3,Chiara Rossi,2026-02-28,45363,450',
    '4,Dana Kim,31/01/2026,2026-01-31,760',
    '5,Eli Novak,not sure,2026-04-01,',
    '6,Fatima Zahra,3 Mar 2026,03.03.2026,1330',
    '7,Gus Lindqvist,29/02/2024,2024-02-29,610'
  ].join('\n');

  var state = {
    rows: [],
    fileName: 'data.csv',
    column: 0,
    convention: 'dmy',
    output: null
  };

  function load(text, name) {
    var parsed;
    try {
      parsed = DATEFIX.parseCSV(text);
    } catch (err) {
      alert('That file could not be read as CSV.');
      return;
    }
    if (!parsed.rows.length) {
      alert('That file is empty.');
      return;
    }
    state.rows = parsed.rows;
    if (name) state.fileName = name;
    state.column = DATEFIX.guessColumn(parsed.rows);
    buildColumnPicker();
    $('options').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('options').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildColumnPicker() {
    var select = $('column');
    select.innerHTML = '';
    var head = state.rows[0];
    for (var c = 0; c < head.length; c++) {
      var option = document.createElement('option');
      option.value = String(c);
      option.textContent = (head[c] || 'column ' + (c + 1)) + (c === state.column ? ' (looks like the date column)' : '');
      select.appendChild(option);
    }
    select.value = String(state.column);
  }

  function statusLabel(result) {
    if (result.status === 'ok') return '<span class="ok">read</span>';
    if (result.status === 'ambiguous') return '<span class="amb">two readings</span>';
    if (result.status === 'empty') return '<span class="muted">empty</span>';
    return '<span class="bad">could not read</span>';
  }

  function render() {
    var values = DATEFIX.columnValues(state.rows, state.column);
    var analysis = DATEFIX.analyseColumn(values, state.convention);
    var counts = analysis.counts;

    var parts = [];
    parts.push('<span class="count">' + counts.ok + '</span> ' + (counts.ok === 1 ? 'row' : 'rows') + ' read cleanly');
    if (counts.ambiguous) parts.push('<span class="count">' + counts.ambiguous + '</span> that could be read either way, taken as ' + (state.convention === 'mdy' ? 'month first' : 'day first'));
    if (counts.failed) parts.push('<span class="count">' + counts.failed + '</span> ' + (counts.failed === 1 ? 'that is not a date' : 'that are not dates'));
    if (counts.empty) parts.push('<span class="count">' + counts.empty + '</span> empty');
    $('summary').innerHTML = parts.join('. ') + '.';

    var head = state.rows[0];
    var html = '<tr><th>' + escapeHtml(head[state.column]) + '</th><th>ISO date</th><th>What happened</th></tr>';
    var limit = Math.min(analysis.results.length, 14);
    for (var i = 0; i < limit; i++) {
      var r = analysis.results[i];
      html += '<tr>' +
        '<td class="mono">' + escapeHtml(r.value) + '</td>' +
        '<td class="mono">' + (r.iso || '') + '</td>' +
        '<td>' + statusLabel(r) + (r.note ? ' <span class="muted small">' + escapeHtml(r.note) + '</span>' : '') + '</td>' +
        '</tr>';
    }
    $('preview').innerHTML = html;

    state.output = DATEFIX.buildCSV(DATEFIX.buildOutput(state.rows, state.column, state.convention));
  }

  function save() {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-dates.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = DATEFIX.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  function readFile(file) {
    readFileText(file, function (text, encoding) {
      showEncoding(encoding);
      load(text, file.name);
    });
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
  });
  $('file').addEventListener('change', function () {
    if (this.files && this.files[0]) readFile(this.files[0]);
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-renewals.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });
  $('column').addEventListener('change', function () {
    state.column = Number(this.value);
    if (state.rows.length) render();
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name=order]'), function (radio) {
    radio.addEventListener('change', function () {
      state.convention = this.value;
      if (state.rows.length) render();
    });
  });
  $('download').addEventListener('click', save);
  $('reset').addEventListener('click', function () {
    state.rows = [];
    state.output = null;
    $('options').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
