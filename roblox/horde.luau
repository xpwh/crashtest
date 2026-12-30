-- Datamodel: Server, im laufenden Playtest. Steigert die Menge, bis der Servertakt einbricht, und räumt danach auf.
-- VORLAGE: Pfad eines Gegners, etwa "ServerStorage.Zombie". Leer = einfache Physikteile.
local VORLAGE = ""
local STUFEN = { 25, 50, 100, 200, 400, 800 }
local GRENZE = 45

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local template
if VORLAGE == "" then
	template = Instance.new("Part")
	template.Size = Vector3.new(3, 3, 3)
else
	template = game
	for _, name in string.split(VORLAGE, ".") do template = template:FindFirstChild(name) or error("Vorlage nicht gefunden: " .. VORLAGE) end
end
local function rate()
	local sum = 0
	for _ = 1, 60 do sum += RunService.Heartbeat:Wait() end
	return math.round(60 / sum)
end

local player = game:GetService("Players"):GetPlayers()[1]
local center = if player and player.Character then player.Character:GetPivot().Position else Vector3.new(0, 20, 0)
local before = #workspace:GetDescendants()
local result = { vorlage = if VORLAGE == "" then "Physikteile" else VORLAGE, taktVorher = rate(), stufen = {}, haelt = 0 }
local folder = Instance.new("Folder")
folder.Name = "CrashtestHorde"
folder.Parent = workspace

local ok, problem = pcall(function()
	local count = 0
	for _, goal in STUFEN do
		while count < goal do
			count += 1
			local copy = template:Clone()
			local angle = count * 2.4
			local spot = center + Vector3.new(math.cos(angle), 0, math.sin(angle)) * (15 + math.sqrt(count) * 4) + Vector3.new(0, 15, 0)
			if copy:IsA("Model") then copy:PivotTo(CFrame.new(spot)) else copy.Position = spot end
			copy.Parent = folder
			if count % 10 == 0 then task.wait() end
		end
		task.wait(1.5)
		local now = rate()
		table.insert(result.stufen, { menge = goal, takt = now })
		if now < GRENZE then break end
		result.haelt = goal
	end
end)
folder:Destroy()
if VORLAGE == "" then template:Destroy() end
if not ok then result.fehler = tostring(problem) end
task.wait(3)
result.taktDanach = rate()
result.uebrigGeblieben = #workspace:GetDescendants() - before
return HttpService:JSONEncode(result)
