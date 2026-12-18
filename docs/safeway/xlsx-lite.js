/* Safeway Car Rentals · lightweight XLSX writer (no dependencies)
 * Builds a real .xlsx workbook (ZIP + SpreadsheetML) from simple sheet definitions.
 * Works in the browser (window.SafewayXlsx) and Node (module.exports) for admin exports and Drive archives.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SafewayXlsx = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function utf8Bytes(text) {
    return new TextEncoder().encode(String(text == null ? '' : text));
  }

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i += 1) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function xmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetters(index) {
    var n = index + 1;
    var s = '';
    while (n > 0) {
      var rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function sanitizeSheetName(name, used) {
    var base = String(name == null ? 'Sheet' : name).replace(/[\[\]\*\?\/\\:]/g, ' ').trim().slice(0, 31) || 'Sheet';
    var candidate = base;
    var i = 2;
    while (used[candidate.toLowerCase()]) {
      var suffix = ' (' + i + ')';
      candidate = base.slice(0, 31 - suffix.length) + suffix;
      i += 1;
    }
    used[candidate.toLowerCase()] = true;
    return candidate;
  }

  function safeUrl(url) {
    var text = String(url == null ? '' : url).trim();
    return /^(https?:\/\/|mailto:|tel:)/i.test(text) ? text : '';
  }

  /* ---------- ZIP (stored entries, UTF-8 names) ---------- */
  function makeZip(files) {
    var parts = [];
    var central = [];
    var offset = 0;
    var now = new Date();
    var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | (Math.floor(now.getSeconds() / 2) & 31);
    var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    files.forEach(function (file) {
      var nameBytes = utf8Bytes(file.name);
      var dataBytes = file.data instanceof Uint8Array ? file.data : utf8Bytes(file.data);
      var crc = crc32(dataBytes);

      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, dataBytes);

      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + dataBytes.length;
    });

    var centralSize = central.reduce(function (sum, item) { return sum + item.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var total = offset + centralSize + end.length;
    var out = new Uint8Array(total);
    var pos = 0;
    parts.forEach(function (part) { out.set(part, pos); pos += part.length; });
    central.forEach(function (part) { out.set(part, pos); pos += part.length; });
    out.set(end, pos);
    return out;
  }

  /* ---------- SpreadsheetML ---------- */
  function normalizeCellValue(value) {
    if (value === null || value === undefined) return { type: 'empty' };
    if (typeof value === 'object') {
      var url = safeUrl(value.url || value.href || '');
      var text = value.text !== undefined ? value.text : (url || '');
      var explicitStyle = value.style !== undefined && value.style !== null && value.style !== '' && Number.isFinite(Number(value.style)) ? Number(value.style) : null;
      if (url) return { type: 'link', text: String(text == null ? '' : text), url: url, style: explicitStyle };
      var inner = normalizeCellValue(value.value !== undefined ? value.value : value.text);
      if (explicitStyle !== null) inner.style = explicitStyle;
      return inner;
    }
    if (typeof value === 'number' && Number.isFinite(value)) return { type: 'number', value: value };
    if (typeof value === 'boolean') return { type: 'bool', value: value };
    var s = String(value);
    if (!s.length) return { type: 'empty' };
    return { type: 'string', text: s };
  }

  function buildSheetXml(sheet, sheetIndex, relStore) {
    var rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    var moneyCols = new Set(Array.isArray(sheet.moneyCols) ? sheet.moneyCols : []);
    var colWidths = Array.isArray(sheet.colWidths) ? sheet.colWidths : [];
    var header = sheet.header !== false;
    var freezeRows = Number.isFinite(Number(sheet.freezeRows)) ? Math.max(0, Math.round(Number(sheet.freezeRows))) : (header ? 1 : 0);
    var lastCol = rows.reduce(function (max, row) { return Math.max(max, Array.isArray(row) ? row.length : 0); }, 0);
    var maxLen = Math.max(lastCol, colWidths.length, 1);
    var dimension = 'A1:' + colLetters(maxLen - 1) + Math.max(1, rows.length);
    var colsXml = '';
    if (colWidths.length) {
      colsXml = '<cols>' + colWidths.map(function (width, i) {
        var w = Math.max(6, Math.min(80, Number(width) || 16));
        return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      }).join('') + '</cols>';
    }

    var sheetData = [];
    var hyperlinkRefs = [];
    rows.forEach(function (row, rIdx) {
      var cells = Array.isArray(row) ? row : [row];
      var cellXml = [];
      var isHeaderRow = header && rIdx === 0;
      cells.forEach(function (raw, cIdx) {
        var cell = normalizeCellValue(raw);
        if (!cell || cell.type === 'empty') return;
        var ref = colLetters(cIdx) + (rIdx + 1);
        var hasExplicitStyle = cell.style !== undefined && cell.style !== null && cell.style !== '' && Number.isFinite(Number(cell.style));
        var styleId = 5;
        if (isHeaderRow) styleId = 1;
        else if (hasExplicitStyle) styleId = Number(cell.style);
        else if (cell.type === 'link') styleId = 6;
        else if (cell.type === 'number') styleId = moneyCols.has(cIdx) ? 4 : 5;
        else styleId = 5;

        if (cell.type === 'number') {
          cellXml.push('<c r="' + ref + '" s="' + styleId + '"><v>' + String(cell.value) + '</v></c>');
        } else if (cell.type === 'bool') {
          cellXml.push('<c r="' + ref + '" t="b" s="' + styleId + '"><v>' + (cell.value ? '1' : '0') + '</v></c>');
        } else if (cell.type === 'link') {
          hyperlinkRefs.push({ ref: ref, url: cell.url });
          cellXml.push('<c r="' + ref + '" t="inlineStr" s="' + styleId + '"><is><t xml:space="preserve">' + xmlEscape(cell.text || cell.url) + '</t></is></c>');
        } else {
          cellXml.push('<c r="' + ref + '" t="inlineStr" s="' + styleId + '"><is><t xml:space="preserve">' + xmlEscape(cell.text) + '</t></is></c>');
        }
      });
      if (cellXml.length) {
        var ht = isHeaderRow && header ? ' ht="28" customHeight="1"' : '';
        sheetData.push('<row r="' + (rIdx + 1) + '"' + ht + '>' + cellXml.join('') + '</row>');
      }
    });

    var hyperlinksXml = '';
    if (hyperlinkRefs.length) {
      var relSheetIndex = sheetIndex + 1;
      var rels = hyperlinkRefs.map(function (link, i) {
        return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + xmlEscape(link.url) + '" TargetMode="External"/>';
      }).join('');
      relStore.sheetRels[relSheetIndex] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>';
      hyperlinksXml = '<hyperlinks>' + hyperlinkRefs.map(function (link, i) {
        return '<hyperlink ref="' + link.ref + '" r:id="rId' + (i + 1) + '"/>';
      }).join('') + '</hyperlinks>';
    }

    var views = '<sheetViews><sheetView workbookViewId="0"' + (sheetIndex === 0 ? ' tabSelected="1"' : '') + '>';
    if (freezeRows > 0) views += '<pane ySplit="' + freezeRows + '" topLeftCell="A' + (freezeRows + 1) + '" activePane="bottomLeft" state="frozen"/>';
    views += '</sheetView></sheetViews>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="' + dimension + '"/>' + views +
      '<sheetFormatPr defaultRowHeight="18"/>' + colsXml +
      '<sheetData>' + sheetData.join('') + '</sheetData>' + hyperlinksXml +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '</worksheet>';
  }

  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>' +
    '<fonts count="5">' +
    '<font><sz val="10"/><name val="Tahoma"/><color rgb="FF12233B"/></font>' +
    '<font><b/><sz val="10"/><name val="Tahoma"/><color rgb="FFFFFFFF"/></font>' +
    '<font><b/><sz val="10"/><name val="Tahoma"/><color rgb="FF08182C"/></font>' +
    '<font><b/><sz val="13"/><name val="Tahoma"/><color rgb="FF08182C"/></font>' +
    '<font><u/><sz val="10"/><name val="Tahoma"/><color rgb="FF0B57D0"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF08182C"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF6EAD2"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF7F3EC"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFC9A15A"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD8D0C0"/></left><right style="thin"><color rgb="FFD8D0C0"/></right><top style="thin"><color rgb="FFD8D0C0"/></top><bottom style="thin"><color rgb="FFD8D0C0"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="9">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '<dxfs count="0"/>' +
    '</styleSheet>';

  function buildWorkbook(input) {
    var workbookTitle = input && input.title ? String(input.title) : 'Safeway Workbook';
    var sheetDefs = Array.isArray(input && input.sheets) ? input.sheets : (Array.isArray(input) ? input : []);
    if (!sheetDefs.length) throw new Error('Workbook ต้องมีอย่างน้อย 1 ชีต');
    var usedNames = {};
    var hyperlinkTargets = { sheetRels: {} };
    var sheets = sheetDefs.map(function (sheet, i) {
      return {
        name: sanitizeSheetName(sheet && sheet.name, usedNames),
        xml: buildSheetXml(sheet || {}, i, hyperlinkTargets),
      };
    });

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (_, i) {
        return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      }).join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    var stylesRelId = 'rId' + (sheets.length + 1);
    var workbookXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000"/></bookViews>' +
      '<sheets>' + sheets.map(function (sheet, i) {
        return '<sheet name="' + xmlEscape(sheet.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      }).join('') + '</sheets></workbook>';

    var workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (_, i) {
        return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
      }).join('') +
      '<Relationship Id="' + stylesRelId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    var coreXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xmlEscape(workbookTitle) + '</dc:title>' +
      '<dc:creator>Safeway Car Rentals Admin</dc:creator>' +
      '<cp:lastModifiedBy>Safeway Car Rentals Admin</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + nowIso + '</dcterms:modified>' +
      '</cp:coreProperties>';

    var appXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>Safeway Car Rentals Admin</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
      '<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>' + sheets.length + '</vt:i4></vt:variant></vt:vector></HeadingPairs>' +
      '<TitlesOfParts><vt:vector size="' + sheets.length + '" baseType="lpstr">' + sheets.map(function (sheet) { return '<vt:lpstr>' + xmlEscape(sheet.name) + '</vt:lpstr>'; }).join('') + '</vt:vector></TitlesOfParts>' +
      '</Properties>';

    var files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'docProps/core.xml', data: coreXml },
      { name: 'docProps/app.xml', data: appXml },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: STYLES_XML },
    ];
    sheets.forEach(function (sheet, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheet.xml });
      if (hyperlinkTargets.sheetRels[i + 1]) files.push({ name: 'xl/worksheets/_rels/sheet' + (i + 1) + '.xml.rels', data: hyperlinkTargets.sheetRels[i + 1] });
    });
    return makeZip(files);
  }

  function toBlob(bytes, type) {
    return new Blob([bytes], { type: type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function downloadWorkbook(filename, workbookInput) {
    var bytes = buildWorkbook(workbookInput);
    var blob = toBlob(bytes);
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = String(filename || 'Safeway_Master_Data.xlsx').replace(/[\\/:*?"<>|]/g, '-');
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1800);
    return { bytes: bytes.length, filename: a.download };
  }

  return {
    buildWorkbook: buildWorkbook,
    toBlob: toBlob,
    downloadWorkbook: downloadWorkbook,
    sanitizeSheetName: sanitizeSheetName,
    colLetters: colLetters,
  };
});
