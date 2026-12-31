-- Datamodel: Client, im laufenden Playtest. Verhält sich wie ein Exploiter mit Skriptausführung: feuert alle Remotes gleichzeitig und ohne Pause mit wechselndem Unsinn. Findet fehlende Begrenzung und Prüfung auf dem Server.
-- Vor und nach dem Lauf server.luau (Server) ausführen und vergleichen: Takt, Fehler und deine Werte. Ein auffälliges Remote danach mit remotes.luau und NUR einzeln ansehen.

-- HARTER TEST: Kann den Server überlasten oder zum Absturz bringen, und dein eigener Charakter wird dabei unspielbar.
-- Startet erst, wenn der Besitzer des Spiels im Chat Ja zu genau diesem Test gesagt hat. Dann BESTAETIGT = "JA" und PLATZ = "platz" aus scan.luau eintragen.
local BESTAETIGT = ""
local PLATZ = -1
local NUR = ""
local SEKUNDEN = 20
local GLEICHZEITIG = 50

if not game:GetService("RunService"):IsStudio() then return "Gesperrt: läuft nur in Roblox Studio" end
if BESTAETIGT ~= "JA" then return "Gesperrt: Der Besitzer hat diesen Test noch nicht bestätigt" end
if PLATZ ~= game.PlaceId then return `Gesperrt: PLATZ passt nicht zu diesem Spiel ({game.PlaceId})` end
if pcall(function() game:GetService("DataStoreService"):GetDataStore("crashtest_probe"):GetAsync("x") end) then
	return "Gesperrt: Echte Spielstände sind erreichbar. Erst den Studio-Zugriff auf API-Dienste ausschalten."
end
if not game:GetService("RunService"):IsRunning() then return "Gesperrt: Kein Playtest offen. Dieser Test braucht einen laufenden Client." end

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local player = Players.LocalPlayer or error("Kein LocalPlayer, läuft nur im Client-Datamodel")

local payloads = {
	table.pack(),
	table.pack(-1, -1),
	table.pack(1e15, 1e15),
	table.pack(0 / 0, math.huge),
	table.pack(string.rep("W", 20000)),
	table.pack(true, "x", Vector3.new(0 / 0, 1e9, 0)),
	table.pack({ Price = -1, Amount = 1e9, Damage = 1e9 }),
	table.pack(workspace, player),
	table.pack(player.Character, 1e9),
}

local places = { game:GetService("ReplicatedStorage"), workspace, player, game:GetService("Lighting") }
local events, functions = {}, {}
for _, place in places do
	for _, item in place:GetDescendants() do
		local chat = item:FindFirstAncestor("DefaultChatSystemChatEvents")
		if chat or not string.find(item:GetFullName(), NUR, 1, true) then continue end
		if item:IsA("RemoteEvent") or item:IsA("UnreliableRemoteEvent") then table.insert(events, item)
		elseif item:IsA("RemoteFunction") then table.insert(functions, item) end
	end
end

local function values()
	local list = {}
	for _, item in player:GetDescendants() do
		if item:IsA("ValueBase") and not item:FindFirstAncestorOfClass("PlayerGui") then list[item:GetFullName()] = tostring((item :: any).Value) end
	end
	for name, value in player:GetAttributes() do list["Attribut " .. name] = tostring(value) end
	local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if humanoid then list["Leben"] = tostring(humanoid.Health) list["Tempo"] = tostring(humanoid.WalkSpeed) list["Sprung"] = tostring(humanoid.JumpPower) end
	return list
end
local function spot()
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	return if root then root.Position else nil
end

local result = { remotes = #events, remoteFunktionen = #functions, gesendet = 0 }
if #events == 0 and #functions == 0 then result.offen = "Das Spiel hat keine Remotes" return HttpService:JSONEncode(result) end
result.vorher = values()
local startSpot = spot()

-- Jede RemoteFunction zuerst einmal, mit Zeitlimit: eine, die den Server hängen lässt, blockiert sonst die Flut.
result.rfAntworten = {}
for _, rf in functions do
	local answer = "keine Antwort nach 3 s"
	task.spawn(function()
		local ok, text = pcall(function() return rf:InvokeServer(table.unpack(payloads[7], 1, payloads[7].n)) end)
		answer = if ok then "ok" else tostring(text)
	end)
	local limit = os.clock() + 3
	while answer == "keine Antwort nach 3 s" and os.clock() < limit do task.wait() end
	if answer ~= "ok" then result.rfAntworten[rf:GetFullName()] = answer end
end

local sent = 0
local stop = os.clock() + SEKUNDEN
local function worker(seed)
	local pick = seed
	while os.clock() < stop do
		local remote = events[(pick % #events) + 1]
		local payload = payloads[(pick % #payloads) + 1]
		pcall(function() remote:FireServer(table.unpack(payload, 1, payload.n)) end)
		sent += 1
		pick += 1
		if sent % 200 == 0 then task.wait() end
	end
end
if #events > 0 then
	local workers = {}
	for index = 1, GLEICHZEITIG do table.insert(workers, task.spawn(worker, index)) end
	while os.clock() < stop do task.wait(0.2) end
	task.wait(1)
end
result.gesendet = sent

result.nachher = values()
result.geaendert = {}
for name, before in result.vorher do
	if result.nachher[name] ~= before then table.insert(result.geaendert, `{name}: {before} -> {result.nachher[name]}`) end
end
local endSpot = spot()
result.charakterLebt = endSpot ~= nil
result.verschoben = if startSpot and endSpot then math.round((endSpot - startSpot).Magnitude) else -1
return HttpService:JSONEncode(result)
