-- Datamodel: Edit, KEIN Playtest offen. Acht Spieler auf einmal, dann geht mehrmals die Hälfte und neue kommen, während der Rest neu einsteigt. Legt dafür kurz ein Skript an, das danach entfernt wird.
-- HARTER TEST: Startet acht Roblox-Fenster gleichzeitig. Mit wenig Arbeitsspeicher SPIELER auf 4 stellen.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local SPIELER = 8
local WECHSEL = 3

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end

local ServerScriptService = game:GetService("ServerScriptService")
local StudioTestService = game:GetService("StudioTestService")
local source = [==[
local StudioTestService = game:GetService("StudioTestService")
if StudioTestService:GetTestArgs() ~= "crashtest-voll" then return end
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local wanted = ANZAHL
local result = { runden = {}, fehler = {} }
game:GetService("LogService").MessageOut:Connect(function(text, kind)
	if kind ~= Enum.MessageType.MessageError then return end
	local short = string.sub(text, 1, 200)
	result.fehler[short] = (result.fehler[short] or 0) + 1
end)
local function waitFor(count)
	local limit = os.clock() + 120
	while #Players:GetPlayers() < count and os.clock() < limit do task.wait(0.2) end
	return #Players:GetPlayers()
end
local function measure(name)
	local sum, worst = 0, 0
	for _ = 1, 90 do
		local delta = RunService.Heartbeat:Wait()
		sum += delta
		worst = math.max(worst, delta)
	end
	table.insert(result.runden, { name = name, spieler = #Players:GetPlayers(), takt = math.round(90 / sum), laengsterRuckMs = math.round(worst * 1000), instanzen = #workspace:GetDescendants() })
end
local ok, problem = pcall(function()
	result.angekommen = waitFor(wanted)
	task.wait(5)
	measure("voller Server")
	for round = 1, WECHSEL do
		local list = Players:GetPlayers()
		local half = math.floor(#list / 2)
		for index, player in list do
			if index <= half then
				player:Kick("Crashtest")
			else
				task.spawn(function() player:LoadCharacterAsync() end)
			end
		end
		task.wait(1)
		StudioTestService:AddPlayers(half)
		local there = waitFor(#list)
		task.wait(3)
		measure(`Wechsel {round}, {there} von {#list} da`)
	end
end)
if not ok then result.problem = tostring(problem) end
StudioTestService:EndTest(HttpService:JSONEncode(result))
]==]
source = string.gsub(source, "ANZAHL", tostring(SPIELER))
source = string.gsub(source, "WECHSEL", tostring(WECHSEL))
local helper = Instance.new("Script")
helper.Name = "CrashtestVoll"
helper.Source = source
helper.Parent = ServerScriptService
local ok, answer = pcall(function() return StudioTestService:ExecuteMultiplayerTestAsync(SPIELER, "crashtest-voll") end)
helper:Destroy()
return if ok then tostring(answer) else "Nicht getestet: " .. tostring(answer)
