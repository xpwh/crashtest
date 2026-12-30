-- Datamodel: Server, im laufenden Playtest. Vor und nach jedem Angriff ausführen und vergleichen.
-- SEIT: "zeit" aus dem vorigen Aufruf, damit nur neue Fehler erscheinen.
local SEIT = 0

local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")

local worst, sum = 0, 0
for _ = 1, 120 do
	local delta = RunService.Heartbeat:Wait()
	worst = math.max(worst, delta)
	sum += delta
end

local players = {}
for _, player in Players:GetPlayers() do
	local values = {}
	for _, item in player:GetDescendants() do
		if item:IsA("ValueBase") then values[item:GetFullName()] = tostring((item :: any).Value) end
	end
	for name, value in player:GetAttributes() do values["Attribut " .. name] = tostring(value) end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		values["Leben"] = tostring(humanoid.Health)
		values["Tempo"] = tostring(humanoid.WalkSpeed)
	end
	players[player.Name] = values
end

local errors = {}
for _, entry in LogService:GetLogHistory() do
	if (entry.timestamp or 0) >= SEIT and entry.messageType == Enum.MessageType.MessageError then
		errors[entry.message] = (errors[entry.message] or 0) + 1
	end
end

return HttpService:JSONEncode({
	zeit = os.time(),
	takt = math.round(120 / sum),
	laengsterRuckMs = math.round(worst * 1000),
	speicherMb = math.round(Stats:GetTotalMemoryUsageMb()),
	instanzen = #workspace:GetDescendants(),
	spieler = players,
	fehler = errors,
})
