-- Datamodel: Server, im laufenden Playtest. Belegt Stufe für Stufe Arbeitsspeicher. Zeigt, ab wann das Spiel leidet, und ob es sich nach der Freigabe erholt.
-- HARTER TEST: Braucht viel Arbeitsspeicher auf deinem PC. Andere Programme vorher schließen.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local STUFE_MB = 100
local HOECHSTENS_MB = 1500

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end
if not game:GetService("RunService"):IsRunning() then return "Gesperrt: Kein Playtest offen. Im Edit-Datamodel würde das echte Spiel verändert." end

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")

local function rate()
	local sum, worst = 0, 0
	for _ = 1, 45 do
		local delta = RunService.Heartbeat:Wait()
		sum += delta
		worst = math.max(worst, delta)
	end
	return math.round(45 / sum), math.round(worst * 1000)
end

local problems = {}
local connection = game:GetService("LogService").MessageOut:Connect(function(text, kind)
	if kind == Enum.MessageType.MessageError then
		local short = string.sub(text, 1, 200)
		problems[short] = (problems[short] or 0) + 1
	end
end)

local held = {}
local result = { vorherMb = math.round(Stats:GetTotalMemoryUsageMb()), vorher = (rate()), stufen = {} }
for total = STUFE_MB, HOECHSTENS_MB, STUFE_MB do
	local ok, problem = pcall(function()
		for _ = 1, STUFE_MB / 10 do
			local block = buffer.create(10 * 1024 * 1024)
			buffer.fill(block, 0, 1)
			table.insert(held, block)
			task.wait()
		end
	end)
	local speed, worst = rate()
	table.insert(result.stufen, { belegtMb = total, takt = speed, laengsterRuckMs = worst })
	if not ok then result.schluss = tostring(problem) break end
	if speed < 15 then break end
end
table.clear(held)
task.wait(8)
result.nachherMb = math.round(Stats:GetTotalMemoryUsageMb())
result.nachher = (rate())
connection:Disconnect()
result.fehler = problems
return HttpService:JSONEncode(result)
