-- Datamodel: Server, im laufenden Playtest. Wechselt Werkzeuge hektisch, lässt den Spieler mit Werkzeug in der Hand sterben und zählt nach.
local RUNDEN = 5

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function ready()
	local limit = os.clock() + 15
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 and player:FindFirstChildOfClass("Backpack") then return humanoid end
		task.wait(0.1)
	end
	return nil
end
local function tools()
	local list = {}
	for _, place in { player:FindFirstChildOfClass("Backpack") or false, player.Character or false } do
		if not place then continue end
		for _, item in place:GetChildren() do
			if item:IsA("Tool") then table.insert(list, item) end
		end
	end
	return list
end
local function names()
	local counts = {}
	for _, tool in tools() do counts[tool.Name] = (counts[tool.Name] or 0) + 1 end
	return counts
end

local result = { runden = {}, haengt = false, doppeltInDerHand = 0 }
if not ready() then result.haengt = true return HttpService:JSONEncode(result) end
task.wait(1)
result.vorher = names()
if #tools() == 0 then result.offen = "Der Spieler hat keine Werkzeuge" return HttpService:JSONEncode(result) end

for round = 1, RUNDEN do
	local humanoid = ready()
	if not humanoid then result.haengt = true break end
	for _ = 1, 10 do
		for _, tool in tools() do
			if humanoid.Health <= 0 then break end
			humanoid:EquipTool(tool)
			if round % 2 == 0 then task.wait() end
		end
		local held = 0
		for _, item in humanoid.Parent and humanoid.Parent:GetChildren() or {} do
			if item:IsA("Tool") then held += 1 end
		end
		if held > 1 then result.doppeltInDerHand += 1 end
		humanoid:UnequipTools()
	end
	local last = tools()[1]
	if last then humanoid:EquipTool(last) end
	task.wait(0.1)
	humanoid.Health = 0
	task.wait(0.5)
	if not ready() then result.haengt = true break end
	task.wait(1)
	table.insert(result.runden, names())
end
return HttpService:JSONEncode(result)
