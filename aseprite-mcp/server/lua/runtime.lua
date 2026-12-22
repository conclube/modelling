-- Persistent Aseprite MCP Lua Runtime (loaded into `aseprite -b --shell`)
-- Uses native Aseprite json.decode / json.encode and file-backed RPC for arbitrary payloads.

local STATE = {
  docs = {},          -- id -> { sprite = Sprite, path = string?, meta = table, locked_rects = table? }
  next_doc_id = 1,
  active_id = nil,
}

local function to_lua(v)
  local t = type(v)
  if t == "userdata" then
    local out = {}
    -- Work around upstream Aseprite JsonObj_ipairs_next returning 0 instead of 2 on arrays
    local ok_arr, n = pcall(function() return #v end)
    if ok_arr and type(n) == "number" and n > 0 then
      local ok_idx, first = pcall(function() return v[1] end)
      if ok_idx and first ~= nil then
        for i = 1, n do
          out[i] = to_lua(v[i])
        end
        return out
      end
    end
    local ok = pcall(function()
      for k, val in pairs(v) do
        out[k] = to_lua(val)
      end
    end)
    if ok then return out end
    return tostring(v)
  elseif t == "table" then
    local out = {}
    for k, val in pairs(v) do
      out[k] = to_lua(val)
    end
    return out
  end
  return v
end

local function read_file(p)
  local f, err = io.open(p, "rb")
  if not f then error("Cannot open file: " .. tostring(p) .. " (" .. tostring(err) .. ")") end
  local data = f:read("*a")
  f:close()
  return data
end

local function write_file(p, data)
  local f, err = io.open(p, "wb")
  if not f then error("Cannot write file: " .. tostring(p) .. " (" .. tostring(err) .. ")") end
  f:write(data)
  f:close()
end

local function parse_hex_color(c)
  if type(c) == "number" then
    return Color{ index = math.floor(c) }
  elseif type(c) == "table" then
    if c.index ~= nil then
      return Color{ index = math.floor(c.index) }
    end
    return Color{
      r = math.floor(c.r or 0),
      g = math.floor(c.g or 0),
      b = math.floor(c.b or 0),
      a = math.floor(c.a ~= nil and c.a or 255),
    }
  elseif type(c) == "string" then
    local s = c:gsub("^#", "")
    if #s == 3 then
      s = s:sub(1,1):rep(2) .. s:sub(2,2):rep(2) .. s:sub(3,3):rep(2) .. "ff"
    elseif #s == 4 then
      s = s:sub(1,1):rep(2) .. s:sub(2,2):rep(2) .. s:sub(3,3):rep(2) .. s:sub(4,4):rep(2)
    elseif #s == 6 then
      s = s .. "ff"
    end
    local r = tonumber(s:sub(1,2), 16) or 0
    local g = tonumber(s:sub(3,4), 16) or 0
    local b = tonumber(s:sub(5,6), 16) or 0
    local a = tonumber(s:sub(7,8), 16) or 255
    return Color{ r = r, g = g, b = b, a = a }
  end
  return Color{ r = 255, g = 255, b = 255, a = 255 }
end

local function color_to_hex(c)
  return string.format("#%02x%02x%02x", c.red, c.green, c.blue)
end

local function blend_mode_from_str(s)
  if not s then return BlendMode.NORMAL end
  local u = string.upper(tostring(s))
  local map = {
    NORMAL = BlendMode.NORMAL,
    SRC_OVER = BlendMode.NORMAL,
    MULTIPLY = BlendMode.MULTIPLY,
    SCREEN = BlendMode.SCREEN,
    OVERLAY = BlendMode.OVERLAY,
    DARKEN = BlendMode.DARKEN,
    LIGHTEN = BlendMode.LIGHTEN,
    COLOR_DODGE = BlendMode.COLOR_DODGE,
    COLOR_BURN = BlendMode.COLOR_BURN,
    HARD_LIGHT = BlendMode.HARD_LIGHT,
    SOFT_LIGHT = BlendMode.SOFT_LIGHT,
    DIFFERENCE = BlendMode.DIFFERENCE,
    EXCLUSION = BlendMode.EXCLUSION,
    HUE = BlendMode.HSL_HUE,
    HSL_HUE = BlendMode.HSL_HUE,
    SATURATION = BlendMode.HSL_SATURATION,
    HSL_SATURATION = BlendMode.HSL_SATURATION,
    COLOR = BlendMode.HSL_COLOR,
    HSL_COLOR = BlendMode.HSL_COLOR,
    LUMINOSITY = BlendMode.HSL_LUMINOSITY,
    HSL_LUMINOSITY = BlendMode.HSL_LUMINOSITY,
    ADDITION = BlendMode.ADDITION,
    PLUS = BlendMode.ADDITION,
    SUBTRACT = BlendMode.SUBTRACT,
    DIVIDE = BlendMode.DIVIDE,
  }
  return map[u] or BlendMode.NORMAL
end

local function blend_mode_to_str(bm)
  if bm == BlendMode.MULTIPLY then return "MULTIPLY"
  elseif bm == BlendMode.SCREEN then return "SCREEN"
  elseif bm == BlendMode.OVERLAY then return "OVERLAY"
  elseif bm == BlendMode.DARKEN then return "DARKEN"
  elseif bm == BlendMode.LIGHTEN then return "LIGHTEN"
  elseif bm == BlendMode.COLOR_DODGE then return "COLOR_DODGE"
  elseif bm == BlendMode.COLOR_BURN then return "COLOR_BURN"
  elseif bm == BlendMode.HARD_LIGHT then return "HARD_LIGHT"
  elseif bm == BlendMode.SOFT_LIGHT then return "SOFT_LIGHT"
  elseif bm == BlendMode.DIFFERENCE then return "DIFFERENCE"
  elseif bm == BlendMode.EXCLUSION then return "EXCLUSION"
  elseif bm == BlendMode.HSL_HUE then return "HUE"
  elseif bm == BlendMode.HSL_SATURATION then return "SATURATION"
  elseif bm == BlendMode.HSL_COLOR then return "COLOR"
  elseif bm == BlendMode.HSL_LUMINOSITY then return "LUMINOSITY"
  elseif bm == BlendMode.ADDITION then return "ADDITION"
  elseif bm == BlendMode.SUBTRACT then return "SUBTRACT"
  elseif bm == BlendMode.DIVIDE then return "DIVIDE"
  end
  return "NORMAL"
end

local function color_mode_to_str(cm)
  if cm == ColorMode.RGB then return "RGB"
  elseif cm == ColorMode.GRAYSCALE then return "GRAYSCALE"
  elseif cm == ColorMode.INDEXED then return "INDEXED"
  end
  return tostring(cm)
end

local function get_doc(doc_id)
  local id = doc_id or STATE.active_id
  if not id then error("No active Aseprite document") end
  local entry = STATE.docs[tostring(id)]
  if not entry then
    for k, e in pairs(STATE.docs) do
      if e.path == id or e.sprite.filename == id then
        entry = e
        id = k
        break
      end
    end
  end
  if not entry then error("Document not found: " .. tostring(doc_id)) end
  app.activeSprite = entry.sprite
  STATE.active_id = entry.id
  return entry
end

local function register_sprite(sprite, path_override)
  local id = tostring(STATE.next_doc_id)
  STATE.next_doc_id = STATE.next_doc_id + 1
  local entry = {
    id = id,
    sprite = sprite,
    path = path_override or sprite.filename,
    locked_rects = nil,
    locked_spec = nil,
    ramps = {},
  }
  STATE.docs[id] = entry
  STATE.active_id = id
  app.activeSprite = sprite
  return entry
end

local function find_layer(sprite, name_or_nil)
  if not name_or_nil or name_or_nil == "" then
    return app.activeLayer or sprite.layers[1]
  end
  local function walk(list)
    for _, l in ipairs(list) do
      if l.name == name_or_nil then return l end
      if l.isGroup then
        local hit = walk(l.layers)
        if hit then return hit end
      end
    end
    return nil
  end
  local found = walk(sprite.layers)
  if found then return found end
  error("Layer not found: " .. tostring(name_or_nil))
end

local function serialize_layers(list, out, parent_name)
  out = out or {}
  for i, l in ipairs(list) do
    table.insert(out, {
      name = l.name,
      parent = parent_name,
      is_group = l.isGroup,
      is_editable = l.isEditable,
      is_visible = l.isVisible,
      opacity = l.opacity,
      blend_mode = blend_mode_to_str(l.blendMode),
      stack_index = i,
    })
    if l.isGroup then
      serialize_layers(l.layers, out, l.name)
    end
  end
  return out
end

local function ensure_cel(sprite, layer, frame_num)
  local f = frame_num or 1
  while #sprite.frames < f do
    sprite:newEmptyFrame()
  end
  local cel = layer:cel(f)
  if not cel then
    cel = sprite:newCel(layer, f)
  end
  return cel
end

local function get_sprite_palette(sprite)
  local pal = sprite.palettes[1]
  local entries = {}
  for i = 0, #pal - 1 do
    local c = pal:getColor(i)
    table.insert(entries, {
      index = i,
      r = c.red,
      g = c.green,
      b = c.blue,
      a = c.alpha,
      hex = color_to_hex(c),
    })
  end
  return entries
end

local function serialize_doc(entry)
  local s = entry.sprite
  local slices = {}
  for _, sl in ipairs(s.slices) do
    table.insert(slices, {
      name = sl.name,
      bounds = { x = sl.bounds.x, y = sl.bounds.y, w = sl.bounds.width, h = sl.bounds.height },
      data = sl.data,
    })
  end
  return {
    doc_id = entry.id,
    path = entry.path,
    width = s.width,
    height = s.height,
    color_mode = color_mode_to_str(s.colorMode),
    frames = #s.frames,
    layer_count = #serialize_layers(s.layers),
    palette_size = #s.palettes[1],
    slice_count = #slices,
    locked_spec = entry.locked_spec,
  }
end

local function apply_selection_rects(sprite, rects)
  if rects and #rects > 0 then
    local sel = Selection()
    for _, r in ipairs(rects) do
      local rw = math.floor(r.w or r.width or 0)
      local rh = math.floor(r.h or r.height or 0)
      if rw > 0 and rh > 0 then
        sel:add(Rectangle(math.floor(r.x), math.floor(r.y), rw, rh))
      end
    end
    sprite.selection = sel
    return true
  else
    sprite.selection:deselect()
    return false
  end
end

local function rect_mask_fn(sprite, rects)
  if not rects or #rects == 0 then
    return nil
  end
  local grid = {}
  local w, h = sprite.width, sprite.height
  for _, r in ipairs(rects) do
    local x0 = math.max(0, math.floor(r.x))
    local y0 = math.max(0, math.floor(r.y))
    local x1 = math.min(w - 1, math.floor(r.x + (r.w or r.width or 0) - 1))
    local y1 = math.min(h - 1, math.floor(r.y + (r.h or r.height or 0) - 1))
    for y = y0, y1 do
      local row = grid[y]
      if not row then row = {}; grid[y] = row end
      for x = x0, x1 do
        row[x] = true
      end
    end
  end
  return function(x, y)
    local row = grid[y]
    return row ~= nil and row[x] == true
  end
end

local function pixel_value_for_sprite(sprite, col)
  if sprite.colorMode == ColorMode.RGB then
    return app.pixelColor.rgba(col.red, col.green, col.blue, col.alpha)
  elseif sprite.colorMode == ColorMode.GRAYSCALE then
    local v = math.floor(0.299 * col.red + 0.587 * col.green + 0.114 * col.blue)
    return app.pixelColor.graya(v, col.alpha)
  elseif sprite.colorMode == ColorMode.INDEXED then
    if col.alpha == 0 then return sprite.transparentColor end
    local pal = sprite.palettes[1]
    local best, best_d = 0, 1e18
    for i = 0, #pal - 1 do
      if i ~= sprite.transparentColor then
        local pc = pal:getColor(i)
        local dr = col.red - pc.red
        local dg = col.green - pc.green
        local db = col.blue - pc.blue
        local d = dr * dr + dg * dg + db * db
        if d < best_d then best_d = d; best = i end
      end
    end
    return best
  end
  return 0
end

local function export_flattened_png(sprite, out_path, hide_guide)
  local prev_vis = {}
  if hide_guide ~= false then
    for _, l in ipairs(sprite.layers) do
      if l.name == "[UV_Guide]" then
        prev_vis[l] = l.isVisible
        l.isVisible = false
      end
    end
  end
  local flat = Image(sprite.width, sprite.height, ColorMode.RGB)
  flat:drawSprite(sprite, app.activeFrame or 1)
  flat:saveAs(out_path)
  for l, vis in pairs(prev_vis) do
    l.isVisible = vis
  end
  return { path = out_path, width = flat.width, height = flat.height }
end

local function import_png_onto_layer(sprite, layer, frame_num, png_path, rects)
  local src_img = Image{ fromFile = png_path }
  if not src_img then error("Failed to load image: " .. tostring(png_path)) end
  local cel = ensure_cel(sprite, layer, frame_num or 1)
  -- Normalize cel to full sprite canvas if smaller so pixel coordinates align 1:1
  local dst = Image(sprite.width, sprite.height, sprite.colorMode)
  if cel.image and cel.image.width > 0 then
    dst:drawImage(cel.image, cel.position)
  end
  local allowed = rect_mask_fn(sprite, rects)
  local pal = sprite.palettes[1]
  for y = 0, math.min(sprite.height, src_img.height) - 1 do
    for x = 0, math.min(sprite.width, src_img.width) - 1 do
      if not allowed or allowed(x, y) then
        local sp = src_img:getPixel(x, y)
        local r, g, b, a
        if src_img.colorMode == ColorMode.RGB then
          r = app.pixelColor.rgbaR(sp)
          g = app.pixelColor.rgbaG(sp)
          b = app.pixelColor.rgbaB(sp)
          a = app.pixelColor.rgbaA(sp)
        elseif src_img.colorMode == ColorMode.INDEXED then
          local c = pal:getColor(sp)
          r, g, b, a = c.red, c.green, c.blue, (sp == sprite.transparentColor and 0 or c.alpha)
        else
          r = app.pixelColor.grayaV(sp); g = r; b = r; a = app.pixelColor.grayaA(sp)
        end
        local col = Color{ r = r, g = g, b = b, a = a }
        dst:drawPixel(x, y, pixel_value_for_sprite(sprite, col))
      end
    end
  end
  cel.image = dst
  cel.position = Point(0, 0)
end

local HANDLERS = {}

HANDLERS["doc.list"] = function()
  local list = {}
  for _, e in pairs(STATE.docs) do
    local d = serialize_doc(e)
    d.active = (e.id == STATE.active_id)
    table.insert(list, d)
  end
  return list
end

HANDLERS["doc.create"] = function(p)
  local w = math.max(1, math.floor(p.width or 64))
  local h = math.max(1, math.floor(p.height or 64))
  local cm = ColorMode.RGB
  if string.upper(tostring(p.color_mode or "RGB")) == "INDEXED" then cm = ColorMode.INDEXED
  elseif string.upper(tostring(p.color_mode or "RGB")) == "GRAYSCALE" then cm = ColorMode.GRAYSCALE end
  local sprite = Sprite(w, h, cm)
  if p.layer_name then sprite.layers[1].name = p.layer_name end
  if p.fill_color then
    local col = parse_hex_color(p.fill_color)
    local cel = ensure_cel(sprite, sprite.layers[1], 1)
    cel.image:clear(pixel_value_for_sprite(sprite, col))
  end
  local entry = register_sprite(sprite, p.path)
  if p.path then
    sprite:saveAs(p.path)
    entry.path = p.path
  end
  return serialize_doc(entry)
end

HANDLERS["doc.open"] = function(p)
  local sprite = app.open(p.path)
  if not sprite then error("Failed to open: " .. tostring(p.path)) end
  local entry = register_sprite(sprite, p.path)
  return serialize_doc(entry)
end

HANDLERS["doc.save"] = function(p)
  local entry = get_doc(p.doc_id)
  local out_path = p.path or entry.path
  if not out_path then error("No save path specified") end
  if string.lower(out_path):match("%.png$") then
    return export_flattened_png(entry.sprite, out_path, p.hide_guide ~= false)
  end
  entry.sprite:saveAs(out_path)
  entry.path = out_path
  return { saved = out_path, doc = serialize_doc(entry) }
end

HANDLERS["doc.export_png"] = function(p)
  local entry = get_doc(p.doc_id)
  return export_flattened_png(entry.sprite, p.path, p.hide_guide ~= false)
end

HANDLERS["doc.import_png"] = function(p)
  local entry = get_doc(p.doc_id)
  local layer = find_layer(entry.sprite, p.layer)
  if not layer then error("Layer not found") end
  local rects = p.rects or entry.locked_rects
  app.transaction("MCP Import PNG", function()
    import_png_onto_layer(entry.sprite, layer, p.frame or 1, p.path, rects)
  end)
  return { imported = true, layer = layer.name }
end

HANDLERS["doc.undo"] = function(p)
  get_doc(p.doc_id)
  app.undo()
  return { ok = true }
end

HANDLERS["doc.redo"] = function(p)
  get_doc(p.doc_id)
  app.redo()
  return { ok = true }
end

HANDLERS["uv.setup"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  app.transaction("MCP Setup UV Guides", function()
    -- Remove old UV slices
    local to_del = {}
    for _, sl in ipairs(s.slices) do
      if sl.data and sl.data:match("^uv:") then table.insert(to_del, sl) end
    end
    for _, sl in ipairs(to_del) do s:deleteSlice(sl) end

    -- Create named Slice per face for visual inspection in Aseprite GUI
    local faces = p.faces or {}
    local face_colors = {
      north = Color{ r = 255, g = 95, b = 86, a = 180 },
      south = Color{ r = 245, g = 158, b = 11, a = 180 },
      east  = Color{ r = 39, g = 201, b = 63, a = 180 },
      west  = Color{ r = 168, g = 85, b = 247, a = 180 },
      up    = Color{ r = 56, g = 189, b = 248, a = 180 },
      down  = Color{ r = 236, g = 72, b = 153, a = 180 },
    }
    for _, f in ipairs(faces) do
      local r = f.rect
      if r and r.w > 0 and r.h > 0 then
        local sl = s:newSlice(Rectangle(r.x, r.y, r.w, r.h))
        sl.name = f.id
        sl.color = face_colors[f.face] or Color{ r = 200, g = 200, b = 200, a = 180 }
        sl.data = "uv:" .. (f.bone or "") .. ":" .. (f.cube or "") .. ":" .. (f.face or "")
      end
    end

    -- Build non-destructive top [UV_Guide] layer (always hidden on PNG export)
    local guide = nil
    for _, l in ipairs(s.layers) do
      if l.name == "[UV_Guide]" then guide = l; break end
    end
    if not guide then
      guide = s:newLayer()
      guide.name = "[UV_Guide]"
    end
    guide.opacity = 110
    guide.isVisible = (p.show_guide == true)
    guide.isEditable = false
    guide.stackIndex = #s.layers
    local cel = ensure_cel(s, guide, 1)
    local img = Image(s.width, s.height, s.colorMode)
    if s.colorMode == ColorMode.RGB then
      for _, f in ipairs(faces) do
        local r = f.rect
        local c = face_colors[f.face] or Color{ r = 220, g = 220, b = 220, a = 160 }
        local px = app.pixelColor.rgba(c.red, c.green, c.blue, 140)
        local fx = app.pixelColor.rgba(c.red, c.green, c.blue, 45)
        for y = r.y, r.y + r.h - 1 do
          for x = r.x, r.x + r.w - 1 do
            if x >= 0 and y >= 0 and x < s.width and y < s.height then
              local border = (x == r.x or y == r.y or x == r.x + r.w - 1 or y == r.y + r.h - 1)
              img:drawPixel(x, y, border and px or fx)
            end
          end
        end
      end
    end
    cel.image = img
    cel.position = Point(0, 0)
  end)
  -- Leave active layer on first non-guide layer
  for _, l in ipairs(s.layers) do
    if l.name ~= "[UV_Guide]" then app.activeLayer = l; break end
  end
  return serialize_doc(entry)
end

HANDLERS["region.lock"] = function(p)
  local entry = get_doc(p.doc_id)
  if p.clear then
    entry.locked_rects = nil
    entry.locked_spec = nil
    entry.sprite.selection:deselect()
    return { locked = false }
  end
  entry.locked_rects = p.rects
  entry.locked_spec = p.spec
  apply_selection_rects(entry.sprite, p.rects)
  return { locked = true, rect_count = #(p.rects or {}) }
end

HANDLERS["layer.list"] = function(p)
  local entry = get_doc(p.doc_id)
  return serialize_layers(entry.sprite.layers)
end

HANDLERS["layer.manage"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local action = p.action
  app.transaction("MCP Layer " .. tostring(action), function()
    if action == "create" then
      local l = p.is_group and s:newGroup() or s:newLayer()
      l.name = p.name or "Layer"
      if p.parent then
        l.parent = find_layer(s, p.parent)
      end
      if p.blend_mode then l.blendMode = blend_mode_from_str(p.blend_mode) end
      if p.opacity ~= nil then l.opacity = math.floor(p.opacity) end
      if p.visible ~= nil then l.isVisible = p.visible end
      -- Keep [UV_Guide] on top
      for _, top in ipairs(s.layers) do
        if top.name == "[UV_Guide]" then top.stackIndex = #s.layers; break end
      end
      app.activeLayer = l
    elseif action == "update" then
      local l = find_layer(s, p.target or p.name)
      if p.new_name then l.name = p.new_name end
      if p.blend_mode then l.blendMode = blend_mode_from_str(p.blend_mode) end
      if p.opacity ~= nil then l.opacity = math.floor(p.opacity) end
      if p.visible ~= nil then l.isVisible = p.visible end
      if p.editable ~= nil then l.isEditable = p.editable end
      if p.stack_index ~= nil then l.stackIndex = math.floor(p.stack_index) end
      if p.parent then l.parent = find_layer(s, p.parent) end
    elseif action == "delete" then
      local l = find_layer(s, p.target or p.name)
      s:deleteLayer(l)
    elseif action == "select" then
      app.activeLayer = find_layer(s, p.target or p.name)
    elseif action == "duplicate" then
      local l = find_layer(s, p.target or p.name)
      app.activeLayer = l
      app.command.DuplicateLayer()
      if p.new_name then app.activeLayer.name = p.new_name end
    elseif action == "merge_down" then
      app.activeLayer = find_layer(s, p.target or p.name)
      app.command.MergeDownLayer()
    elseif action == "flatten" then
      s:flatten()
    else
      error("Unknown layer action: " .. tostring(action))
    end
  end)
  return serialize_layers(s.layers)
end

HANDLERS["frame.manage"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local action = p.action
  app.transaction("MCP Frame " .. tostring(action), function()
    if action == "add" then
      local f = s:newEmptyFrame()
      if p.duration then f.duration = p.duration end
    elseif action == "duplicate" then
      local f = s:newFrame(p.frame or #s.frames)
      if p.duration then f.duration = p.duration end
    elseif action == "delete" then
      s:deleteFrame(p.frame or #s.frames)
    elseif action == "duration" then
      s.frames[p.frame or 1].duration = p.duration or 0.1
    elseif action == "tag" then
      local t = s:newTag(p.from_frame or 1, p.to_frame or #s.frames)
      t.name = p.name or "anim"
      if p.ani_dir == "reverse" then t.aniDir = AniDir.REVERSE
      elseif p.ani_dir == "ping_pong" then t.aniDir = AniDir.PING_PONG
      else t.aniDir = AniDir.FORWARD end
    elseif action == "select" then
      app.activeFrame = p.frame or 1
    elseif action == "export_strip" then
      local w, h = s.width, s.height
      local n = #s.frames
      local strip = Image(w * n, h, ColorMode.RGB)
      for i = 1, n do
        local tmp = Image(w, h, ColorMode.RGB)
        tmp:drawSprite(s, i)
        strip:drawImage(tmp, Point((i - 1) * w, 0))
      end
      strip:saveAs(p.path)
    end
  end)
  local tags = {}
  for _, t in ipairs(s.tags) do
    table.insert(tags, { name = t.name, from = t.fromFrame.frameNumber, to = t.toFrame.frameNumber })
  end
  return { frames = #s.frames, tags = tags }
end

HANDLERS["palette.get"] = function(p)
  local entry = get_doc(p.doc_id)
  return { entries = get_sprite_palette(entry.sprite), ramps = entry.ramps }
end

HANDLERS["palette.load_file"] = function(p)
  local entry = get_doc(p.doc_id)
  local pal = Palette{ fromFile = p.path }
  if not pal then error("Failed to load palette: " .. tostring(p.path)) end
  app.transaction("MCP Load Palette", function()
    entry.sprite:setPalette(pal)
  end)
  return { entries = get_sprite_palette(entry.sprite) }
end

HANDLERS["palette.set"] = function(p)
  local entry = get_doc(p.doc_id)
  local colors = p.colors or {}
  app.transaction("MCP Set Palette", function()
    local pal = Palette(#colors)
    for i, c in ipairs(colors) do
      pal:setColor(i - 1, parse_hex_color(c))
    end
    entry.sprite:setPalette(pal)
    if p.ramps then entry.ramps = p.ramps end
  end)
  return { entries = get_sprite_palette(entry.sprite), ramps = entry.ramps }
end

HANDLERS["palette.swap"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local swaps = p.swaps or {}
  local rects = p.rects or entry.locked_rects
  local allowed = rect_mask_fn(s, rects)
  local changed = 0
  app.transaction("MCP Palette Swap", function()
    -- Build index or RGB lookup
    if p.remap_palette_only and s.colorMode == ColorMode.INDEXED then
      local pal = Palette(s.palettes[1])
      for _, sw in ipairs(swaps) do
        local idx = math.floor(sw.from_index or sw.from)
        pal:setColor(idx, parse_hex_color(sw.to))
      end
      s:setPalette(pal)
    else
      local layer = find_layer(s, p.layer)
      local cel = ensure_cel(s, layer, p.frame or 1)
      local img = cel.image
      local ox, oy = cel.position.x, cel.position.y
      local map = {}
      for _, sw in ipairs(swaps) do
        local fc = parse_hex_color(sw.from)
        local tc = parse_hex_color(sw.to)
        map[color_to_hex(fc)] = tc
      end
      local tol = math.floor(p.tolerance or 6)
      for y = 0, img.height - 1 do
        for x = 0, img.width - 1 do
          local sx, sy = x + ox, y + oy
          if not allowed or allowed(sx, sy) then
            local pv = img:getPixel(x, y)
            if s.colorMode == ColorMode.RGB then
              local a = app.pixelColor.rgbaA(pv)
              if a > 0 then
                local r = app.pixelColor.rgbaR(pv)
                local g = app.pixelColor.rgbaG(pv)
                local b = app.pixelColor.rgbaB(pv)
                local exact = map[string.format("#%02x%02x%02x", r, g, b)]
                if exact then
                  img:drawPixel(x, y, app.pixelColor.rgba(exact.red, exact.green, exact.blue, a))
                  changed = changed + 1
                elseif tol > 0 then
                  for _, sw in ipairs(swaps) do
                    local fc = parse_hex_color(sw.from)
                    if math.abs(r - fc.red) <= tol and math.abs(g - fc.green) <= tol and math.abs(b - fc.blue) <= tol then
                      local tc = parse_hex_color(sw.to)
                      img:drawPixel(x, y, app.pixelColor.rgba(tc.red, tc.green, tc.blue, a))
                      changed = changed + 1
                      break
                    end
                  end
                end
              end
            elseif s.colorMode == ColorMode.INDEXED then
              for _, sw in ipairs(swaps) do
                if sw.from_index ~= nil and pv == math.floor(sw.from_index) then
                  img:drawPixel(x, y, math.floor(sw.to_index or pixel_value_for_sprite(s, parse_hex_color(sw.to))))
                  changed = changed + 1
                  break
                end
              end
            end
          end
        end
      end
    end
  end)
  return { changed_pixels = changed }
end

HANDLERS["doc.color_mode"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local mode_str = string.lower(tostring(p.mode or "rgb"))
  app.transaction("MCP Change Color Mode", function()
    local params = {
      ui = false,
      colorMode = (mode_str == "indexed" and ColorMode.INDEXED) or (mode_str == "grayscale" and ColorMode.GRAYSCALE) or ColorMode.RGB,
    }
    if p.dithering then params.dithering = p.dithering end
    if p.dithering_matrix then params.ditheringMatrix = p.dithering_matrix end
    if p.dithering_factor ~= nil then params.ditheringFactor = p.dithering_factor end
    app.command.ChangePixelFormat(params)
  end)
  return serialize_doc(entry)
end

HANDLERS["paint.use_tool"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local layer = find_layer(s, p.layer)
  local rects = p.rects or entry.locked_rects
  local pts = {}
  for _, pt in ipairs(p.points or {}) do
    table.insert(pts, Point(math.floor(pt.x or pt[1] or 0), math.floor(pt.y or pt[2] or 0)))
  end
  app.transaction("MCP Tool " .. tostring(p.tool or "pencil"), function()
    ensure_cel(s, layer, p.frame or 1)
    apply_selection_rects(s, rects)
    local args = {
      tool = p.tool or "pencil",
      layer = layer,
      frame = p.frame or 1,
      points = pts,
      opacity = math.floor(p.opacity or 255),
      tolerance = math.floor(p.tolerance or 0),
      contiguous = (p.contiguous ~= false),
    }
    if p.color then args.color = parse_hex_color(p.color) end
    if p.bg_color then args.bgColor = parse_hex_color(p.bg_color) end
    if p.brush_size then
      args.brush = Brush{
        type = (p.brush_type == "square") and BrushType.SQUARE or BrushType.CIRCLE,
        size = math.floor(p.brush_size),
      }
    end
    if p.pixel_perfect then
      args.freehandAlgorithm = 1 -- tools::FreehandAlgorithm::PIXEL_PERFECT
    end
    if p.ink then
      local ink_map = {
        simple = Ink.SIMPLE,
        alpha_compositing = Ink.ALPHA_COMPOSITING,
        copy_color = Ink.COPY_COLOR,
        lock_alpha = Ink.LOCK_ALPHA,
        shading = Ink.SHADING,
      }
      args.ink = ink_map[string.lower(p.ink)] or p.ink
    end
    if p.button == "right" then args.button = MouseButton.RIGHT end
    if p.shading_colors then
      local sc = {}
      for _, c in ipairs(p.shading_colors) do table.insert(sc, parse_hex_color(c)) end
      args.shadingColors = sc
    end
    if p.dithering_matrix then args.ditheringMatrix = p.dithering_matrix end
    if p.gradient_type then args.gradientType = p.gradient_type end
    app.useTool(args)
    if not entry.locked_rects then s.selection:deselect() end
  end)
  return { ok = true, layer = layer.name, tool = p.tool or "pencil" }
end

HANDLERS["paint.fill_rects"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local layer = find_layer(s, p.layer)
  local rects = p.rects or entry.locked_rects or { { x = 0, y = 0, w = s.width, h = s.height } }
  local col = parse_hex_color(p.color or "#ffffff")
  local pv = pixel_value_for_sprite(s, col)
  local written = 0
  app.transaction("MCP Fill Rects", function()
    local cel = ensure_cel(s, layer, p.frame or 1)
    local img = Image(s.width, s.height, s.colorMode)
    if cel.image then img:drawImage(cel.image, cel.position) end
    for _, r in ipairs(rects) do
      local x0 = math.max(0, math.floor(r.x))
      local y0 = math.max(0, math.floor(r.y))
      local x1 = math.min(s.width - 1, math.floor(r.x + r.w - 1))
      local y1 = math.min(s.height - 1, math.floor(r.y + r.h - 1))
      for y = y0, y1 do
        for x = x0, x1 do
          img:drawPixel(x, y, pv)
          written = written + 1
        end
      end
    end
    cel.image = img
    cel.position = Point(0, 0)
  end)
  return { pixels_written = written, layer = layer.name }
end

HANDLERS["paint.pixels"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local layer = find_layer(s, p.layer)
  local rects = p.rects or entry.locked_rects
  local allowed = rect_mask_fn(s, rects)
  local blend_mode = string.lower(tostring(p.blend or "replace"))
  local written = 0
  local blocked = 0
  local function read_rgba(img, x, y)
    local pv = img:getPixel(x, y)
    if s.colorMode == ColorMode.RGB then
      return app.pixelColor.rgbaR(pv), app.pixelColor.rgbaG(pv), app.pixelColor.rgbaB(pv), app.pixelColor.rgbaA(pv)
    elseif s.colorMode == ColorMode.GRAYSCALE then
      local v = app.pixelColor.grayaV(pv)
      return v, v, v, app.pixelColor.grayaA(pv)
    else
      local pal = s.palettes[1]
      local c = pal:getColor(pv)
      local a = (pv == s.transparentColor) and 0 or c.alpha
      return c.red, c.green, c.blue, a
    end
  end
  local function clamp_u8(v)
    if v < 0 then return 0 elseif v > 255 then return 255 end
    return math.floor(v + 0.5)
  end
  app.transaction("MCP Paint Pixels", function()
    local cel = ensure_cel(s, layer, p.frame or 1)
    local img = Image(s.width, s.height, s.colorMode)
    if cel.image then img:drawImage(cel.image, cel.position) end
    for _, px in ipairs(p.pixels or {}) do
      local x = math.floor(px.x)
      local y = math.floor(px.y)
      if x >= 0 and y >= 0 and x < s.width and y < s.height then
        if not allowed or allowed(x, y) then
          local out_col = nil
          if px.op == "darken" then
            local dr, dg, db, da = read_rgba(img, x, y)
            if da > 0 then
              local amt = math.max(0, math.min(1, tonumber(px.amount) or 0.2))
              out_col = Color{
                r = clamp_u8(dr * (1 - amt * 0.92)),
                g = clamp_u8(dg * (1 - amt)),
                b = clamp_u8(db * (1 - amt * 0.96)),
                a = da,
              }
            end
          elseif px.op == "lighten" then
            local dr, dg, db, da = read_rgba(img, x, y)
            if da > 0 then
              local amt = math.max(0, math.min(1, tonumber(px.amount) or 0.2))
              out_col = Color{
                r = clamp_u8(dr + (250 - dr) * amt),
                g = clamp_u8(dg + (244 - dg) * amt),
                b = clamp_u8(db + (232 - db) * amt),
                a = da,
              }
            end
          elseif px.op == "tint" then
            local dr, dg, db, da = read_rgba(img, x, y)
            local sc = parse_hex_color(px.color or "#ffffff")
            local t = math.max(0, math.min(1, tonumber(px.alpha) or 0.4))
            if da > 0 then
              out_col = Color{
                r = clamp_u8(dr * (1 - t) + sc.red * t),
                g = clamp_u8(dg * (1 - t) + sc.green * t),
                b = clamp_u8(db * (1 - t) + sc.blue * t),
                a = da,
              }
            else
              out_col = Color{ r = sc.red, g = sc.green, b = sc.blue, a = clamp_u8(255 * t) }
            end
          else
            local sc = parse_hex_color(px.color)
            if (blend_mode == "alpha" or sc.alpha < 255) and px.color ~= "#00000000" and sc.alpha > 0 and sc.alpha < 255 then
              local dr, dg, db, da = read_rgba(img, x, y)
              if da > 0 then
                local sa = sc.alpha / 255
                local daf = da / 255
                local oa = sa + daf * (1 - sa)
                if oa > 0 then
                  out_col = Color{
                    r = clamp_u8((sc.red * sa + dr * daf * (1 - sa)) / oa),
                    g = clamp_u8((sc.green * sa + dg * daf * (1 - sa)) / oa),
                    b = clamp_u8((sc.blue * sa + db * daf * (1 - sa)) / oa),
                    a = clamp_u8(oa * 255),
                  }
                end
              else
                out_col = sc
              end
            else
              out_col = sc
            end
          end
          if out_col ~= nil then
            img:drawPixel(x, y, pixel_value_for_sprite(s, out_col))
            written = written + 1
          end
        else
          blocked = blocked + 1
        end
      end
    end
    cel.image = img
    cel.position = Point(0, 0)
  end)
  return { pixels_written = written, blocked_outside_mask = blocked, layer = layer.name }
end

HANDLERS["paint.read_pixels"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local x0 = math.max(0, math.floor(p.x or 0))
  local y0 = math.max(0, math.floor(p.y or 0))
  local rw = math.min(s.width - x0, math.floor(p.w or s.width))
  local rh = math.min(s.height - y0, math.floor(p.h or s.height))
  local flat = Image(s.width, s.height, ColorMode.RGB)
  if p.layer then
    local layer = find_layer(s, p.layer)
    local cel = layer:cel(p.frame or 1)
    if cel and cel.image then flat:drawImage(cel.image, cel.position) end
  else
    flat:drawSprite(s, p.frame or 1)
  end
  local rows = {}
  local freq = {}
  for y = y0, y0 + rh - 1 do
    local row = {}
    for x = x0, x0 + rw - 1 do
      local pv = flat:getPixel(x, y)
      local r = app.pixelColor.rgbaR(pv)
      local g = app.pixelColor.rgbaG(pv)
      local b = app.pixelColor.rgbaB(pv)
      local a = app.pixelColor.rgbaA(pv)
      local hex = a == 0 and "transparent" or string.format("#%02x%02x%02x", r, g, b)
      table.insert(row, hex)
      freq[hex] = (freq[hex] or 0) + 1
    end
    table.insert(rows, row)
  end
  return { x = x0, y = y0, w = rw, h = rh, pixels = rows, color_counts = freq }
end

HANDLERS["filter.apply"] = function(p)
  local entry = get_doc(p.doc_id)
  local s = entry.sprite
  local layer = find_layer(s, p.layer)
  local rects = p.rects or entry.locked_rects
  local name = string.lower(tostring(p.filter or ""))
  app.transaction("MCP Filter " .. name, function()
    app.activeLayer = layer
    ensure_cel(s, layer, p.frame or 1)
    apply_selection_rects(s, rects)
    local args = { ui = false }
    for k, v in pairs(p.params or {}) do args[k] = v end
    if name == "outline" then
      if args.color then args.color = parse_hex_color(args.color) end
      app.command.Outline(args)
    elseif name == "hue_saturation" then
      app.command.HueSaturation(args)
    elseif name == "brightness_contrast" then
      app.command.BrightnessContrast(args)
    elseif name == "invert" then
      app.command.InvertColor(args)
    elseif name == "despeckle" then
      app.command.Despeckle(args)
    elseif name == "replace_color" then
      if args.from then args.from = parse_hex_color(args.from) end
      if args.to then args.to = parse_hex_color(args.to) end
      app.command.ReplaceColor(args)
    elseif name == "convolution" then
      app.command.ConvolutionMatrix(args)
    else
      error("Unknown filter: " .. name)
    end
    if not entry.locked_rects then s.selection:deselect() end
  end)
  return { ok = true, filter = name, layer = layer.name }
end

function __MCP_CALL(id, req_path, resp_path)
  local ok, err = pcall(function()
    local raw = read_file(req_path)
    local req = to_lua(json.decode(raw))
    local method = req.method
    local params = req.params or {}
    local fn = HANDLERS[method]
    if not fn then error("Unknown Lua RPC method: " .. tostring(method)) end
    local res = fn(params)
    write_file(resp_path, json.encode({ ok = true, result = res }))
  end)
  if ok then
    io.write("__MCP_RESP:" .. tostring(id) .. ":OK\n")
  else
    pcall(function()
      write_file(resp_path, json.encode({ ok = false, error = tostring(err) }))
    end)
    local clean_err = tostring(err):gsub("[\r\n]+", " ")
    io.write("__MCP_RESP:" .. tostring(id) .. ":ERR:" .. clean_err .. "\n")
  end
  io.flush()
end

io.write("__MCP_RUNTIME_READY__\n")
io.flush()
