// Builds MattsIcons.ai: one 24x24 artboard per icon, one layer and block of rows per folder.
// Your drawing in icons/ is used where there is one, otherwise the reference art. Never overwrites the .ai.
(function () {
  app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
  var root = File($.fileName).parent.parent;
  var target = new File(root + "/MattsIcons.ai");
  if (target.exists) throw new Error("MattsIcons.ai already exists. Move or rename it first.");

  function svgs(dir) {
    var out = [], list = dir.getFiles();
    for (var i = 0; i < list.length; i++) {
      if (list[i] instanceof Folder) out = out.concat(svgs(list[i]));
      else if (/\.svg$/.test(list[i].name)) out.push(list[i]);
    }
    return out;
  }
  function read(f) { f.encoding = "UTF-8"; f.open("r"); var t = f.read(); f.close(); return t; }

  var drawn = {}, d = svgs(new Folder(root + "/icons"));
  for (var i = 0; i < d.length; i++) drawn[d[i].name] = d[i];
  var files = svgs(new Folder(root + "/reference"));
  files.sort(function (a, b) { return a.fsName < b.fsName ? -1 : 1; });

  var SIZE = 24, STEP = 40, COLS = 12, LEFT = 100, TOP = -40;
  var doc = app.documents.add(DocumentColorSpace.RGB, SIZE, SIZE);
  var labels = doc.layers[0];
  labels.name = "labels";
  var tmp = new File(Folder.temp + "/mattsicons-import.svg");
  var layer, folder, row = -1, col = 0, failed = [];

  for (var n = 0; n < files.length; n++) {
    var file = files[n], name = file.name.replace(/\.svg$/, "");
    if (file.parent.name !== folder) {
      folder = file.parent.name;
      row++; col = 0;
      layer = doc.layers.add();
      layer.name = folder;
      var label = labels.textFrames.add();
      label.contents = folder;
      label.textRange.characterAttributes.size = 8;
      label.position = [0, TOP - row * STEP - 8];
    } else if (col === COLS) { row++; col = 0; }

    var x = LEFT + col * STEP, y = TOP - row * STEP;
    var rect = [x, y, x + SIZE, y - SIZE];
    var board = n === 0 ? doc.artboards[0] : doc.artboards.add(rect);
    board.artboardRect = rect;
    board.name = name;
    col++;

    try {
      // An unpainted rect the size of the viewBox keeps the art's position and scale on import.
      var svg = read(drawn[file.name] || file).replace(/currentColor/g, "#000000");
      var open = svg.match(/<svg[^>]*>/)[0];
      var box = open.match(/viewBox="([^"]*)"/)[1].split(/[\s,]+/);
      var guide = '<rect id="vbox" x="' + box[0] + '" y="' + box[1] + '" width="' + box[2] + '" height="' + box[3] + '" fill="none" stroke="none"/>';
      svg = svg.replace(open, open.replace(/\s(width|height|class)="[^"]*"/g, "") + guide);
      tmp.encoding = "UTF-8"; tmp.open("w"); tmp.write(svg); tmp.close();

      doc.activeLayer = layer;
      var group = layer.groupItems.createFromFile(tmp);
      group.name = name;
      var vbox = group.pageItems.getByName("vbox");
      var scale = SIZE / Math.max(vbox.width, vbox.height) * 100;
      group.resize(scale, scale, true, true, true, true, scale);
      group.translate(x + (SIZE - vbox.width) / 2 - vbox.left, y - (SIZE - vbox.height) / 2 - vbox.top);
      vbox.remove();
    } catch (e) { failed.push(name + ": " + e.message); }
  }
  tmp.remove();
  labels.locked = true;
  doc.saveAs(target);
  return files.length + " artboards, " + failed.length + " failed " + failed.join("; ");
})();
