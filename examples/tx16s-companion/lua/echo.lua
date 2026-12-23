-- echo.lua (EdgeTX tool script): bench test of the AUX serial link before the ESP32 is connected.
-- Copy to /SCRIPTS/TOOLS/echo.lua on the SD card; AUX1 in Lua mode at 115200 (Hardware page).
-- ENTER sends one 210-character test line; the other end (picocom loopback or the ESP32) sends it back.
-- The screen shows OK when the same line came back, or what went wrong. EXIT leaves the tool.
-- Every screen line is at most 21 characters, so it fits a 128x64 black-and-white screen.
local toolName = "TNS|Serial echo|TNE"

local LINE = string.rep("0123456789", 21) .. "\n"   -- 210 characters + newline
local TIMEOUT = 200                                  -- getTime() ticks of 10 ms: 2 s

local rx, sentAt = "", nil
local status, detail = "ENTER: send line", ""

local function check()
  if rx == LINE then
    return "OK", string.format("%d of %d back", #rx, #LINE)
  end
  local n = 0
  while n < #rx and n < #LINE and rx:byte(n + 1) == LINE:byte(n + 1) do n = n + 1 end
  return "MISMATCH", string.format("got %d, diff at %d", #rx, n + 1)
end

local function poll()
  local s = serialRead()             -- up to and including the first newline; "" when nothing new
  while s ~= "" do
    rx = rx .. s
    if rx:sub(-1) == "\n" then
      status, detail = check()
      sentAt = nil
      return
    end
    s = serialRead()
  end
  if sentAt and getTime() - sentAt > TIMEOUT then
    status, detail, sentAt = "NO REPLY in 2 s", string.format("got %d chars", #rx), nil
  end
end

local function init() end

local function run(event)
  if event == EVT_VIRTUAL_EXIT then return 1 end
  if event == EVT_VIRTUAL_ENTER then
    while serialRead() ~= "" do end  -- drop anything left from an earlier try
    rx, sentAt, status, detail = "", getTime(), "waiting...", ""
    serialWrite(LINE)
  end
  if sentAt then poll() end
  lcd.clear()
  lcd.drawText(1, 1, "Serial echo 115200", 0)
  lcd.drawText(1, 20, status, 0)
  lcd.drawText(1, 32, detail, 0)
  return 0
end

return { init = init, run = run }
