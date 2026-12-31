-- Datamodel: Server, im laufenden Playtest. Lässt immer mehr lose Teile fallen, bis der Server einbricht, räumt auf und prüft, ob er sich erholt.
-- HARTER TEST: Studio kann dabei hängen oder abstürzen. Vorher speichern.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local WELLE = 500
local HOECHSTENS = 12000
local ENDE_BEI_TAKT = 15

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end
if not game:GetService("RunService"):IsRunning() then return "Gesperrt: Kein Playtest offen. Im Edit-Datamodel würde das echte Spiel verändert." end

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")

local function rate()
	local sum, worst = 0, 0
	for _ = 1, 45 do
		local delta = RunService.Heartbeat:Wait()
		sum += delta
		worst = math.max(worst, delta)
	end
	return math.round(45 / sum), math.round(worst * 1000)
end

local spawn = workspace:FindFirstChildWhichIsA("SpawnLocation", true)
local center = if spawn then spawn.Position else Vector3.zero
local folder = Instance.new("Folder")
folder.Name = "CrashtestTeileflut"
folder.Parent = workspace
local random = Random.new(1)
local result = { vorher = (rate()), wellen = {}, eingebrochenBei = 0 }
for total = WELLE, HOECHSTENS, WELLE do
	for index = 1, WELLE do
		local part = Instance.new("Part")
		part.Size = Vector3.one * random:NextNumber(1, 4)
		part.Position = center + Vector3.new(random:NextNumber(-60, 60), random:NextNumber(40, 120), random:NextNumber(-60, 60))
		part.Parent = folder
		if index % 100 == 0 then task.wait() end
	end
	local speed, worst = rate()
	table.insert(result.wellen, { teile = total, takt = speed, laengsterRuckMs = worst })
	if speed < ENDE_BEI_TAKT or worst > 3000 then result.eingebrochenBei = total break end
end
folder:Destroy()
task.wait(5)
result.nachher = (rate())
return HttpService:JSONEncode(result)
