-- fmscr.lua: a telemetry screen for black-and-white EdgeTX radios (TX12, Zorro, Boxer, QX7, X9D...)
-- that shows the decoded flight mode and arm state. Course module tx-lua-firmware.
-- SD card: /SCRIPTS/TELEMETRY/fmscr.lua (6 characters at most) and /SCRIPTS/FMCALL/fmdec.lua.
-- Model > Display (Telemetry): Screen 1 -> Script -> fmscr. Colour radios have no telemetry
-- screens: there the same decoder goes into a widget.

local FW = "bf"        -- "bf", "inav", "ap" or "px4"
local AP_STAR = false  -- ArduPilot only: true if RC_OPTIONS has bit 12 (+4096) set

local decode

local function init()
  decode = loadScript("/SCRIPTS/FMCALL/fmdec.lua")().decode
end

local function run(event)
  lcd.clear()
  local v = getValue("FM")
  if type(v) ~= "string" or v == "" then
    lcd.drawText(2, 2, "FM: no telemetry", BLINK)
    return
  end
  local mode, armed, _, fs, note = decode(FW, v, AP_STAR)
  lcd.drawText(2, 2, FW:upper() .. "  raw \"" .. v .. "\"", SMLSIZE)
  lcd.drawText(2, 14, mode, DBLSIZE + (fs and INVERS or 0))
  local st = "arm state ?"
  if armed == true then st = "ARMED" elseif armed == false then st = "DISARMED" end
  lcd.drawText(2, 38, st, MIDSIZE)
  if note then lcd.drawText(2, 55, note, SMLSIZE) end
end

return { init = init, run = run }
