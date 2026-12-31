-- Datamodel: Server, im laufenden Playtest. Hält den Server kurz an, wie bei einem echten Aussetzer, und prüft, ob das Spiel sich danach fängt.
local AUSSETZER = { 0.25, 0.5, 1, 2 }

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local function rate()
	local sum = 0
	for _ = 1, 60 do sum += RunService.Heartbeat:Wait() end
	return math.round(60 / sum)
end
local function roots()
	local list = {}
	for _, player in Players:GetPlayers() do
		local character = player.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if root then list[player.Name] = root.Position end
	end
	return list
end
local loose = {}
for _, item in workspace:GetDescendants() do
	if #loose >= 500 then break end
	local model = item:FindFirstAncestorWhichIsA("Model")
	if item:IsA("BasePart") and not item.Anchored and not (model and model:FindFirstChildOfClass("Humanoid")) then table.insert(loose, item) end
end

local result = { taktVorher = rate(), aussetzer = {} }
for _, length in AUSSETZER do
	local before, spots = roots(), {}
	for index, part in loose do spots[index] = part.Position end
	local start = os.clock()
	while os.clock() - start < length do end -- absichtlich ohne wait: nichts anderes läuft in dieser Zeit
	task.wait(1.5)
	local entry = { sekunden = length, takt = rate(), versetzt = {}, verschwunden = 0, verrutscht = 0 }
	local after = roots()
	for name, position in before do
		local now = after[name]
		if not now then
			table.insert(entry.versetzt, name .. ": Charakter weg")
		elseif (now - position).Magnitude > 20 then
			table.insert(entry.versetzt, `{name}: {math.round((now - position).Magnitude)} Studs`)
		end
	end
	for index, part in loose do
		if not part:IsDescendantOf(workspace) then
			entry.verschwunden += 1
		elseif (part.Position - spots[index]).Magnitude > 10 then
			entry.verrutscht += 1
		end
	end
	table.insert(result.aussetzer, entry)
end
return HttpService:JSONEncode(result)
