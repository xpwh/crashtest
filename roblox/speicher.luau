-- Datamodel: Server, im laufenden Playtest. Der Studio-Zugriff auf API-Dienste muss AUS sein: Dann scheitert jeder DataStore-Aufruf, wie bei einem echten Ausfall.
local SEKUNDEN = 20

local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local RunService = game:GetService("RunService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

if pcall(function() DataStoreService:GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Nicht getestet: Die DataStores antworten. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end

local function values()
	local list = {}
	for _, item in player:GetDescendants() do
		if item:IsA("ValueBase") and not item:FindFirstAncestorOfClass("PlayerGui") and not item:FindFirstAncestorOfClass("Backpack") then
			list[item:GetFullName()] = tostring((item :: any).Value)
		end
	end
	for name, value in player:GetAttributes() do list["Attribut " .. name] = tostring(value) end
	return list
end
local function ready(limit)
	local stop = os.clock() + limit
	while os.clock() < stop do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return humanoid end
		task.wait(0.1)
	end
	return nil
end

-- Wer nach einem Fehler sofort neu fragt, macht einen Ausfall schlimmer. Deshalb zählen die Meldungen je Zeitabschnitt.
local messages, total = {}, 0
local connection = LogService.MessageOut:Connect(function(text, kind)
	if kind ~= Enum.MessageType.MessageError and kind ~= Enum.MessageType.MessageWarning then return end
	total += 1
	local short = string.sub(text, 1, 200)
	messages[short] = (messages[short] or 0) + 1
end)

local result = { charakterDa = ready(10) ~= nil, vorher = values(), meldungenJeAbschnitt = {}, verschwunden = {} }
for _ = 1, 4 do
	local before = total
	task.wait(SEKUNDEN / 4)
	table.insert(result.meldungenJeAbschnitt, total - before)
end

local humanoid = ready(1)
if humanoid then
	humanoid.Health = 0
	task.wait(1)
	result.lebtWieder = ready(20) ~= nil
	task.wait(1)
end
result.nachher = values()
for name, value in result.vorher do
	if result.nachher[name] == nil then table.insert(result.verschwunden, name .. " war " .. value) end
end
local sum = 0
for _ = 1, 60 do sum += RunService.Heartbeat:Wait() end
result.takt = math.round(60 / sum)
connection:Disconnect()
result.meldungen = messages
return HttpService:JSONEncode(result)
