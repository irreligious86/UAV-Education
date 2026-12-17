-- fmcall.lua: an EdgeTX function script that beeps on arm, disarm, failsafe, mode change and
-- telemetry loss, for Betaflight, INAV, ArduPilot or PX4. Course module tx-lua-firmware.
-- SD card: /SCRIPTS/FUNCTIONS/fmcall.lua and /SCRIPTS/FMCALL/fmdec.lua.
-- Model > Special Functions: <switch> -> Lua Script -> fmcall. Switch ON: sounds; OFF: tracks quietly.
-- Works on black-and-white and colour radios (EdgeTX 2.12 Lua API: getValue, playTone, playHaptic).

local FW = "bf"        -- "bf", "inav", "ap" or "px4": the firmware of this model
local AP_STAR = false  -- ArduPilot only: true if RC_OPTIONS has bit 12 (+4096) set

local decode
local seen, lost = false, false
local pMode, pArmed, pFs

local function init()
  decode = loadScript("/SCRIPTS/FMCALL/fmdec.lua")().decode
end

local function poll(loud)
  local v = getValue("FM")           -- a string with telemetry, 0 without it
  if type(v) ~= "string" or v == "" then
    if seen and not lost then
      lost = true
      if loud then playHaptic(400, 100); playHaptic(400, 0) end
    end
    return
  end
  lost = false
  local mode, armed, _, fs = decode(FW, v, AP_STAR)
  if loud and seen then
    if fs and not pFs then
      playTone(400, 600, 100); playHaptic(600, 0)            -- failsafe
    elseif armed == true and pArmed == false then
      playTone(1800, 150, 0)                                 -- armed
    elseif armed == false and pArmed == true then
      playTone(900, 120, 80); playTone(900, 120, 0)          -- disarmed
    elseif mode ~= pMode and armed ~= false then
      playTone(1300, 60, 0)                                  -- mode change in the air
    end
  end
  pMode, pArmed, pFs, seen = mode, armed, fs, true
end

return {
  init = init,
  run = function() poll(true) end,         -- while the special function's switch is ON
  background = function() poll(false) end, -- while it is OFF: keep the state, no sound
}
