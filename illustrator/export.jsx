// Exports artboards to icons/<folder>/<name>.svg. Run with MattsIcons.ai open: File > Scripts > Other Script.
(function () {
  var doc = app.activeDocument;
  var root = File($.fileName).parent.parent;
  var outRoot = $.global.MATTS_OUT || root + "/icons";
  var want = $.global.MATTS_WANT;
  if (want === undefined) want = prompt("Export what? Blank = everything, or a folder or icon name (arrows, download).", "");
  if (want === null) return "cancelled";

  var folders = {};
  var dirs = new Folder(root + "/reference").getFiles();
  for (var i = 0; i < dirs.length; i++) {
    if (!(dirs[i] instanceof Folder)) continue;
    var list = dirs[i].getFiles("*.svg");
    for (var j = 0; j < list.length; j++) folders[list[j].name.replace(/\.svg$/, "")] = dirs[i].name;
  }

  var range = [], names = [], unknown = [];
  for (var a = 0; a < doc.artboards.length; a++) {
    var name = doc.artboards[a].name, folder = folders[name];
    if (!folder) { unknown.push(name); continue; }
    if (folder === "brands") continue; // brand marks ship unchanged
    if (want && want !== folder && want !== name) continue;
    range.push(a + 1); names.push(name);
  }
  if (!range.length) { alert("Nothing matches " + want); return "nothing"; }

  var tmp = new Folder(Folder.temp + "/mattsicons-export");
  if (!tmp.exists) tmp.create();
  var old = tmp.getFiles();
  for (var o = 0; o < old.length; o++) old[o].remove();

  var options = new ExportOptionsSVG();
  options.cssProperties = SVGCSSPropertyLocation.PRESENTATIONATTRIBUTES;
  options.coordinatePrecision = 3;
  options.fontSubsetting = SVGFontSubsetting.None;
  options.saveMultipleArtboards = true;
  options.artboardRange = range.join(",");
  doc.exportFile(new File(tmp + "/x.svg"), ExportType.SVG, options);

  var made = tmp.getFiles("*.svg"), count = 0, missing = [], white = [];
  for (var n = 0; n < names.length; n++) {
    var source = new File(tmp + "/x_" + names[n] + ".svg");
    if (!source.exists && names.length === 1 && made.length === 1) source = made[0];
    if (!source.exists) { missing.push(names[n]); continue; }
    source.encoding = "UTF-8"; source.open("r"); var svg = source.read(); source.close();
    // White can't be themed; recoloring it would silently erase the detail, so skip and say so.
    if (/(fill|stroke)="(#FFF(FFF)?|white)"/i.test(svg)) { white.push(names[n]); source.remove(); continue; }
    var viewBox = svg.match(/viewBox="([^"]*)"/)[1];
    var body = svg.substring(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>"));
    // Every color becomes currentColor so the apps can theme it. Black fills are omitted by
    // Illustrator, so the root fill covers them.
    body = body.replace(/<!--[\s\S]*?-->/g, "").replace(/\s(id|data-name)="[^"]*"/g, "")
      .replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="currentColor"').replace(/^\s+|\s+$/g, "");
    var before;
    do { before = body; body = body.replace(/<g>\s*<\/g>/g, ""); } while (body !== before);
    var dir = new Folder(outRoot + "/" + folders[names[n]]);
    if (!dir.exists) dir.create();
    var out = new File(dir + "/" + names[n] + ".svg");
    out.encoding = "UTF-8"; out.open("w");
    out.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" fill="currentColor">\n' + body + "\n</svg>\n");
    out.close();
    source.remove();
    count++;
  }
  var message = "Exported " + count + " icons.";
  if (missing.length) message += " Missing: " + missing.join(", ");
  if (white.length) message += " NOT exported, they use white: " + white.join(", ") + ". Cut the white shapes out with Object > Compound Path > Make.";
  if (unknown.length) message += " Skipped artboards with unknown names: " + unknown.join(", ");
  if ($.global.MATTS_WANT === undefined) alert(message + "\nNow run: npm run build");
  return message;
})();
