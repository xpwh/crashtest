-- Datamodel: Server, im laufenden Playtest. Dreht an der Schwerkraft: keine, kaum, zehnfach, nach oben. Danach muss alles wieder stehen.
-- HARTER TEST: Lose Teile und Fahrzeuge können aus der Karte fliegen. Nach dem Stoppen ist alles wieder da.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local WERTE = { 0, 20, 1960, -100 }
local SEKUNDEN = 4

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

local normal = workspace.Gravity
local result = { normal = normal, vorher = (rate()), stufen = {} }
for _, value in WERTE do
	problems = {}
	workspace.Gravity = value
	task.wait(SEKUNDEN)
	local speed, worst = rate()
	workspace.Gravity = normal
	task.wait(3)
	table.insert(result.stufen, { schwerkraft = value, takt = speed, laengsterRuckMs = worst, lebtDanach = alive(), fehler = problems })
end
workspace.Gravity = normal
connection:Disconnect()
result.nachher = (rate())
return HttpService:JSONEncode(result)
