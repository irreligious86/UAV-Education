-- Test harness for FMcall (tools/lua/FMcall) on desktop Lua 5.3. Course module tx-lua-firmware.
-- Part 1 checks fmdec.decode() against strings that each firmware really sends.
-- Part 2 replays telemetry sessions through fmcall.lua and prints the sounds it would play.
-- Usage (from tools/lua): lua5.3 fm_harness.lua [FMcall]
-- Exit code 0 when every decoder case passes.

local root = (arg[1] or "FMcall"):gsub("/$", "")

-- EdgeTX stubs -------------------------------------------------------------------------------
local now, fm = 0, 0
local log = {}
function getTime() return now end
function getValue(name) if name == "FM" then return fm end return 0 end
function playTone(f, d, p) log[#log + 1] = string.format("tone %d Hz %d ms", f, d) end
function playHaptic(d, p) log[#log + 1] = string.format("haptic %d ms", d) end
function loadScript(path) return assert(loadfile(root .. path)) end

-- Part 1: decoder table ---------------------------------------------------------------------
local decode = loadScript("/SCRIPTS/FMCALL/fmdec.lua")().decode
local N = nil
local cases = {
  -- fw,   string,   apStar, mode,    armed, ready, fs
  { "bf",  "ACRO",   false, "ACRO",  true,  N,     false },
  { "bf",  "ANGL*",  false, "ANGL",  false, true,  false },
  { "bf",  "ACRO!",  false, "ACRO",  false, false, false },
  { "bf",  "HOR?",   false, "HOR",   false, true,  false },
  { "bf",  "!FS!",   false, "!FS!",  N,     N,     true  },
  { "bf",  "RTH",    false, "RTH",   true,  N,     false },
  { "bf",  "AIR",    false, "AIR",   true,  N,     false },
  { "inav","OK",     false, "OK",    false, true,  false },
  { "inav","!ERR",   false, "!ERR",  false, false, false },
  { "inav","WAIT",   false, "WAIT",  false, false, false },
  { "inav","ANGL",   false, "ANGL",  true,  N,     false },
  { "inav","!FS!",   false, "!FS!",  true,  N,     true  },
  { "inav","WRTH",   false, "WRTH",  true,  N,     false },
  { "inav","CRUZ",   false, "CRUZ",  true,  N,     false },
  { "ap",  "LOIT",   false, "LOIT",  N,     N,     false },
  { "ap",  "RTL ",   false, "RTL",   N,     N,     false },
  { "ap",  "STAB*",  true,  "STAB",  false, N,     false },
  { "ap",  "STAB",   true,  "STAB",  true,  N,     false },
  { "ap",  "RTL *",  true,  "RTL",   false, N,     false },
  { "px4", "Position", false, "Position", N, N,   false },
  { "px4", "Return", false, "Return", N,    N,     false },
  { "bf",  "",       false, N,       N,     N,     N     },
}
local fails = 0
for i, c in ipairs(cases) do
  local mode, armed, ready, fs = decode(c[1], c[2], c[3])
  local ok = mode == c[4] and armed == c[5] and ready == c[6] and fs == c[7]
  if not ok then fails = fails + 1 end
  print(string.format("%2d %-4s %-10s -> mode=%-9s armed=%-5s ready=%-5s fs=%-5s %s", i, c[1],
    string.format("%q", c[2]), tostring(mode), tostring(armed), tostring(ready), tostring(fs),
    ok and "ok" or "FAIL"))
end
print(string.format("decoder: %d of %d cases pass", #cases - fails, #cases))

-- Part 2: sessions through fmcall.lua -------------------------------------------------------
local src = assert(io.open(root .. "/SCRIPTS/FUNCTIONS/fmcall.lua")):read("a")
local maxInstr = 0
local function session(title, fw, apStar, steps)
  local code = src:gsub('local FW = "bf"', 'local FW = "' .. fw .. '"', 1)
                  :gsub("local AP_STAR = false", "local AP_STAR = " .. tostring(apStar), 1)
  local S = assert(load(code, "@fmcall.lua"))()
  S.init()
  print(title)
  for _, st in ipairs(steps) do
    now, fm = now + 100, st[1]
    log = {}
    local count = 0
    debug.sethook(function()
      if debug.getinfo(2, "S").source:find("fmcall.lua", 1, true) or
         debug.getinfo(2, "S").source:find("fmdec.lua", 1, true) then count = count + 1 end
    end, "", 1)
    if st[2] == "off" then S.background() else S.run() end
    debug.sethook()
    if count > maxInstr then maxInstr = count end
    print(string.format("  %-4s FM=%-11s %s", st[2] or "on", type(fm) == "string" and string.format("%q", fm) or "0",
      #log > 0 and table.concat(log, ", ") or "-"))
  end
end

session("Betaflight:", "bf", false, {
  { 0 }, { "ACRO!" }, { "ANGL*" }, { "ANGL" }, { "ACRO" }, { "!FS!" }, { "ACRO" }, { "ACRO*" }, { 0 }, { "ACRO*" },
})
session("Betaflight, switch OFF while arming, then ON:", "bf", false, {
  { "ANGL*", "off" }, { "ANGL", "off" }, { "ANGL" }, { "ACRO" },
})
session("INAV:", "inav", false, {
  { "WAIT" }, { "OK" }, { "ANGL" }, { "RTH" }, { "!FS!" }, { "RTH" }, { "OK" },
})
session("ArduPilot, RC_OPTIONS bit 12 off:", "ap", false, {
  { "STAB" }, { "LOIT" }, { "RTL " }, { "LAND" },
})
session("ArduPilot, RC_OPTIONS bit 12 on:", "ap", true, {
  { "STAB*" }, { "STAB" }, { "RTL " }, { "LAND" }, { "LAND*" },
})
session("PX4:", "px4", false, {
  { "Position" }, { "Mission" }, { "Return" }, { 0 },
})
print(string.format("max VM instructions per call (fmcall.lua + fmdec.lua): %d", maxInstr))

-- Part 3: the black-and-white telemetry screen fmscr.lua on 128x64 -------------------------
SMLSIZE, MIDSIZE, DBLSIZE, INVERS, BLINK = 0x01, 0x02, 0x04, 0x08, 0x10
LCD_W, LCD_H = 128, 64
local function fl(f)
  local t = {}
  for _, p in ipairs({ { 1, "SML" }, { 2, "MID" }, { 4, "DBL" }, { 8, "INVERS" }, { 16, "BLINK" } }) do
    if f & p[1] ~= 0 then t[#t + 1] = p[2] end
  end
  return #t > 0 and table.concat(t, "|") or "STD"
end
lcd = {
  clear = function() end,
  drawText = function(x, y, t, f) log[#log + 1] = string.format("(%d,%d) %s %s", x, y, fl(f or 0), t) end,
}
local scr = assert(io.open(root .. "/SCRIPTS/TELEMETRY/fmscr.lua")):read("a")
for _, c in ipairs({ { "bf", "ACRO!" }, { "bf", "!FS!" }, { "inav", "WAIT" }, { "ap", "RTL " }, { "px4", "Position" }, { "bf", 0 } }) do
  local S = assert(load(scr:gsub('local FW = "bf"', 'local FW = "' .. c[1] .. '"', 1), "@fmscr.lua"))()
  S.init(); fm = c[2]; log = {}
  S.run(0)
  print(string.format("fmscr %-4s FM=%-10s | %s", c[1], type(fm) == "string" and string.format("%q", fm) or "0",
    table.concat(log, " | ")))
end
os.exit(fails == 0 and 0 or 1)
