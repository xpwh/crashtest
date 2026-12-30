-- Datamodel: Edit, KEIN Playtest offen. Startet einen echten Test mit mehreren Spielern und legt dafür kurz ein Skript an, das danach entfernt wird.
local SPIELER = 4

local ServerScriptService = game:GetService("ServerScriptService")
local StudioTestService = game:GetService("StudioTestService")
local source = [==[
local StudioTestService = game:GetService("StudioTestService")
if StudioTestService:GetTestArgs() ~= "crashtest" then return end
local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local wanted = ANZAHL
local result = { phasen = {} }
local function measure(name)
	local sum, worst = 0, 0
	for _ = 1, 90 do local delta = RunService.Heartbeat:Wait() sum += delta worst = math.max(worst, delta) end
	table.insert(result.phasen, { name = name, spieler = #Players:GetPlayers(), takt = math.round(90 / sum), laengsterRuckMs = math.round(worst * 1000), instanzen = #workspace:GetDescendants() })
end
local ok, problem = pcall(function()
	local limit = os.clock() + 60
	while #Players:GetPlayers() < wanted and os.clock() < limit do task.wait(0.2) end
	task.wait(4)
	measure("alle da")
	for _ = 1, 15 do
		for _, player in Players:GetPlayers() do if player.Character then player.Character:PivotTo(CFrame.new(0, 30, 0)) end end
		task.wait(0.2)
	end
	measure("alle auf einem Fleck")
	for _ = 1, 3 do
		for _, player in Players:GetPlayers() do
			local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			if humanoid then humanoid.Health = 0 end
		end
		task.wait(0.3)
		for _, player in Players:GetPlayers() do task.spawn(function() player:LoadCharacterAsync() end) end
		task.wait(1.5)
	end
	measure("alle sterben gleichzeitig")
	for index, player in Players:GetPlayers() do if index % 2 == 0 then player:Kick("Crashtest") end end
	task.wait(2)
	measure("die Hälfte geht")
end)
if not ok then result.problem = tostring(problem) end
result.fehler = {}
for _, entry in LogService:GetLogHistory() do
	if entry.messageType == Enum.MessageType.MessageError then result.fehler[entry.message] = (result.fehler[entry.message] or 0) + 1 end
end
StudioTestService:EndTest(HttpService:JSONEncode(result))
]==]

local helper = Instance.new("Script")
helper.Name = "CrashtestMehrspieler"
helper.Source = string.gsub(source, "ANZAHL", tostring(SPIELER))
helper.Parent = ServerScriptService
local ok, answer = pcall(function() return StudioTestService:ExecuteMultiplayerTestAsync(SPIELER, "crashtest") end)
helper:Destroy()
return if ok then tostring(answer) else "Nicht getestet: " .. tostring(answer)
