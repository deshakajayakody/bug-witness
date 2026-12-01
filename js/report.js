// Bug Witness: PDF report, created entirely in the browser with jsPDF and jsPDF AutoTable.
// Nothing is uploaded; the file is saved directly to the user's device.
(function (global) {
  'use strict';

  var BRAND = [31, 95, 91];
  var SOFT = [227, 239, 237];
  var INK = [29, 43, 42];
  var MUTED = [93, 107, 106];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // noSave is used only for testing: it returns the document without downloading it.
  function generate(model, charts, noSave) {
    var jsPDF = global.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth();
    var H = doc.internal.pageSize.getHeight();
    var M = 15;              // page margin
    var CW = W - 2 * M;      // content width
    var y = M;

    var now = new Date();
    var generated = now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear() + ', ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ' (time on this device)';

    function ensure(space) {
      if (y + space > H - 18) { doc.addPage(); y = M; }
    }
    function heading(text) {
      ensure(16);
      y += 4;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor.apply(doc, BRAND);
      doc.text(text, M, y);
      doc.setDrawColor.apply(doc, BRAND); doc.setLineWidth(0.3);
      doc.line(M, y + 1.6, W - M, y + 1.6);
      y += 6;
    }
    function para(text, size, color, style) {
      doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size || 9.5);
      doc.setTextColor.apply(doc, color || INK);
      var lines = doc.splitTextToSize(text, CW);
      var lh = (size || 9.5) * 0.42;
      ensure(lines.length * lh + 1);
      doc.text(lines, M, y + lh * 0.8);
      y += lines.length * lh + 1.5;
    }
    function table(head, body, opts) {
      var o = {
        startY: y, margin: { left: M, right: M, bottom: 18 },
        head: head ? [head] : undefined, body: body,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 8.8, cellPadding: 1.8, textColor: INK, lineColor: [217, 225, 223], lineWidth: 0.2, valign: 'top' },
        headStyles: { fillColor: BRAND, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [247, 249, 248] }
      };
      for (var k in opts) o[k] = opts[k];
      doc.autoTable(o);
      y = doc.lastAutoTable.finalY + 4;
    }

    // ---- Title block
    doc.setFillColor.apply(doc, BRAND);
    doc.rect(0, 0, W, 26, 'F');
    doc.setTextColor(255);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(19);
    doc.text(model.appName, M, 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text('Minimum post mortem interval (PMImin) report', M, 19);
    doc.setFontSize(8.5);
    doc.text('Version ' + model.version, W - M, 12, { align: 'right' });
    doc.text('Generated ' + generated, W - M, 19, { align: 'right' });
    y = 34;

    // ---- Result summary
    heading('Result');
    para(model.result.basis, 9.5, MUTED);
    table(null, [
      ['PMImin range', model.result.hours + '\n' + model.result.days],
      ['Colonisation window', model.result.window + '\n' + model.result.tz]
    ], {
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 10.5, cellPadding: 2.6, textColor: INK, fillColor: SOFT },
      columnStyles: { 0: { fontStyle: 'bold', textColor: BRAND, cellWidth: 48 } },
      alternateRowStyles: {}
    });

    heading('Notes');
    model.notes.forEach(function (n) { para('•  ' + n, 9.2); });

    // ---- Inputs
    heading('Inputs');
    table(null, model.inputs, {
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58 } }
    });

    // ---- All species
    heading('Results for all species');
    table(['Species', 'Stage found', 'PMImin (hours)', 'PMImin (days)', 'Colonisation window'], model.speciesRows, {
      columnStyles: { 0: { fontStyle: 'italic' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      didParseCell: function (d) {
        if (d.section === 'head') d.cell.styles.fontStyle = 'bold';
      }
    });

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
      if (c.caption) para(c.caption, 8.8, MUTED);
      ensure(h + 2);
      doc.addImage(img, 'JPEG', M + (CW - w) / 2, y, w, h);
      y += h + 4;
    });

    // ---- Parameters
    heading('Developmental parameters used');
    para('Method: ' + model.method + '. D0 is the developmental threshold in °C; K is the thermal constant in degree hours.', 9, MUTED);
    model.params.forEach(function (p) {
      ensure(30);
      doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(10); doc.setTextColor.apply(doc, INK);
      doc.text(p.species, M, y + 3.5);
      y += 5;
      para(p.detail, 8.8, MUTED);
      table(['Stage', 'D0 (°C)', 'K (degree hours)', 'Used in calculation'], p.rows, {
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } }
      });
    });

    // ---- Footer on every page
    var pages = doc.getNumberOfPages();
    for (var i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, MUTED);
      doc.text(model.appName + ' ' + model.version + '. Calculated in the browser; case details were not sent to any server.', M, H - 8);
      doc.text('Page ' + i + ' of ' + pages, W - M, H - 8, { align: 'right' });
    }

    var stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes());
    if (!noSave) doc.save('Bug_Witness_report_' + stamp + '.pdf');
    return doc;
  }

  global.BWReport = { generate: generate };
})(window);
