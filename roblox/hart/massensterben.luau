-- Datamodel: Server, im laufenden Playtest. Tötet zehnmal hintereinander alles, was lebt: Spieler, Gegner und Figuren im selben Moment.
-- HARTER TEST: Figuren, die das Spiel nicht selbst neu erzeugt, sind bis zum Ende des Playtests weg.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local RUNDEN = 10

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end
if not game:GetService("RunService"):IsRunning() then return "Gesperrt: Kein Playtest offen. Im Edit-Datamodel würde das echte Spiel verändert." end

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function rate()
	local sum, worst = 0, 0
	for _ = 1, 45 do
		local delta = RunService.Heartbeat:Wait()
		sum += delta
		worst = math.max(worst, delta)
	end
	return math.round(45 / sum), math.round(worst * 1000)
end

local function alive()
	local limit = os.clock() + 25
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return true end
		task.wait(0.1)
	end
	return false
end

local problems = {}
local connection = game:GetService("LogService").MessageOut:Connect(function(text, kind)
	if kind == Enum.MessageType.MessageError then
		local short = string.sub(text, 1, 200)
		problems[short] = (problems[short] or 0) + 1
	end
end)

local result = { vorher = (rate()), runden = {}, haengt = false }
for round = 1, RUNDEN do
	problems = {}
	local killed = 0
	for _, item in workspace:GetDescendants() do
		if item:IsA("Humanoid") and item.Health > 0 then
			item.Health = 0
			killed += 1
		end
	end
	task.wait(1)
	local lives = alive()
	local speed, worst = rate()
	table.insert(result.runden, { runde = round, gestorben = killed, takt = speed, laengsterRuckMs = worst, instanzen = #workspace:GetDescendants(), fehler = problems })
	if not lives then result.haengt = true break end
end
connection:Disconnect()
return HttpService:JSONEncode(result)
