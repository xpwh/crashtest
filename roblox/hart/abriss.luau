-- Datamodel: Server, im laufenden Playtest. Löscht Welle für Welle zufällige Teile der Karte. Stürzt das Spiel ab, oder können Spieler weiter einsteigen?
-- HARTER TEST: Zerstört die Karte im laufenden Playtest. Nach dem Stoppen ist sie wieder da. Nie im Edit-Datamodel ausführen.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local WELLEN = 5
local ANTEIL = 0.1

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end
if not game:GetService("RunService"):IsRunning() then return "Gesperrt: Kein Playtest offen. Im Edit-Datamodel würde das echte Spiel verändert." end

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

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

local random = Random.new(1)
local result = { wellen = {}, haengt = false }
for wave = 1, WELLEN do
	local list = {}
	for index, item in workspace:GetDescendants() do
		if index % 5000 == 0 then task.wait() end
		local model = item:FindFirstAncestorWhichIsA("Model")
		local living = model and model:FindFirstChildOfClass("Humanoid")
		if (item:IsA("BasePart") or item:IsA("Model")) and not item:IsA("Terrain") and not living and not item:FindFirstChildOfClass("Humanoid") then table.insert(list, item) end
	end
	random:Shuffle(list)
	problems = {}
	local names = {}
	for index = 1, math.ceil(#list * ANTEIL) do
		local item = list[index]
		if not item or not item.Parent then continue end
		if #names < 15 then table.insert(names, item:GetFullName()) end
		item:Destroy()
	end
	task.wait(3)
	local ok = pcall(function() player:LoadCharacterAsync() end)
	local lives = ok and alive()
	table.insert(result.wellen, { welle = wave, uebrig = #list, beispiele = names, steigtNochEin = lives, fehler = problems })
	if not lives then result.haengt = true break end
end
connection:Disconnect()
return HttpService:JSONEncode(result)
