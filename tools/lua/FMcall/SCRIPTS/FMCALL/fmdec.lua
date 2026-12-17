-- fmdec.lua: decode the CRSF flight-mode string (EdgeTX sensor FM) for each flight firmware.
-- Course module tx-lua-firmware. Lives at /SCRIPTS/FMCALL/fmdec.lua on the radio's SD card;
-- fmcall.lua loads it with loadScript().
--
-- decode(fw, s, apStar) returns five values:
--   mode   the mode name without the arm-state suffix and without trailing spaces
--   armed  true / false, or nil when the string cannot tell
--   ready  true / false when disarmed, otherwise nil
--   fs     true when the string itself says failsafe
--   note   a short text for the screen, or nil
-- fw is "bf" (Betaflight), "inav", "ap" (ArduPilot) or "px4".
-- apStar: true when ArduPilot has RC_OPTIONS bit 12 (+4096) set, so a disarmed mode ends in "*".
-- Strings checked against: Betaflight 2025.12.5 and 2026.12.2, INAV 9.1.0, ArduPilot Copter-4.7.3,
-- PX4 v1.18.0 (telemetry/crsf.c, AP_CRSF_Telem.cpp, crsf_rc/CrsfRc.cpp).

local M = {}

local function decode(fw, s, apStar)
  if type(s) ~= "string" or s == "" then return nil end
  if fw == "bf" then
    -- Failsafe gets no suffix, and "!FS!" already ends in "!": test it before the suffix.
    if s == "!FS!" then return s, nil, nil, true, "failsafe" end
    local c = s:sub(-1)
    if c == "*" then return s:sub(1, -2), false, true, false, "ready to arm" end
    if c == "!" then return s:sub(1, -2), false, false, false, "arming disabled" end
    if c == "?" then return s:sub(1, -2), false, true, false, "GPS rescue not ready" end
    return s, true, nil, false, nil
  elseif fw == "inav" then
    -- Disarmed INAV sends one of three words instead of the mode, with no suffix.
    if s == "OK" then return s, false, true, false, "ready to arm" end
    if s == "!ERR" then return s, false, false, false, "arming disabled" end
    if s == "WAIT" then return s, false, false, false, "waiting for GPS" end
    return s, true, nil, s == "!FS!", nil
  elseif fw == "ap" then
    -- name4() of the mode, e.g. "LOIT" or "RTL " (trailing space); "*" only when disarmed and bit 12 set.
    local star = s:sub(-1) == "*"
    local mode = (star and s:sub(1, -2) or s):gsub("%s+$", "")
    if not apStar then return mode, nil, nil, false, nil end
    if star then return mode, false, nil, false, "disarmed" end
    return mode, true, nil, false, nil
  elseif fw == "px4" then
    -- Full words ("Position", "Return"), no arm state.
    return s, nil, nil, false, nil
  end
  return s, nil, nil, false, "unknown firmware"
end

M.decode = decode
return M
