-- Datamodel: Client, im laufenden Playtest. Spielt wild drauflos: laufen, springen, Werkzeuge, Prompts. Gleicher SEED, gleiche Entscheidungen.
local DAUER = 45
local SEED = 1

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players").LocalPlayer
local rand = Random.new(SEED)
local result = { aktionen = 0, tode = 0, steckt = {}, abgestuerzt = {}, prompts = 0, werkzeuge = {}, langsamsterFrameMs = 0 }
local last = ""

local frames = game:GetService("RunService").Heartbeat:Connect(function(delta)
	result.langsamsterFrameMs = math.max(result.langsamsterFrameMs, math.round(delta * 1000))
end)
local function where(position) return { math.round(position.X), math.round(position.Y), math.round(position.Z) } end
local function parts()
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	return humanoid, character and character:FindFirstChild("HumanoidRootPart")
end

local stop = os.clock() + DAUER
while os.clock() < stop do
	local humanoid, root = parts()
	if not humanoid or not root or humanoid.Health <= 0 then
		if last ~= "tot" then result.tode += 1 last = "tot" end
		task.wait(0.3)
		continue
	end
	if root.Position.Y < workspace.FallenPartsDestroyHeight + 60 and last ~= "sturz" then
		last = "sturz"
		table.insert(result.abgestuerzt, where(root.Position))
	end
	result.aktionen += 1
	local dice = rand:NextNumber()
	if dice < 0.55 then
		local from = root.Position
		humanoid:MoveTo(from + Vector3.new(rand:NextNumber(-50, 50), 0, rand:NextNumber(-50, 50)))
		task.wait(0.7)
		if rand:NextNumber() < 0.5 then humanoid.Jump = true end
		task.wait(0.8)
		local moved = root.Parent and (root.Position - from).Magnitude or 99
		if moved < 0.6 and #result.steckt < 20 then table.insert(result.steckt, where(from)) end
		last = "laufen"
	elseif dice < 0.75 then
		local backpack = player:FindFirstChildOfClass("Backpack")
		local tools = backpack and backpack:GetChildren() or {}
		local tool = #tools > 0 and tools[rand:NextInteger(1, #tools)] or humanoid.Parent:FindFirstChildOfClass("Tool")
		if tool and tool:IsA("Tool") then
			if tool.Parent == backpack then humanoid:EquipTool(tool) end
			for _ = 1, 12 do tool:Activate() task.wait(0.03) end
			result.werkzeuge[tool.Name] = (result.werkzeuge[tool.Name] or 0) + 12
			if rand:NextNumber() < 0.4 then humanoid:UnequipTools() end
		end
		last = "werkzeug"
	else
		local best, distance = nil, 60
		for _, item in workspace:GetDescendants() do
			if not item:IsA("ProximityPrompt") or not item.Enabled then continue end
			local holder = item:FindFirstAncestorWhichIsA("BasePart")
			local far = holder and (holder.Position - root.Position).Magnitude or math.huge
			if far < distance then best, distance = item, far end
		end
		if best then
			humanoid:MoveTo((best:FindFirstAncestorWhichIsA("BasePart") :: BasePart).Position)
			task.wait(math.min(3, distance / 16))
			for _ = 1, 4 do best:InputHoldBegin() task.wait(math.min(best.HoldDuration, 2) + 0.05) best:InputHoldEnd() end
			result.prompts += 1
		else
			task.wait(0.1)
		end
		last = "prompt"
	end
end
frames:Disconnect()
return HttpService:JSONEncode(result)
