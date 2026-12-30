-- Datamodel: Client, im laufenden Playtest. Tut, was Exploiter mit ihrem eigenen Client dürfen. Danach mit server.luau vergleichen, was der Server geglaubt hat.
local HttpService = game:GetService("HttpService")
local player = game:GetService("Players").LocalPlayer
local character = player.Character or player.CharacterAdded:Wait()
local humanoid = character:WaitForChild("Humanoid")
local root = character:WaitForChild("HumanoidRootPart")
local home = root.CFrame
local result = {}

local function stats()
	local values = {}
	local board = player:FindFirstChild("leaderstats")
	for _, item in board and board:GetChildren() or {} do
		if item:IsA("ValueBase") then values[item.Name] = (item :: any).Value end
	end
	local backpack = player:FindFirstChildOfClass("Backpack")
	values["Werkzeuge"] = backpack and #backpack:GetChildren() or 0
	return values
end
local function try(name, run)
	local before = stats()
	local ok, info = pcall(run)
	task.wait(1)
	result[name] = { ok = ok, info = if ok then info else tostring(info), vorher = before, nachher = stats() }
	if root.Parent and humanoid.Health > 0 then root.CFrame = home end
	task.wait(0.3)
end

try("tempo", function()
	local speed, from = humanoid.WalkSpeed, root.Position
	humanoid.WalkSpeed = 200
	humanoid:MoveTo(from + Vector3.new(300, 0, 0))
	task.wait(2)
	humanoid.WalkSpeed = speed
	return `{math.round((root.Position - from).Magnitude)} Studs in 2 s`
end)
try("teleport", function()
	local goal = home + Vector3.new(400, 80, 400)
	root.CFrame = goal
	task.wait(0.5)
	return if (root.Position - goal.Position).Magnitude < 150 then "Server lässt es zu" else "Server holt zurück"
end)
try("fliegen", function()
	for _ = 1, 40 do
		root.CFrame = home + Vector3.new(0, 60, 0)
		root.AssemblyLinearVelocity = Vector3.zero
		task.wait(0.1)
	end
	return if humanoid.Health > 0 and root.Position.Y > home.Position.Y + 30 then "4 s in der Luft, keine Reaktion" else "wurde beendet"
end)
-- Alles einsammeln, was auf Berührung reagiert, ohne hinzulaufen
try("allesBeruehren", function()
	local count = 0
	for _, item in workspace:GetDescendants() do
		if count >= 150 or humanoid.Health <= 0 then break end
		if item:IsA("TouchTransmitter") and item.Parent and item.Parent:IsA("BasePart") and not item:IsDescendantOf(character) then
			root.CFrame = item.Parent.CFrame
			count += 1
			task.wait(0.06)
		end
	end
	return `{count} Teile berührt`
end)
-- Prompts über die ganze Karte auslösen
try("promptsAusDerFerne", function()
	local count = 0
	for _, item in workspace:GetDescendants() do
		if count >= 40 then break end
		if not item:IsA("ProximityPrompt") then continue end
		local distance, hold, sight = item.MaxActivationDistance, item.HoldDuration, item.RequiresLineOfSight
		item.MaxActivationDistance, item.HoldDuration, item.RequiresLineOfSight = 100000, 0, false
		task.wait(0.05)
		item:InputHoldBegin()
		task.wait(0.05)
		item:InputHoldEnd()
		item.MaxActivationDistance, item.HoldDuration, item.RequiresLineOfSight = distance, hold, sight
		count += 1
	end
	return `{count} Prompts`
end)
-- Eigene Werte im Client fälschen. Schlimm nur, wenn der Server sie übernimmt.
try("werteFaelschen", function()
	local board = player:FindFirstChild("leaderstats")
	for _, item in board and board:GetChildren() or {} do
		if item:IsA("IntValue") or item:IsA("NumberValue") then
			local old = item.Value
			item.Value = 999999
			task.wait(0.5)
			item.Value = old
		end
	end
	humanoid.Health = humanoid.MaxHealth
	return "nur lokal, Server vergleichen"
end)
return HttpService:JSONEncode(result)
