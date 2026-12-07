// Bug Witness: PDF report, created entirely in the browser with jsPDF and jsPDF AutoTable.
// Nothing is uploaded; the file is saved directly to the user's device.
// Text is set in Times; scientific names are printed in italics.
(function (global) {
  'use strict';

  var FONT = 'times';
  var BRAND = [31, 95, 91];
  var SOFT = [227, 239, 237];
  var INK = [29, 43, 42];
  var MUTED = [93, 107, 106];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // The device's offset from UTC, for example "UTC+05:30".
  function utcOffset(d) {
    var mins = -d.getTimezoneOffset();
    var sign = mins >= 0 ? '+' : '-'; // minus sign for places west of Greenwich (the PDF font has no separate minus)
    mins = Math.abs(mins);
    return 'UTC' + sign + pad(Math.floor(mins / 60)) + ':' + pad(mins % 60);
  }

  // Combine a base style (normal or bold) with italics.
  function styleOf(base, italic) {
    if (!italic) return base;
    return base === 'bold' ? 'bolditalic' : 'italic';
  }

  // noSave is used only for testing: it returns the document without downloading it.
  function generate(model, charts, noSave) {
    var jsPDF = global.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth();
    var H = doc.internal.pageSize.getHeight();
    var M = 15;              // page margin
    var CW = W - 2 * M;      // content width
    var K = doc.internal.scaleFactor;
    var y = M;

    var now = new Date();
    var generated = now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear() + ', ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ' (' + utcOffset(now) + ')';

    function ensure(space) {
      if (y + space > H - 18) { doc.addPage(); y = M; }
    }
    function heading(text) {
      ensure(16);
      y += 4;
      doc.setFont(FONT, 'bold'); doc.setFontSize(13.5); doc.setTextColor.apply(doc, BRAND);
      doc.text(text, M, y);
      doc.setDrawColor.apply(doc, BRAND); doc.setLineWidth(0.3);
      doc.line(M, y + 1.6, W - M, y + 1.6);
      y += 6;
    }

    // Split text parts ({ t: text, i: italic }) into lines that fit maxW at the current font size.
    function wrapRich(parts, maxW, base) {
      var tokens = [];
      parts.forEach(function (p) {
        p.t.split(/(\s+)/).forEach(function (w) { if (w) tokens.push({ t: w, i: !!p.i }); });
      });
      var lines = [[]], width = 0;
      tokens.forEach(function (tok) {
        var space = /^\s+$/.test(tok.t);
        var line = lines[lines.length - 1];
        if (space && !line.length) return;
        doc.setFont(FONT, styleOf(base, tok.i));
        var w = doc.getTextWidth(tok.t);
        if (!space && line.length && width + w > maxW) { lines.push([]); line = lines[lines.length - 1]; width = 0; }
        line.push(tok); width += w;
      });
      return lines;
    }
    function drawRichLine(line, x, baseline, base) {
      line.forEach(function (tok) {
        doc.setFont(FONT, styleOf(base, tok.i));
        doc.text(tok.t, x, baseline);
        x += doc.getTextWidth(tok.t);
      });
    }

    // A paragraph: plain text, or a list of parts in which species names are italic.
    function para(text, size, color, style) {
      size = size || 10.5;
      var parts = typeof text === 'string' ? [{ t: text }] : text;
      var base = style || 'normal';
      doc.setFontSize(size);
      doc.setTextColor.apply(doc, color || INK);
      var lines = wrapRich(parts, CW, base);
      var lh = size * 0.42;
      ensure(lines.length * lh + 1);
      lines.forEach(function (line, n) { drawRichLine(line, M, y + lh * 0.8 + n * lh, base); });
      y += lines.length * lh + 1.5;
    }

    // Table cells can carry text parts for italic names: { body row index: [ [parts], [parts] ] }.
    function table(head, body, opts, richCells) {
      var o = {
        startY: y, margin: { left: M, right: M, bottom: 18 },
        head: head ? [head] : undefined, body: body,
        theme: 'grid',
        styles: { font: FONT, fontSize: 10, cellPadding: 1.8, textColor: INK, lineColor: [217, 225, 223], lineWidth: 0.2, valign: 'top' },
        headStyles: { fillColor: BRAND, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [247, 249, 248] }
      };
      for (var k in opts) o[k] = opts[k];
      if (richCells) {
        // Let AutoTable size the cell from the plain text, then draw the text again with italics.
        o.willDrawCell = function (d) {
          if (d.section === 'body' && d.column.index === 1 && richCells[d.row.index]) d.cell.text = [];
        };
        o.didDrawCell = function (d) {
          var rich = d.section === 'body' && d.column.index === 1 && richCells[d.row.index];
          if (!rich) return;
          var fs = d.cell.styles.fontSize;
          var lh = fs / K * 1.15;
          var x = d.cell.x + d.cell.padding('left');
          var top = d.cell.y + d.cell.padding('top') + fs / K * 0.85;
          doc.setFontSize(fs); doc.setTextColor.apply(doc, INK);
          rich.forEach(function (line, n) { drawRichLine(line, x, top + n * lh, 'normal'); });
        };
      }
      doc.autoTable(o);
      y = doc.lastAutoTable.finalY + 4;
    }

    // ---- Title block
    doc.setFillColor.apply(doc, BRAND);
    doc.rect(0, 0, W, 26, 'F');
    doc.setTextColor(255);
    doc.setFont(FONT, 'bold'); doc.setFontSize(21);
    doc.text(model.appName, M, 12);
    doc.setFont(FONT, 'normal'); doc.setFontSize(11);
    doc.text('Minimum post mortem interval (PMImin) report', M, 19);
    doc.setFontSize(9.5);
    doc.text('Version ' + model.version, W - M, 12, { align: 'right' });
    doc.text('Generated ' + generated, W - M, 19, { align: 'right' });
    y = 34;

    // ---- Result summary
    heading('Result');
    para(model.result.basis, 10.5, MUTED);
    table(null, [
      ['PMImin range', model.result.hours + '\n' + model.result.days],
      ['Colonisation window', model.result.window + '\n' + model.result.tz]
    ], {
      theme: 'plain',
      styles: { font: FONT, fontSize: 11.5, cellPadding: 2.6, textColor: INK, fillColor: SOFT },
      columnStyles: { 0: { fontStyle: 'bold', textColor: BRAND, cellWidth: 48 } },
      alternateRowStyles: {}
    });

    heading('Notes');
    model.notes.forEach(function (n) { para('•  ' + n, 10.2); });

    // ---- Inputs (the species row has italic names)
    heading('Inputs');
    var inputRich = {};
    var inputBody = model.inputs.map(function (row, n) {
      if (row[2]) inputRich[n] = row[2];
      return [row[0], row[1]];
    });
    table(null, inputBody, {
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58 } }
    }, inputRich);

    // ---- All species (names in italics; the species used for the main result in bold)
    heading('Results for all species');
    table(['Species', 'Stage found', 'PMImin (hours)', 'PMImin (days)', 'Colonisation window'], model.speciesRows, {
      columnStyles: { 0: { fontStyle: 'italic' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      didParseCell: function (d) {
        if (d.section === 'head') d.cell.styles.fontStyle = 'bold';
        if (d.section === 'body' && d.row.index === model.basisRow) {
          d.cell.styles.fontStyle = d.column.index === 0 ? 'bolditalic' : 'bold';
        }
      }
    });
    if (model.basisRow >= 0) para('The species used for the main result is shown in bold.', 9.5, MUTED);

    // ---- Temperature sources
    heading('Temperature source per period');
    table(['From', 'To', 'Hours', 'Source'], model.sources, {
      columnStyles: { 2: { halign: 'right', cellWidth: 16 } }
    });

    // ---- Charts
    charts.forEach(function (c) {
      if (!c.canvas.width || !c.canvas.height) return;
      // Copy the chart onto a white background; JPEG is handled reliably by jsPDF.
      var tmp = document.createElement('canvas');
      tmp.width = c.canvas.width; tmp.height = c.canvas.height;
      var ctx = tmp.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, tmp.width, tmp.height);
      ctx.drawImage(c.canvas, 0, 0);
      var img = tmp.toDataURL('image/jpeg', 0.95);
      var aspect = c.canvas.height / c.canvas.width;
      var w = CW, h = w * aspect;
      if (h > 95) { h = 95; w = h / aspect; }
      heading(c.title);
      if (c.caption) para(c.caption, 9.8, MUTED);
      ensure(h + 2);
      doc.addImage(img, 'JPEG', M + (CW - w) / 2, y, w, h);
      y += h + 4;
    });

    // ---- Parameters
    heading('Developmental parameters used');
    para('D0 is the developmental threshold in °C; K is the thermal constant in degree hours. ' + model.paramSource, 10, MUTED);
    model.params.forEach(function (p) {
      ensure(30);
      doc.setFont(FONT, 'bolditalic'); doc.setFontSize(11); doc.setTextColor.apply(doc, INK);
      doc.text(p.species, M, y + 3.5);
      y += 5;
      para(p.detail, 9.8, MUTED);
      table(['Stage', 'D0 (°C)', 'K (degree hours)', 'Used in calculation'], p.rows, {
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } }
      });
    });

    // ---- Footer on every page
    var pages = doc.getNumberOfPages();
    for (var i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont(FONT, 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, MUTED);
      doc.text(model.appName + ' ' + model.version, M, H - 8);
      doc.text('Page ' + i + ' of ' + pages, W - M, H - 8, { align: 'right' });
    }

    var stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes());
    if (!noSave) doc.save('Bug_Witness_report_' + stamp + '.pdf');
    return doc;
  }

  global.BWReport = { generate: generate };
})(window);
